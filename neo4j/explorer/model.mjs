// What the explorer knows about a salt: one or more bundles read into a single model.
//
// Nothing here draws anything, and nothing here changes a bundle. A bundle is read as it is written:
//   concepts      what there can be: each a concept other concepts may be (a Player, a Feeling)
//   contexts      what can be said: each with the concept it is said of and the concept it is said to
//   patterns      bodies of clauses: a triple, ["NOT", s, p, o], or ["MINT", "v:Type"]
//   implications  a pattern read (of) and a pattern written (generates): when the first holds, the second is added
//   seed          the concepts and triples it ships with
// Bundles are stacked in the order given (a game's bundle, then an overlay on it), and everything remembers
// which bundle it came from.
//
// The layers are salt's own (engine, physics, content, runtime) and are a partition: each thing is in exactly one.

// The engine's words were renamed to the formalism's (IS is now is, and so on). A bundle may still say the old
// word, so a name is compared in the new one. (Kept here because this file is also served to the explorer.)
const RENAMED = { IS: "is", Concept: "concept", Link: "bond", Relationship: "relation", OF: "of", TO: "to", Implication: "implication", Assertion: "assertion",
  ISNT: "isn't", SPECIFIES: "specifies", IMPLIES: "implies", INCLUDES: "includes", SUPERSEDES: "supersedes", SUBJECT: "of", TARGET: "to" };
const engineName = (n) => Object.hasOwn(RENAMED, n) ? RENAMED[n] : n;

export const LAYERS = ["engine", "physics", "content", "runtime"];

// What everything points at in a bundle (any concept, a number, a piece of text): left off the map's lines, or it
// would be a star. In salt's own library nothing is plain, and Concept is the centre of the picture.
export const PLAIN = new Set(["Concept", "Int", "Words"]);

// How patterns are written, as against what salt is made of: these belong to the notation of a pattern, and
// are counted so a salt can be seen to use them. They are not primitives.
export const NOTATION = {
  NOT: "Must not be there, as of now in the record.",
  MINT: "Makes a new concept, authored by whoever fired the implication.",
  arithmetic: "A value worked out from other values: + - * / min max.",
};

// One term of a clause: a variable (lower-case, with or without a type), a named thing, a number, a piece of
// text, or arithmetic over variables.
export function term(t) {
  if (typeof t === "number") return { kind: "num", text: String(t) };
  if (Array.isArray(t)) return { kind: "expr", text: exprText(t), vars: exprVars(t) };
  const s = String(t);
  if (s.startsWith('"')) return { kind: "text", text: s };
  const i = s.indexOf(":");
  const name = i < 0 ? s : s.slice(0, i), type = i < 0 ? null : s.slice(i + 1);
  if (/^[a-z_]/.test(name)) return { kind: "var", name, type, text: type ? `${name}: ${type}` : name };
  return { kind: "const", name: s, text: s };
}
export function exprText(e) {
  if (!Array.isArray(e)) return String(e);
  const [op, ...args] = e;
  if (["+", "-", "*", "/"].includes(op) && args.length === 2) return `(${exprText(args[0])} ${op} ${exprText(args[1])})`;
  return `${op}(${args.map(exprText).join(", ")})`;
}
function exprVars(e) { return Array.isArray(e) ? e.slice(1).flatMap(exprVars) : (typeof e === "string" && /^[a-z_]/.test(e) ? [e] : []); }

