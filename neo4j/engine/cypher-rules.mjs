// Rules written in Cypher.
//
// A rule is a read-only Cypher query and a template of triples to assert:
//
//   { name, author,
//     match:  "MATCH (n)-[:NUDGES]->(a) ... RETURN n.id AS n, a.id AS a",
//     mint:   { k2: "Feeling" },                    // fresh concepts, by type
//     assert: [["k2", "FEELS", "a"], ["n", "IS", "Applied"]] }
//
// The query only finds things. The engine does every write, so each new
// triple gets its author and its firing, and nothing is changed or removed.
// Salt's part is what it refuses (checkProfile) and what it promises about a
// firing (fireRules): once per distinct row, re-checked before it writes, with
// the triples it rested on recorded.
//
// Patterns are written in a friendly form, with the predicate as the
// relationship type: (k)-[:FEELS]->(a). The graph has one relationship type,
// TRIPLE, with the predicate as a property, because the seq constraint needs
// one type. rewriteFriendly turns the first into the second.
//
// A column of the RETURN is a concept id (a string) or a number. A column
// named `premises` is the list of keys of the triples the row rested on.
//
// No dependencies; runs in a browser or in Node.

import { sha256hex } from "./sha256.mjs";

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------
// The engine's words were renamed to the formalism's (IS is now is, and so on). A bundle may still say the old
// word, so a name is compared in the new one. (Kept here because this file is also served to the explorer.)
const RENAMED = { IS: "is", Concept: "concept", Link: "bond", Relationship: "relation", OF: "of", TO: "to", Implication: "implication", Assertion: "assertion", SUPERSEDES: "supersedes" };
const engineName = (n) => Object.hasOwn(RENAMED, n) ? RENAMED[n] : n;
// THE WORD IN THE GRAPH DATABASE. A predicate is kept there under the formalism's word: is, not IS. A rule, or
// anyone's Cypher, may still be written with the old word, -[:IS]->. Every predicate named in a query is
// turned to the new word on its way in (rewriteFriendly), and every predicate written is stored under it
// (the store's assert), so the two always meet.
export const predicateName = engineName;

const PUNCT2 = ["<-", "->", "<>", "<=", ">=", "=~", "..", "+=", "||"];

// Splits Cypher into tokens with their positions. Comments are dropped;
// strings and backticked names are single tokens, so nothing inside them is
// ever mistaken for a keyword.
export function tokenize(text) {
  const out = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && text[i + 1] === "/") { while (i < n && text[i] !== "\n") i++; continue; }
    if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end < 0) throw new Error("unterminated comment");
      i = end + 2; continue;
    }
    const start = i;
    if (c === "'" || c === '"') {
      i++;
      for (;;) {
        if (i >= n) throw new Error("unterminated string");
        if (text[i] === "\\") { i += 2; continue; }
        if (text[i] === c) { if (text[i + 1] === c) { i += 2; continue; } i++; break; }
        i++;
      }
      out.push({ type: "string", text: text.slice(start, i), start, end: i }); continue;
    }
    if (c === "`") {
      i++;
      for (;;) {
        if (i >= n) throw new Error("unterminated name");
        if (text[i] === "`") { if (text[i + 1] === "`") { i += 2; continue; } i++; break; }
        i++;
      }
      out.push({ type: "quoted", text: text.slice(start, i), start, end: i }); continue;
    }
    if (c === "$") {
      i++; while (i < n && /[A-Za-z0-9_]/.test(text[i])) i++;
      out.push({ type: "param", text: text.slice(start, i), start, end: i }); continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      while (i < n && /[A-Za-z0-9_]/.test(text[i])) i++;
      out.push({ type: "ident", text: text.slice(start, i), start, end: i }); continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(text[i + 1] || "") && text[i - 1] !== ".")) {
      while (i < n && /[0-9]/.test(text[i])) i++;
      if (text[i] === "." && /[0-9]/.test(text[i + 1] || "")) { i++; while (i < n && /[0-9]/.test(text[i])) i++; }
      if (/[eE]/.test(text[i] || "") && /[-+0-9]/.test(text[i + 1] || "")) { i += 2; while (i < n && /[0-9]/.test(text[i])) i++; }
      out.push({ type: "number", text: text.slice(start, i), start, end: i }); continue;
    }
    const two = text.slice(i, i + 2);
    if (PUNCT2.includes(two)) { i += 2; out.push({ type: "punct", text: two, start, end: i }); continue; }
    i++;
    out.push({ type: "punct", text: c, start, end: i });
  }
  return out;
}