// A clause, read: { not, mint, s, p, o }.
export function clause(c) {
  if (c[0] === "MINT") return { mint: true, s: term(c[1]) };
  // (a clause may end by saying whose triple it must be: { by: "desk" })
  const said = (m) => (m && typeof m === "object" && !Array.isArray(m) && typeof m.by === "string" ? m.by : null);
  if (c[0] === "NOT") return { not: true, s: term(c[1]), p: String(c[2]), o: term(c[3]), by: said(c[4]) };
  // (a condition between two things already matched: not the same, or less than)
  // `text` is how Cypher writes it; `words` is how the formalism does: a distinction, "a isn't b". No two
  // placeholders are held apart unless the pattern states it.
  if (c[0] === "NEQ" || c[0] === "LT") return { cond: c[0] === "NEQ" ? "<>" : "<", text: `${exprText(c[1])} ${c[0] === "NEQ" ? "<>" : "<"} ${exprText(c[2])}`, words: c[0] === "NEQ" ? `${exprText(c[1])}  isn't  ${exprText(c[2])}` : `${exprText(c[1])} < ${exprText(c[2])}` };
  const ph = (t) => typeof t === "string" && t.includes(":");
  if (c.length === 3 && c[1] === "isn't" && ph(c[0]) && ph(c[2])) { const [a, b] = [c[0].split(":")[0], c[2].split(":")[0]]; return { cond: "<>", text: `${a} <> ${b}`, words: `${a}  isn't  ${b}` }; }
  return { s: term(c[0]), p: String(c[1]), o: term(c[2]), by: said(c[3]) };
}

// What a clause is about, for telling which implication feeds which. IS says too little by itself (everything IS
// something), so it is keyed by what the thing is said to be.
function keyOf(cl, types) {
  if (cl.mint || cl.cond) return null;
  if (engineName(cl.p) === "is") return `is ${cl.o.kind === "const" ? cl.o.name : cl.o.type ?? "?"}`;
  if (cl.p === "UPDATES") return `UPDATES ${cl.s.type ?? types.get(cl.s.name) ?? "?"}`;
  return cl.p;
}

export function build(bundles, { plain = PLAIN } = {}) {
  const M = {
    name: bundles.map(b => b.name).filter(Boolean).join(" + ") || "untitled",
    sources: bundles.map(b => ({ name: b.name ?? "untitled", description: b.description ?? "", file: b.file ?? null })),
    concepts: new Map(), contexts: new Map(), patterns: new Map(), implications: [], things: new Map(), triples: [],
    notation: { NOT: 0, MINT: 0, arithmetic: 0 }, events: [], problems: [], plain,
    // A bundle may extend the formalism: lines of its own, and a noun for a verb ("CLAIMABLE implies claim").
    formalism: [], nouns: {},
  };
  const type = (name, from) => {
    if (!M.concepts.has(name)) M.concepts.set(name, { name, from: from ?? null, declared: false, out: [], in: [], things: [], reads: new Set(), writes: new Set(), minted: new Set(), event: false });
    return M.concepts.get(name);
  };
  for (const b of bundles) {
    const from = b.name ?? "untitled";
    for (const line of b.formalism ?? []) {
      M.formalism.push({ line, from });
      const w = String(line).trim().split(/\s+/);
      if (w.length === 3 && w[1] === "implies") M.nouns[w[2]] = w[0];
    }
    for (const c of b.concepts ?? []) { const t = type(c.name, from); t.declared = true; t.from = from; }
    for (const c of b.contexts ?? []) {
      // (a predicate may be declared of more than one type: each is a form of it)
      let p = M.contexts.get(c.name);
      if (!p) M.contexts.set(c.name, p = { name: c.name, subject: c.subject_type, target: c.target_type, from, forms: [], reads: new Set(), writes: new Set(), said: 0 });
      if (p.forms.some(f => f.subject === c.subject_type && f.target === c.target_type)) { M.problems.push(`${c.name} is declared twice of ${c.subject_type}`); continue; }
      p.forms.push({ subject: c.subject_type, target: c.target_type, from });
      type(c.subject_type).out.push({ name: c.name, target: c.target_type }); type(c.target_type).in.push({ name: c.name, subject: c.subject_type });
    }
    for (const p of b.patterns ?? []) M.patterns.set(p.name, { name: p.name, from, body: p.body ?? [], clauses: (p.body ?? []).map(clause), of: [], generates: [] });
    for (const c of b.seed?.concepts ?? []) {
      const th = M.things.get(c.name) ?? { name: c.name, types: [], from, out: [], in: [] };
      for (const t of c.types ?? []) { if (!th.types.includes(t)) th.types.push(t); type(t).things.push(c.name); }
      M.things.set(c.name, th);
    }
    for (const [s, p, o] of b.seed?.triples ?? []) {
      const t = { s: String(s), p: String(p), o, from };
      M.triples.push(t);
      if (M.contexts.has(t.p)) M.contexts.get(t.p).said++;
      if (engineName(t.p) === "is") { if (o === "Event" && M.concepts.has(t.s)) { M.concepts.get(t.s).event = true; M.events.push(t.s); } }
      const a = M.things.get(t.s) ?? (M.concepts.has(t.s) ? null : M.things.set(t.s, { name: t.s, types: [], from, out: [], in: [] }).get(t.s));
      if (a) a.out.push(t);
      if (typeof o === "string" && M.things.has(o)) M.things.get(o).in.push(t);
    }
  }
  // the implications, and what each reads and writes
  for (const b of bundles) for (const i of b.implications ?? []) {
    const of = M.patterns.get(i.of), gen = M.patterns.get(i.generates);
    if (!of || !gen) { M.problems.push(`implication ${i.name} names a pattern that is not in the bundle`); continue; }
    const vt = new Map();
    for (const cl of [...of.clauses, ...gen.clauses]) for (const t of [cl.s, cl.o]) if (t?.kind === "var" && t.type) vt.set(t.name, t.type);
    const r = { name: i.name, from: b.name ?? "untitled", of, gen, reads: new Set(), nots: new Set(), writes: new Set(), types: new Set(), mints: [] };
    const touch = (cl, how) => {
      if (cl.cond) return;
      for (const t of [cl.s, cl.o]) {
        if (!t) continue;
        const ty = t.kind === "var" ? (t.type ?? vt.get(t.name)) : null;
        if (ty && M.concepts.has(ty)) { r.types.add(ty); M.concepts.get(ty)[how].add(r.name); }
        if (t.kind === "expr") M.notation.arithmetic++;
      }
      if (cl.mint) { M.notation.MINT++; const ty = cl.s.type; if (ty) { r.mints.push(ty); if (M.concepts.has(ty)) M.concepts.get(ty).minted.add(r.name); } return; }
      if (cl.not) M.notation.NOT++;
      const k = keyOf(cl, vt);
      (how === "writes" ? r.writes : cl.not ? r.nots : r.reads).add(k);
      if (M.contexts.has(cl.p)) M.contexts.get(cl.p)[how].add(r.name);
    };
    for (const cl of of.clauses) touch(cl, "reads");
    for (const cl of gen.clauses) touch(cl, "writes");
    of.of.push(r.name); gen.generates.push(r.name);
    M.implications.push(r);
  }
  // which implication feeds which: one writes what another reads (or what another waits not to be there)
  for (const r of M.implications) { r.feeds = new Set(); r.fedBy = new Set(); r.stops = new Set(); }
  for (const a of M.implications) for (const b of M.implications) {
    for (const k of a.writes) {
      if (b.reads.has(k)) { a.feeds.add(b.name); b.fedBy.add(a.name); }
      if (b.nots.has(k)) a.stops.add(b.name);
    }
  }
  return M;
}