function where(text, pos) {
  const before = text.slice(0, pos), line = before.split("\n").length;
  return `line ${line}, column ${pos - before.lastIndexOf("\n")}`;
}

// ---------------------------------------------------------------------------
// The profile: what a rule may not do
// ---------------------------------------------------------------------------
// Clauses that write, reach outside the graph, or change the schema.
const WRITES = new Set(["CREATE", "MERGE", "SET", "REMOVE", "DELETE", "DETACH", "FOREACH", "INSERT"]);
const OUTSIDE = new Set(["CALL", "LOAD", "USE", "DROP", "ALTER", "GRANT", "REVOKE", "DENY", "SHOW", "TERMINATE", "START", "STOP", "YIELD"]);
// Functions whose answer is not decided by the record alone.
const UNREPEATABLE = new Set(["rand", "randomuuid", "datetime", "localdatetime", "date", "time", "localtime", "timestamp"]);
// Functions that expose where the store happens to keep something.
const STORE_IDENTITY = new Set(["id", "elementid"]);
const READS = new Set(["MATCH", "OPTIONAL", "UNWIND", "WITH"]);
const PARAMS = new Set(["$me", "$asOf"]);

// Returns the reasons this query may not be a rule. An empty list means it may.
export function checkProfile(text) {
  let toks;
  try { toks = tokenize(text); } catch (e) { return [`cannot be read: ${e.message}`]; }
  const problems = [];
  const bad = (t, why) => problems.push(`${why} (${where(text, t.start)})`);
  if (!toks.length) return ["the query is empty"];

  // A word is a keyword only where a keyword can stand: not a property
  // (x.set), not a label or type (:Create), not a map key ({delete: 1}).
  const isWord = (i) => toks[i].type === "ident"
    && !(i > 0 && (toks[i - 1].text === "." || toks[i - 1].text === ":"))
    && !(toks[i + 1] && toks[i + 1].text === ":");

  let brace = 0, paren = 0;
  const depth = [];          // brace depth of each token
  for (const t of toks) {
    if (t.text === "}") brace--;
    if (t.text === ")") paren--;
    depth.push(brace * 1000 + paren);
    if (t.text === "{") brace++;
    if (t.text === "(") paren++;
  }
  if (brace !== 0 || paren !== 0) problems.push("brackets do not balance");

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], up = t.text.toUpperCase(), next = toks[i + 1];
    if (t.text === ";") bad(t, "one query only: ';' is not allowed");
    if (t.type === "param" && !PARAMS.has(t.text)) bad(t, `${t.text} is not a parameter a rule may read: the only inputs are the graph, $me and $asOf`);
    if (!isWord(i)) continue;
    if (WRITES.has(up)) bad(t, `${up} writes: a rule only matches, and the engine does the writing`);
    else if (OUTSIDE.has(up)) bad(t, `${up} reaches outside the pattern: a rule's only input is the graph`);
    if (next && next.text === "(") {
      const low = t.text.toLowerCase();
      if (UNREPEATABLE.has(low)) bad(t, `${t.text}() is not decided by the record: time and chance must arrive as facts`);
      else if (STORE_IDENTITY.has(low)) bad(t, `${t.text}() is the store's own numbering, not part of the record`);
      else if (low === "shortestpath") bad(t, "shortestPath() picks one of several equal paths");
    }
    // a namespaced call, such as apoc.x() or db.y()
    if (next && next.text === "." && toks[i + 2] && toks[i + 2].type === "ident") {
      let j = i + 2;
      while (toks[j + 1] && toks[j + 1].text === "." && toks[j + 2] && toks[j + 2].type === "ident") j += 2;
      if (toks[j + 1] && toks[j + 1].text === "(") bad(t, `${toks.slice(i, j + 1).map(x => x.text).join("")}() is outside the profile`);
    }
    if (up === "LIMIT" || up === "SKIP" || up === "OFFSET") {
      let ordered = false;
      for (let j = i - 1; j >= 0; j--) {
        if (depth[j] !== depth[i] || !isWord(j)) continue;
        const w = toks[j].text.toUpperCase();
        if (w === "ORDER") ordered = true;
        if (w === "WITH" || w === "RETURN") break;
      }
      if (!ordered) bad(t, `${up} without ORDER BY lets the query choose: salt matches, it does not pick`);
    }
  }

  const top = toks.map((t, i) => ({ t, i })).filter(({ i }) => depth[i] === 0 && isWord(i));
  const first = top[0] && top[0].i === 0 ? toks[0].text.toUpperCase() : "";
  if (!READS.has(first)) problems.push("a rule begins with MATCH, OPTIONAL MATCH, UNWIND or WITH");
  if (!top.some(({ t }) => t.text.toUpperCase() === "RETURN")) problems.push("a rule ends by RETURNing what it found");
  return problems;
}

// ---------------------------------------------------------------------------
// The friendly form
// ---------------------------------------------------------------------------
const quote = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";

// (a)-[r:FEELS]->(b)  becomes  (a)-[r:TRIPLE {pred: 'FEELS'}]->(b).
// A relationship with no type matches any predicate and is left alone.
//
// A store that keeps each predicate as its own relationship type needs no
// such change: pass "type" and the names are only quoted, so that a predicate
// called IN or TO is never read as a keyword.
export function rewriteFriendly(text, predicates = "property") {
  const toks = tokenize(text);
  const edits = [];   // { at, del, ins }
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].text !== "[" || i === 0) continue;
    const prev = toks[i - 1].text;
    if (prev !== "-" && prev !== "<-") continue;              // a list, not a relationship
    let j = i + 1;
    if (toks[j] && (toks[j].type === "ident" || toks[j].type === "quoted") && toks[j + 1] && toks[j + 1].text === ":") j++;
    if (!toks[j] || toks[j].text !== ":") continue;           // no type given
    const type = toks[j + 1];
    if (!type || (type.type !== "ident" && type.type !== "quoted")) throw new Error(`a relationship type is expected (${where(text, toks[j].end)})`);
    const written = type.type === "quoted" ? type.text.slice(1, -1).replace(/``/g, "`") : type.text;
    if (written === "TRIPLE") continue;
    const name = engineName(written);
    if (predicates === "type") { edits.push({ at: type.start, del: type.end - type.start, ins: "`" + name.replace(/`/g, "``") + "`" }); continue; }
    if (toks[j + 2] && (toks[j + 2].text === "|" || toks[j + 2].text === "&" || toks[j + 2].text === "!")) {
      throw new Error(`one predicate per relationship in the friendly form; write [r:TRIPLE] WHERE r.pred IN [...] for several (${where(text, toks[j + 2].start)})`);
    }
    edits.push({ at: type.start, del: type.end - type.start, ins: "TRIPLE" });
    // the property map, if there is one, or else just before WHERE or the bracket's end
    let k = j + 2, map = null, stop = null;
    for (; k < toks.length; k++) {
      if (toks[k].text === "{") { map = toks[k]; break; }
      if (toks[k].text === "]" || (toks[k].type === "ident" && toks[k].text.toUpperCase() === "WHERE")) { stop = toks[k]; break; }
    }
    if (map) edits.push({ at: map.end, del: 0, ins: `pred: ${quote(name)}, ` });
    else if (stop) edits.push({ at: stop.start, del: 0, ins: `${text[stop.start - 1] === " " ? "" : " "}{pred: ${quote(name)}}${stop.text === "]" ? "" : " "}` });
    else throw new Error(`a relationship is not closed (${where(text, toks[i].start)})`);
  }
  let out = text;
  for (const e of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, e.at) + e.ins + out.slice(e.at + e.del);
  return out;
}

// What a rule reads: the predicates whose new triples could give it a new row.
// A type test, -[:IS]->(:Concept {name: 'Player'}), is narrowed to that type,
// since nearly everything asserts some IS. A pattern under NOT EXISTS is left
// out: nothing is ever removed, so new triples there can only take rows away.
// Returns null when the rule could be touched by anything.
export function readsOf(text) {
  const toks = tokenize(text), keys = new Set();
  const word = (t, w) => t && t.type === "ident" && t.text.toUpperCase() === w;
  const stack = [1];                       // 1 can add rows, -1 cannot, 0 either
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], cur = stack[stack.length - 1];
    if (word(t, "NOT") && toks[i + 1] && toks[i + 1].text === "(") {
      // NOT (a)-[:X]->(b): a negated pattern. New triples there can only take
      // rows away, so step over it. Any other negated group: do not guess.
      const close = (from, open, shut) => { let d = 0; for (let k = from; k < toks.length; k++) { if (toks[k].text === open) d++; if (toks[k].text === shut && --d === 0) return k; } return -1; };
      let j = close(i + 1, "(", ")");
      if (cur !== 1 || j < 0 || !toks[j + 1] || (toks[j + 1].text !== "-" && toks[j + 1].text !== "<-")) return null;
      while (toks[j + 1] && (toks[j + 1].text === "-" || toks[j + 1].text === "<-")) {
        j++;
        if (toks[j + 1] && toks[j + 1].text === "[") j = close(j + 1, "[", "]");
        if (j < 0 || !toks[j + 1] || (toks[j + 1].text !== "-" && toks[j + 1].text !== "->")) return null;
        j++;
        if (!toks[j + 1] || toks[j + 1].text !== "(") return null;
        j = close(j + 1, "(", ")");
        if (j < 0) return null;
      }
      i = j; continue;
    }
    if (t.text === "{") {
      const a = toks[i - 1], b = toks[i - 2];
      if (word(a, "EXISTS")) stack.push(word(b, "NOT") ? -cur : cur);
      else if (word(a, "COUNT") || word(a, "COLLECT")) stack.push(0);
      else stack.push(cur);
      continue;
    }
    if (t.text === "}") { stack.pop(); continue; }
    if (t.text !== "[" || i === 0 || (toks[i - 1].text !== "-" && toks[i - 1].text !== "<-")) continue;
    let j = i + 1;
    if (toks[j] && (toks[j].type === "ident" || toks[j].type === "quoted") && toks[j + 1] && toks[j + 1].text === ":") j++;
    if (!toks[j] || toks[j].text !== ":") { if (cur !== -1) return null; continue; }    // any predicate
    const type = toks[j + 1], name = type.type === "quoted" ? type.text.slice(1, -1) : type.text;
    if (cur === -1) continue;
    if (name === "TRIPLE") return null;
    if (toks[j + 2] && toks[j + 2].text === "*") return null;                           // a path of any length
    let key = engineName(name);
    if (engineName(name) === "is" && toks[i - 1].text === "-") {
      // ]->( optional variable, optional label, { name: '...' }
      let k = j + 2;
      if (toks[k] && toks[k].text === "]" && toks[k + 1] && toks[k + 1].text === "->" && toks[k + 2] && toks[k + 2].text === "(") {
        k += 3;
        if (toks[k] && toks[k].type === "ident" && toks[k + 1] && toks[k + 1].text !== ":" ) k++;
        else if (toks[k] && toks[k].type === "ident" && toks[k + 1] && toks[k + 1].text === ":" && toks[k + 2] && toks[k + 2].type === "ident" && toks[k + 3] && toks[k + 3].text !== ")" && toks[k + 3].text !== "{") k++;
        while (toks[k] && toks[k].text === ":") k += 2;
        if (toks[k] && toks[k].text === "{" && word(toks[k + 1], "NAME") && toks[k + 2] && toks[k + 2].text === ":" && toks[k + 3] && toks[k + 3].type === "string" && toks[k + 4] && toks[k + 4].text === "}") {
          key = "IS>" + toks[k + 3].text.slice(1, -1);
        }
      }
    }
    keys.add(key);
  }
  return keys;
}