// The map of concepts: a node a concept that has anything said of or to it, an edge for each pair with the
// contexts that join them. Concepts everything points at (Concept, Int) are left out of the lines, or the map
// would be a star: they are shown on the type itself.
export function conceptMap(M, { is = false } = {}) {
  const pairs = new Map();
  const pair = (a, b, name) => { const k = `${a}|${b}`; if (!pairs.has(k)) pairs.set(k, { s: a, o: b, preds: [] }); if (!pairs.get(k).preds.includes(name)) pairs.get(k).preds.push(name); };
  for (const p of M.contexts.values()) for (const f of p.forms) if (!M.plain.has(f.subject) && !M.plain.has(f.target)) pair(f.subject, f.target, p.name);
  // (what one concept IS said to be of another: drawn where it is the structure itself, as in salt's own library)
  if (is) for (const t of M.triples) if (engineName(t.p) === "is" && M.concepts.get(t.s)?.declared && M.concepts.get(t.o)?.declared) pair(t.s, t.o, "is");
  const edges = [...pairs.values()];
  const used = new Set(edges.flatMap(e => [e.s, e.o]));
  const nodes = [...M.concepts.values()].filter(t => !M.plain.has(t.name) && (used.has(t.name) || t.out.length || t.reads.size || t.writes.size))
    .map(t => ({ id: t.name, label: t.name, event: t.event, from: t.from, weight: t.out.length + t.in.length, things: t.things.length }));
  const ids = new Set(nodes.map(n => n.id));
  return { nodes, edges: edges.filter(e => ids.has(e.s) && ids.has(e.o)) };
}

// One pattern as a small graph: a node a variable or named thing, a line a clause between two of them. A
// clause that only gives a thing a value (a number, a piece of text, something worked out) is written on the
// thing itself, as a line under its name, or a pattern with ten numbers in it would be ten more nodes.
const VALUE = new Set(["Int", "Words"]);
export function patternGraph(pattern) {
  const nodes = new Map(), edges = [], notes = [];
  const isValue = (t) => t.kind === "num" || t.kind === "text" || t.kind === "expr" || (t.kind === "var" && VALUE.has(t.type));
  const node = (t) => {
    const id = t.kind === "var" ? t.name : "=" + t.name;
    if (!nodes.has(id)) nodes.set(id, { id, kind: t.kind, name: t.name, type: null, attrs: [] });
    if (t.kind === "var" && t.type) nodes.get(id).type = t.type;
    return nodes.get(id);
  };
  for (const cl of pattern.clauses) {
    if (cl.cond) { notes.push(cl.words ?? cl.text); continue; }
    if (cl.mint) { node(cl.s).minted = true; continue; }
    if (isValue(cl.o) && !isValue(cl.s)) {
      let text = cl.o.kind === "var" ? cl.o.name : cl.o.text;
      if (cl.o.kind === "expr") { notes.push(`${cl.p} = ${cl.o.text}`); text = "\u0192"; }
      node(cl.s).attrs.push({ pred: cl.p, text, not: !!cl.not });
      continue;
    }
    edges.push({ s: node(cl.s).id, o: node(cl.o).id, pred: cl.p, not: !!cl.not });
  }
  return { nodes: [...nodes.values()], edges, notes };
}

// The seeded concepts that are one concept (every ToyKind, say) as a table: a row each, a column a context.
export function table(M, typeName) {
  const t = M.concepts.get(typeName); if (!t) return { columns: [], rows: [] };
  const columns = [], rows = [];
  for (const name of t.things) {
    const th = M.things.get(name), cells = {};
    for (const tr of th.out) { if (engineName(tr.p) === "is") continue; (cells[tr.p] ??= []).push(tr.o); if (!columns.includes(tr.p)) columns.push(tr.p); }
    rows.push({ name, cells });
  }
  return { columns, rows };
}

// A plain-words count of what is here.
export function summary(M) {
  return { concepts: [...M.concepts.values()].filter(t => t.declared).length, contexts: M.contexts.size, patterns: M.patterns.size, implications: M.implications.length,
    seeded: M.things.size, triples: M.triples.length, events: M.events.length };
}