// Checks a rule and readies its query. Throws, naming every reason, if the
// rule oversteps: a refused rule is refused whole.
export function prepareRule(rule, predicates = "property") {
  const problems = checkProfile(rule.match);
  if (problems.length) {
    const e = new Error(`rule ${rule.name} is refused:\n  - ${problems.join("\n  - ")}`);
    e.problems = problems; throw e;
  }
  const query = rewriteFriendly(rule.match, predicates);
  return { ...rule, query, reads: readsOf(rule.match), recheck: /\bNOT\b|\bOPTIONAL\b|\bcount\b/i.test(tokenize(rule.match).filter(t => t.type === "ident").map(t => t.text).join(" ")) };
}

// ---------------------------------------------------------------------------
// From a salt pattern to a Cypher rule
// ---------------------------------------------------------------------------
const RESERVED = new Set(("all and any as asc by call case contains count create delete desc distinct else end ends exists false " +
  "foreach in is limit match merge none not null on optional or order remove return set single skip starts then true union " +
  "unwind when where with xor").split(" "));
const cyName = (name) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !RESERVED.has(name.toLowerCase()) ? name : "v_" + name.replace(/[^A-Za-z0-9_]/g, "_"));
const num = (n) => { if (!Number.isFinite(n)) throw new Error("a number in a rule must be finite"); return Number.isInteger(n) ? `${n}.0` : String(n); };
// How a number is named as a node. The same in every store.
export const valueId = (n) => "=" + String(n);

function parseTok(tok) {
  if (typeof tok === "number") return { kind: "number", value: tok };
  if (Array.isArray(tok)) return { kind: "expr", expr: tok };
  const i = tok.indexOf(":");
  if (i < 0) return { kind: "literal", name: tok };
  const name = tok.slice(0, i).trim(), type = tok.slice(i + 1).trim();
  return type === "Int" ? { kind: "int", name } : { kind: "var", name, type };
}

// Translates an implication's two bodies, as salt writes them, into a rule in
// the Cypher profile. What salt's matcher did by convention is spelled out: a
// type is an IS triple, a NOT is a NOT EXISTS, and two variables of the same
// type are different concepts. (Salt held that for every pair of variables;
// across different types the predicates already keep them apart.)
//
// Each clause is its own MATCH, carrying every condition that can be decided
// by then. A feeling that has a successor is dropped where it is found, not
// after it has been joined to everything else.
//
// A store may answer one way of writing a test much faster than another, so
// two of them can be written differently:
//   style.types  "exists"  WHERE EXISTS { (x)-[:IS]->(:Concept {name: 'T'}) }
//                "match"   the IS triple as one more part of the MATCH
//   style.not    "exists"  NOT EXISTS { MATCH (n)-[:P]->(x) WHERE ... }, with
//                          what the NOT introduces typed and held apart
//                "bare"    NOT EXISTS { (x)<-[:P]-() }, from the bound side
//                "pattern" NOT (x)<-[:P]-()
//                "count"   COUNT { (x)<-[:P]-() } = 0
//   The last three say only "nothing stands in that relation to x".
export function translate(name, ofBody, genBody, author = null, style = {}) {
  const typeStyle = style.types || "exists", notStyle = style.not || "exists";
  // A STATEMENT ASKED FOR BY ITS NOUN. "r:feeling" is a statement made with the verb whose noun is feeling. The
  // graph database keeps a statement as a record with its verb on an edge of its own, so here the noun is
  // lowered to that: the placeholder becomes any relationship, with one more clause naming its verb.
  // style.nouns says which verb each noun belongs to: { feeling: "FEELS" }.
  {
    const nouns = style.nouns || {}, lowered = new Set();
    const lower = (body, add) => {
      const extra = [];
      const tok = (t) => {
        if (typeof t !== "string" || !t.includes(":")) return t;
        const [n, type] = [t.slice(0, t.indexOf(":")), t.slice(t.indexOf(":") + 1)];
        if (!Object.hasOwn(nouns, type)) return t;
        if (add && !lowered.has(n)) { lowered.add(n); extra.push([`${n}:Relationship`, "LINK", nouns[type]]); }
        return `${n}:Relationship`;
      };
      const out = body.map(c => c[0] === "NOT" ? ["NOT", tok(c[1]), c[2], tok(c[3]), ...c.slice(4)] : ["NEQ", "LT"].includes(c[0]) ? c : c[0] === "MINT" ? c : [tok(c[0]), c[1], tok(c[2]), ...c.slice(3)]);
      return out.concat(extra);
    };
    ofBody = lower(ofBody, true); genBody = lower(genBody, false);
  }
  // A distinction between two placeholders, ["a:Player", "isn't", "b:Player"], is the test that they differ ("NEQ").
  const placeholder = (t) => typeof t === "string" && t.includes(":");
  ofBody = ofBody.map(c => c.length === 3 && c[1] === "isn't" && placeholder(c[0]) && placeholder(c[2]) ? ["NEQ", c[0].split(":")[0].trim(), c[2].split(":")[0].trim()] : c);
  const isMeta = (x) => x && typeof x === "object" && !Array.isArray(x);
  const positives = ofBody.filter(c => !["NOT", "NEQ", "LT", "MINT"].includes(c[0]));
  for (const c of ofBody) if (isMeta(c[3]) || isMeta(c[4])) throw new Error(`${name}: author and seq conditions are not translated yet`);

  // every variable the positive clauses bind
  const vars = new Map();
  const note = (tok, into) => { const p = parseTok(tok); if ((p.kind === "var" || p.kind === "int") && !into.has(p.name)) into.set(p.name, { kind: p.kind, type: p.type }); };
  for (const c of positives) { note(c[0], vars); note(c[2], vars); }
  const namesIn = (e) => (typeof e === "string" ? [e] : Array.isArray(e) ? e.slice(1).flatMap(namesIn) : []);
  const exprCy = (e) => {
    if (typeof e === "number") return num(e);
    if (typeof e === "string") {
      if (!vars.has(e) || vars.get(e).kind !== "int") throw new Error(`${name}: ${e} is not a number bound by the pattern`);
      return `toFloat(${cyName(e)}.value)`;
    }
    const [op, ...args] = e, a = args.map(exprCy);
    if (["+", "-", "*", "/", "%"].includes(op)) return `(${a[0]} ${op} ${a[1]})`;
    if (op === "max") return `CASE WHEN ${a[0]} >= ${a[1]} THEN ${a[0]} ELSE ${a[1]} END`;
    if (op === "min") return `CASE WHEN ${a[0]} <= ${a[1]} THEN ${a[0]} ELSE ${a[1]} END`;
    throw new Error(`${name}: no Cypher for the operator ${op}`);
  };
  let tmp = 0;
  const node = (tok, extra) => {
    const p = parseTok(tok);
    if (p.kind === "number") return `(:Value {id: ${quote(valueId(p.value))}})`;
    if (p.kind === "literal") return `(:Concept {name: ${quote(p.name)}})`;
    if (p.kind === "expr") { const t = `x${++tmp}`; extra.push({ t, expr: p.expr }); return `(${t}:Value)`; }
    return p.kind === "int" ? `(${cyName(p.name)}:Value)` : engineName(p.type) === "relation" ? `(${cyName(p.name)}:Relationship)` : `(${cyName(p.name)})`;
  };
  // What a relationship is OF, its LINK and what it is TO are the record's own edges in the graph.
  const ENDS = { OF: "SALT_OF", LINK: "SALT_LINK", TO: "SALT_TO", of: "SALT_OF", to: "SALT_TO" };
  const link = (subjectTok, pred) => { const p = parseTok(subjectTok); return p.kind === "var" && engineName(p.type) === "relation" && ENDS[pred] ? ENDS[pred] : pred; };
  const typeCheck = (n, type) => (engineName(type) === "concept" || engineName(type) === "relation" ? null : `EXISTS { (${cyName(n)})-[:IS]->(:Concept {name: ${quote(type)}}) }`);
  const sameType = (x, y) => x.type === y.type || engineName(x.type) === "concept" || engineName(y.type) === "concept";
  const varsOf = (c, from) => [c[from], c[from + 2]].map(parseTok).filter(p => p.kind === "var" || p.kind === "int").map(p => p.name);

  // Order: a clause that shares a variable with what is already bound comes
  // next; clauses hanging off a named concept (a weight, a constant) come last.
  const anchored = (c) => parseTok(c[0]).kind === "literal" || parseTok(c[2]).kind === "literal";
  const left = positives.slice(), order = [], bound = new Set();
  while (left.length) {
    let i = left.findIndex(c => !anchored(c) && varsOf(c, 0).some(v => bound.has(v)));
    if (i < 0) i = left.findIndex(c => !anchored(c) || varsOf(c, 0).some(v => bound.has(v)));
    if (i < 0) i = 0;
    const [c] = left.splice(i, 1); order.push(c); for (const v of varsOf(c, 0)) bound.add(v);
  }

  // conditions wait until everything they mention is bound
  const pending = [];
  for (const c of ofBody) {
    if (c[0] === "NEQ") pending.push({ needs: [c[1], c[2]], text: () => `${cyName(c[1])} <> ${cyName(c[2])}` });
    else if (c[0] === "LT") pending.push({ needs: [...namesIn(c[1]), ...namesIn(c[2])], text: () => `${exprCy(c[1])} < ${exprCy(c[2])}` });
    else if (c[0] === "NOT") pending.push({ needs: varsOf(c, 1).filter(v => vars.has(v)), text: (have) => {
      const scope = new Map(); note(c[1], scope); note(c[3], scope);
      const hasExpr = [c[1], c[3]].some(x => parseTok(x).kind === "expr");
      if (notStyle !== "exists" && !hasExpr) {
        // written from whichever end is already bound; what the NOT would
        // introduce is left unnamed
        const side = (tok) => { const p = parseTok(tok); return (p.kind === "var" || p.kind === "int") && !vars.has(p.name) ? "()" : p.kind === "var" ? `(${cyName(p.name)})` : node(tok, []); };
        const sp = parseTok(c[1]), startAtSubject = !((sp.kind === "var" || sp.kind === "int") && !vars.has(sp.name));
        const pat = startAtSubject ? `${side(c[1])}-[:${link(c[1], c[2])}]->${side(c[3])}` : `${side(c[3])}<-[:${link(c[1], c[2])}]-${side(c[1])}`;
        return notStyle === "bare" ? `NOT EXISTS { ${pat} }` : notStyle === "pattern" ? `NOT ${pat}` : `COUNT { ${pat} } = 0`;
      }
      const extra = [], s = node(c[1], extra), t = node(c[3], extra), inner = [];
      for (const [n, v] of scope) {
        if (vars.has(n) || v.kind !== "var") continue;                    // only what the NOT itself introduces
        const tc = typeCheck(n, v.type); if (tc) inner.push(tc);
        // (no holding apart inside a NOT either: the Salt Runner never did, and now neither runner does anywhere)
      }
      for (const x of extra) inner.push(`toFloat(${x.t}.value) = ${exprCy(x.expr)}`);
      return `NOT EXISTS { MATCH ${s}-[:${link(c[1], c[2])}]->${t}${inner.length ? " WHERE " + inner.join(" AND ") : ""} }`;
    } });
  }

  const stages = [], rels = [], have = [];
  for (const c of order) {
    const extra = [], r = `r${rels.length + 1}`, conds = [];
    let text = `MATCH ${node(c[0], extra)}-[${r}:${link(c[0], c[1])}]->${node(c[2], extra)}`;
    rels.push(r);
    for (const n of varsOf(c, 0)) {
      if (have.includes(n)) continue;
      const v = vars.get(n);
      if (v.kind === "var") {
        if (typeStyle === "match") { if (engineName(v.type) !== "concept" && engineName(v.type) !== "relation") text += `, (${cyName(n)})-[:IS]->(:Concept {name: ${quote(v.type)}})`; }
        else { const tc = typeCheck(n, v.type); if (tc) conds.push(tc); }
        // (Two placeholders may be one thing. Until 29 November two of one kind were held apart here unasked;
        // now the pattern states the distinction, and it arrives as a NEQ.)
      }
      have.push(n);
    }
    for (const x of extra) pending.push({ needs: namesIn(x.expr), text: () => `toFloat(${x.t}.value) = ${exprCy(x.expr)}`, here: stages.length });
    for (let i = 0; i < pending.length; i++) {
      const p = pending[i];
      if (p.done || !p.needs.every(n => have.includes(n))) continue;
      p.done = true; conds.push(p.text(have.slice()));
    }
    stages.push({ text, conds });
  }
  for (const p of pending) if (!p.done) throw new Error(`${name}: a condition mentions something the pattern never binds (${p.needs.join(", ")})`);

  const mint = {}, assert = [], cols = [];
  for (const [n, v] of vars) cols.push(v.kind === "int" ? `${cyName(n)}.value AS ${cyName(n)}` : `${cyName(n)}.id AS ${cyName(n)}`);
  let e = 0;
  const outSlot = (tok) => {
    const p = parseTok(tok);
    if (p.kind === "number") return p.value;
    if (p.kind === "literal") return { literal: p.name };
    if (p.kind === "expr") { const col = `e${++e}`; cols.push(`${exprCy(p.expr)} AS ${col}`); return col; }
    if (!vars.has(p.name) && !(cyName(p.name) in mint)) throw new Error(`${name}: ${p.name} is neither matched nor minted`);
    return cyName(p.name);
  };
  for (const c of genBody) if (c[0] === "MINT") { const p = parseTok(c[1]); mint[cyName(p.name)] = p.type; }
  for (const c of genBody) {
    if (c[0] === "MINT") continue;
    if (c[0] === "NOT" || c[0] === "NEQ") throw new Error(`${name}: a condition in what a rule generates is not translated yet`);
    assert.push([outSlot(c[0]), c[1], outSlot(c[2])]);
  }
  cols.push(`[${rels.map(r => r + ".key").join(", ")}] AS premises`);
  const match = stages.map(s => s.text + (s.conds.length ? "\n  WHERE " + s.conds.join("\n    AND ") : "")).join("\n") + `\nRETURN ${cols.join(", ")}`;
  return { name, author, match, mint, assert };
}