// A pattern written as Cypher: another notation for the same thing, to read beside salt's own.
//   a context is a relationship type        (n)-[:NUDGES]->(a)
//   IS is a label                           (n:Nudge), and  n IS Applied  is  n:Applied
//   a pattern is a MATCH, a NOT is a NOT    WHERE NOT n:Applied AND NOT EXISTS { ... }
//   what is generated is CREATE and SET     CREATE (k2:Feeling), (k2)-[:FEELS]->(a)   SET n:Applied
// A named concept is written ({name: '...'}); a number or text is ({value: ...}); something worked out is
// written where its value goes, with salt's own min and max. A variable carries its label where it first
// appears. `known` is the variables already bound (those of the pattern an implication is of, when writing
// the pattern it generates).
const cyExpr = (e) => {
  if (!Array.isArray(e)) return String(e);
  const [op, ...a] = e;
  return ["+", "-", "*", "/"].includes(op) && a.length === 2 ? `(${cyExpr(a[0])} ${op} ${cyExpr(a[1])})` : `${op}(${a.map(cyExpr).join(", ")})`;
};
const cyQuote = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
export function patternCypher(pattern, { generates = false, known = new Set() } = {}) {
  const seen = new Set(known), raw = pattern.body ?? [];
  const node = (t, src) => {
    if (t.kind === "var") { const first = !seen.has(t.name); seen.add(t.name); return first && t.type ? `(${t.name}:${t.type})` : `(${t.name})`; }
    if (t.kind === "const") return `({name: ${cyQuote(t.name)}})`;
    if (t.kind === "expr") return `({value: ${cyExpr(src)}})`;
    return `({value: ${t.text}})`;
  };
  const path = (cl, c) => `${node(cl.s, c[c.length - 3])}-[:${/^[A-Za-z_][A-Za-z0-9_]*$/.test(cl.p) ? cl.p : "`" + cl.p + "`"}]->${node(cl.o, c[c.length - 1])}`;
  const isMark = (cl) => engineName(cl.p) === "is" && cl.o.kind === "const" && cl.s.kind === "var";
  const list = (word, items) => items.length ? `${word} ${items.join(",\n" + " ".repeat(word.length + 1))}` : null;
  if (generates) {
    const made = [], marks = [];
    pattern.clauses.forEach((cl, i) => {
      if (cl.cond) return;
      if (cl.mint) { seen.add(cl.s.name); made.push(`(${cl.s.name}${cl.s.type ? ":" + cl.s.type : ""})`); }
      else if (isMark(cl)) marks.push(`${cl.s.name}:${cl.o.name}`);
      else made.push(path(cl, raw[i]));
    });
    return [list("CREATE", made), list("SET", marks)].filter(Boolean).join("\n");
  }
  const paths = [], where = [], nots = [];
  pattern.clauses.forEach((cl, i) => {
    if (cl.mint) return;
    if (cl.cond) { where.push(cl.text); return; }
    if (cl.not) nots.push([cl, raw[i]]);
    else if (isMark(cl)) { where.push(`${cl.s.name}:${cl.o.name}`); }
    else paths.push(path(cl, raw[i]));
  });
  // (a variable bound only by a mark still has to be matched)
  for (const cl of pattern.clauses) if (!cl.mint && !cl.not && !cl.cond && isMark(cl) && !seen.has(cl.s.name)) { seen.add(cl.s.name); paths.push(`(${cl.s.name}${cl.s.type ? ":" + cl.s.type : ""})`); }
  for (const [cl, c] of nots) {
    if (isMark(cl) && seen.has(cl.s.name)) { where.push(`NOT ${cl.s.name}:${cl.o.name}`); continue; }
    const inner = new Set(seen), keep = [...seen];           // what a NOT introduces is its own, and gets its label inside
    seen.clear(); for (const v of keep) seen.add(v);
    where.push(`NOT EXISTS { ${path(cl, c)} }`);
    seen.clear(); for (const v of inner) seen.add(v);
  }
  return [list("MATCH", paths), where.length ? `WHERE ${where.join("\n  AND ")}` : null].filter(Boolean).join("\n");
}
export function implicationCypher(r) {
  const known = new Set();
  for (const cl of r.of.clauses) if (!cl.not && !cl.mint && !cl.cond) for (const t of [cl.s, cl.o]) if (t?.kind === "var") known.add(t.name);
  return patternCypher(r.of) + "\n" + patternCypher(r.gen, { generates: true, known });
}