// ---------------------------------------------------------------------------
// Firing
// ---------------------------------------------------------------------------
// A firing is one row of one rule. Its id is the rule and the row, so the
// same finding is never acted on twice, here or anywhere.
export function rowFiringId(rule, row) {
  const keys = Object.keys(row).filter(k => k !== "premises").sort();
  return sha256hex(JSON.stringify([rule.author || "", rule.name, keys.map(k => [k, row[k]])]));
}

// Fires the rules against a store until a pass adds nothing.
//
// The store is anything with:
//   query(cypher, params) → rows (objects by column)
//   hasFiring(id), recordFiring({ id, rule, premises, row })
//   mint(type) → the id of a fresh concept of that type
//   literal(name) → the id of the concept a bare name means
//   assert(triples, firingId)   triples are [subjectId, predName, targetIdOrNumber]
// and, optionally, a clock of what has changed, so a rule is only asked again
// when something it reads has new triples:
//   tick() → a number that grows with every assert
//   changed(key) → the tick at which a predicate (or "IS>Type") last gained a triple
//   marks → a Map from rule name to the tick it was last asked at
// and, optionally, admissible(row) → false when the row binds an event and
// rests on something that came after it and not from it.
// It may be asynchronous.
export async function fireRules(store, rules, { maxPasses = 20, onQuery = null } = {}) {
  let fires = 0, passes = 0, queries = 0, skipped = 0, settled = false;
  const declined = store.declined || (store.declined = new Set());
  const due = (rule) => {
    if (!store.marks || !rule.reads || !store.marks.has(rule.name)) return true;
    const since = store.marks.get(rule.name);
    for (const k of rule.reads) if (store.changed(k) > since) return true;
    return false;
  };
  const run = async (rule) => { queries++; const t = performance.now(); const rows = await store.query(rule.query, { me: store.author }); if (onQuery) onQuery(rule, performance.now() - t, rows.length); return rows; };
  for (let p = 0; p < maxPasses; p++) {
    passes++;
    let firedThisPass = 0;
    for (const rule of rules) {
      if (!due(rule)) { skipped++; continue; }
      // marked before it is asked, so what it writes itself counts as new
      if (store.marks) store.marks.set(rule.name, store.tick());
      let rows = await run(rule);
      for (;;) {
        const fresh = [];
        for (const row of rows) {
          const id = rowFiringId(rule, row);
          if (declined.has(id) || await store.hasFiring(id)) continue;
          // An event answers only for what was here when it happened, and for
          // what came of it. That never changes, so a row turned away stays so.
          if (store.admissible && !(await store.admissible(row))) { declined.add(id); continue; }
          fresh.push({ id, row });
        }
        if (!fresh.length) break;
        const { id, row } = fresh[0];
        const bound = { ...row };
        const triples = [];
        // a minted concept's type is as much a product of the firing as the rest
        for (const [v, type] of Object.entries(rule.mint || {})) { bound[v] = await store.mint(type); triples.push([bound[v], "IS", await store.literal(type)]); }
        for (const [s, pred, t] of rule.assert) {
          const slot = async (x) => (typeof x === "number" ? x : typeof x === "object" ? await store.literal(x.literal) : bound[x]);
          const sv = await slot(s), tv = await slot(t);
          if (sv === undefined || sv === null || tv === undefined || tv === null) throw new Error(`rule ${rule.name}: the row has nothing for ${JSON.stringify(sv == null ? s : t)}`);
          triples.push([sv, pred, tv]);
        }
        await store.assert(triples, id);
        await store.recordFiring({ id, rule: rule.name, premises: (row.premises || []).filter(Boolean), row });
        fires++; firedThisPass++;
        if (fresh.length === 1) break;
        // Other rows were found before this one wrote. Where the rule has a
        // NOT, what was just written may have made one of them false, so
        // look again; otherwise carry on with the rows already in hand.
        rows = rule.recheck ? await run(rule) : fresh.slice(1).map(f => f.row);
      }
    }
    if (!firedThisPass) { settled = true; break; }
  }
  return { fires, passes, queries, skipped, settled };
}
