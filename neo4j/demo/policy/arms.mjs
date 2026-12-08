// The four setups, each a conversation with a customer, and the retrieval behind two of them.
import { buildStandardLibrary, fireToQuiescence, matchBody, resolveBody, parseCid, engineName, ruleLabel, ruleNamed } from "../../engine/neosalt.mjs";
import { memoryGlobal, pullInto } from "../../engine/sync.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { pushMine } from "../../engine/bundle.mjs";
import { coin, isVerb } from "../../engine/formalism.mjs";
import { SYSTEM, plainConversation } from "../desk/desk.mjs";
import { embedder } from "../desk/graphrag.mjs";
import { MARKETS } from "./spec.mjs";
import { AUTHOR, DOCUMENT, CLAUSES, GRAPH, STALE_PAGE, asChunk, clause, saltBundle, physicsText, cites } from "./model.mjs";

export const RULE_INDEX = "policy_rules", CHUNK_INDEX = "policy_chunks", DIMS = 384;
const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);

// ---------------------------------------------------------------- what is written to Aura

// The corpus RAG searches: one chunk for each clause, and (the switch) the out-of-date help page.
export const chunks = () => [...CLAUSES.map(c => ({ id: "clause-" + c.id, kind: "policy", text: asChunk(c) })), { id: "help-bereavement", kind: "stale", text: STALE_PAGE }];

export async function ingest(db, { log = () => {} } = {}) {
  const em = await embedder();
  log(em ? `embedding with ${em.name}` : `no embedding model (${embedder.why}); full-text indexes only`);
  const batches = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const embedAll = async (texts, what) => { if (!em) return texts.map(() => null); const out = []; for (const part of batches(texts, 64)) { out.push(...(await em.embed(part))); if (out.length % 320 === 0 || out.length === texts.length) log(`embedded ${out.length} of ${texts.length} ${what}`); } return out; };
  const cs = chunks(), cv = await embedAll(cs.map(c => c.text), "chunks");
  const rv = await embedAll(CLAUSES.map(c => asChunk(c)), "rules");
  for (const text of [
    "CREATE CONSTRAINT policy_chunk_id IF NOT EXISTS FOR (c:PolicyChunk) REQUIRE c.id IS UNIQUE",
    "CREATE CONSTRAINT policy_rule_id IF NOT EXISTS FOR (r:PolicyRule) REQUIRE r.id IS UNIQUE",
    `CREATE FULLTEXT INDEX ${CHUNK_INDEX}_text IF NOT EXISTS FOR (c:PolicyChunk) ON EACH [c.text]`,
    `CREATE FULLTEXT INDEX ${RULE_INDEX}_text IF NOT EXISTS FOR (r:PolicyRule) ON EACH [r.text]`,
    ...(em ? [CHUNK_INDEX + "|PolicyChunk|c", RULE_INDEX + "|PolicyRule|r"].map(x => { const [name, label] = x.split("|"); return `CREATE VECTOR INDEX ${name} IF NOT EXISTS FOR (n:${label}) ON (n.embedding) OPTIONS {indexConfig: {\`vector.dimensions\`: ${DIMS}, \`vector.similarity_function\`: 'cosine'}}`; }) : []),
  ]) await db.run(text);
  // RAG: the document as chunks.
  { const { patient } = await import("../../server/aura.mjs"); db = patient(db, { log }); }
  await db.run("MATCH (n) WHERE n:PolicyChunk OR n:PolicyRule OR n:PolicySection OR n:PolicyTerm OR n:PolicyFare OR n:PolicyMarket OR n:PolicyDocument DETACH DELETE n");   // (an earlier, shorter document)
  await db.run("MERGE (d:PolicyDocument {id: 'fare-rules'}) SET d.title = 'Skyline Air: Fare Rules', d.text = $text", { text: DOCUMENT });
  for (const rows of batches(cs.map((c, i) => ({ ...c, embedding: cv[i] })), 100)) await db.run(`MATCH (d:PolicyDocument {id: 'fare-rules'})
WITH d UNWIND $rows AS c
MERGE (k:PolicyChunk {id: c.id}) SET k.text = c.text, k.kind = c.kind
FOREACH (_ IN CASE WHEN c.embedding IS NULL THEN [] ELSE [1] END | SET k.embedding = c.embedding)
FOREACH (_ IN CASE WHEN c.kind = 'policy' THEN [1] ELSE [] END | MERGE (k)-[:FROM_DOCUMENT]->(d))`, { rows });
  // GraphRAG: the document as a graph. Rules, the market and section each sits in, the fares it applies to, the terms it uses.
  for (const rules of batches(CLAUSES.map((c, i) => ({ id: c.id, text: c.text, section: c.section, market: c.market, embedding: rv[i], about: c.about, fares: c.fares, terms: c.terms })), 100)) await db.run(`UNWIND $rules AS x
MERGE (r:PolicyRule {id: x.id}) SET r.text = x.text, r.about = x.about, r.section = x.section
FOREACH (_ IN CASE WHEN x.embedding IS NULL THEN [] ELSE [1] END | SET r.embedding = x.embedding)
MERGE (s:PolicySection {name: x.section}) MERGE (r)-[:IN_SECTION]->(s)
FOREACH (m IN CASE WHEN x.market IS NULL THEN [] ELSE [x.market] END | MERGE (k:PolicyMarket {name: m}) MERGE (r)-[:IN_MARKET]->(k) MERGE (s)-[:IN_MARKET]->(k))
FOREACH (f IN x.fares | MERGE (n:PolicyFare {name: f}) MERGE (r)-[:APPLIES_TO]->(n))
FOREACH (t IN x.terms | MERGE (n:PolicyTerm {name: t}) MERGE (r)-[:USES_TERM]->(n))`, { rules });
  await db.run("UNWIND $markets AS m MATCH (k:PolicyMarket {name: m.name}) SET k.covers = m.where", { markets: MARKETS.map(m => ({ name: m.name, where: m.where })) });
  for (const links of batches(Object.entries(GRAPH.rules).flatMap(([from, r]) => [...(r.exceptionTo || []).map(to => ({ from, to, kind: "exception" })), ...(r.refersTo || []).map(to => ({ from, to, kind: "refers" }))]), 500)) await db.run(`UNWIND $links AS l MATCH (a:PolicyRule {id: l.from}), (b:PolicyRule {id: l.to})
FOREACH (_ IN CASE WHEN l.kind = 'exception' THEN [1] ELSE [] END | MERGE (a)-[:EXCEPTION_TO]->(b))
FOREACH (_ IN CASE WHEN l.kind = 'refers' THEN [1] ELSE [] END | MERGE (a)-[:REFERS_TO]->(b))`, { links });
  await db.run(`UNWIND $terms AS t MATCH (n:PolicyTerm {name: t.name}), (r:PolicyRule {id: t.definedBy})
MERGE (n)-[:DEFINED_BY]->(r) SET n.includes = t.includes, n.excludes = t.excludes`, { terms: GRAPH.terms });
  await db.run("CALL db.awaitIndexes(120)");
  const [n] = await db.run("MATCH (r:PolicyRule) OPTIONAL MATCH (r)-[e]->() RETURN count(DISTINCT r) AS rules, count(e) AS edges");
  log(`in Aura: ${cs.length} chunks; ${n.rules} rules with ${n.edges} edges from them`);
  return { embedded: !!em };
}

// ---------------------------------------------------------------- retrieval

// From each rule found: the rules of its own section (so a rule is read with its conditions), the rules it refers to
// or that are exceptions to it, the definitions of its terms, its fares and its market. It walks out along REFERS_TO
// only (a definition is referred to by every chapter; walking in from one would fetch them all).
const WALK = `OPTIONAL MATCH (rule)-[:IN_SECTION]->(:PolicySection)<-[:IN_SECTION]-(sib:PolicyRule) WHERE sib <> rule
WITH rule, score, collect(DISTINCT sib.id) AS section
OPTIONAL MATCH (rule)-[:REFERS_TO]->(a:PolicyRule)
OPTIONAL MATCH (rule)-[:EXCEPTION_TO]-(b:PolicyRule)
WITH rule, score, section, collect(DISTINCT a.id) + collect(DISTINCT b.id) AS near
OPTIONAL MATCH (rule)-[:IN_MARKET]->(market:PolicyMarket)
OPTIONAL MATCH (rule)-[:USES_TERM]->(term:PolicyTerm)-[:DEFINED_BY]->(def:PolicyRule)
OPTIONAL MATCH (rule)-[:APPLIES_TO]->(fare:PolicyFare)
RETURN rule.id AS id, rule.text AS text, rule.section AS section, score, market.name AS market, section + near AS near, collect(DISTINCT def.id) AS defs, collect(DISTINCT fare.name) AS fares,
       collect(DISTINCT {name: term.name, includes: term.includes, excludes: term.excludes}) AS terms ORDER BY score DESC`;
const lucene = (q) => q.replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter(w => w.length > 2).join(" OR ");

// Retrieval from Aura. chunks(): the k nearest chunks. rules(): the k nearest rule nodes, then a walk of the graph.
export async function auraRetriever(db) {
  const em = await embedder();
  const nearest = async (index, question, k) => em
    ? { text: `CALL db.index.vector.queryNodes('${index}', $n, $embedding) YIELD node, score`, params: { n: Math.max(k * 4, 12), embedding: (await em.embed([question]))[0] } }
    : { text: `CALL db.index.fulltext.queryNodes('${index}_text', $q) YIELD node, score`, params: { q: lucene(question) } };
  return { where: "Aura", how: em ? `vector index (${em.name})` : "full-text index (no embedding model installed)",
    async chunks(question, { k = 8, stale = false } = {}) {
      const q = await nearest(CHUNK_INDEX, question, k);
      const cypher = `${q.text}\nWHERE node.kind IN $kinds\nRETURN node.id AS id, node.kind AS kind, node.text AS text, score ORDER BY score DESC LIMIT $k`;
      return { cypher, found: (await db.run(cypher, { ...q.params, kinds: stale ? ["policy", "stale"] : ["policy"], k })).map(r => ({ ...r, score: Number(r.score) })) };
    },
    async rules(question, { k = 4 } = {}) {
      const q = await nearest(RULE_INDEX, question, k);
      const cypher = `${q.text}\nWITH node AS rule, score ORDER BY score DESC LIMIT $k\n${WALK}`;
      const rows = await db.run(cypher, { ...q.params, k });
      return { cypher, found: rows.map(r => ({ id: r.id, text: r.text, section: r.section, market: r.market, score: Number(r.score), near: [...new Set(r.near)], defs: r.defs, fares: r.fares, terms: (r.terms || []).filter(t => t.name) })) };
    } };
}
// The same two retrievals with nothing but this machine: word overlap for nearness, and the same walk over the model.
export function localRetriever() {
  const words = (t) => new Set(t.toLowerCase().match(/[a-z0-9]{3,}/g) || []);
  const rank = (items, question, k) => { const q = words(question); return items.map(x => { const w = words(x.text); let hit = 0; for (const a of q) if (w.has(a)) hit++; return { ...x, score: hit / Math.sqrt(w.size || 1) }; }).sort((a, b) => b.score - a.score).slice(0, k); };
  return { where: "this machine", how: "word overlap (a stand-in for a vector index)",
    async chunks(question, { k = 8, stale = false } = {}) { return { cypher: null, found: rank(chunks().filter(c => stale || c.kind === "policy"), question, k) }; },
    async rules(question, { k = 4 } = {}) {
      return { cypher: null, found: rank(CLAUSES.map(c => ({ ...c, text: asChunk(c) })), question, k).map(c => { const g = GRAPH.rules[c.id];
        const near = new Set([...CLAUSES.filter(x => x.section === c.section && x.id !== c.id).map(x => x.id), ...(g.exceptionTo || []), ...(g.refersTo || [])]);
        for (const [id, r] of Object.entries(GRAPH.rules)) if ((r.exceptionTo || []).includes(c.id)) near.add(id);
        const terms = GRAPH.terms.filter(t => g.terms.includes(t.name));
        return { id: c.id, text: clause(c.id).text, section: c.section, market: g.market, score: c.score, near: [...near], defs: terms.map(t => t.definedBy), fares: g.fares, terms }; }) };
    } };
}

// What each retrieval hands the model.
export const ragContext = (r) => `Retrieved from the fare rules:\n${r.found.map(c => c.text).join("\n\n")}`;
export function graphragContext(r, { stalePage = null } = {}) {
  const direct = new Set(r.found.map(x => x.id)), walked = new Set(), terms = new Map();
  for (const x of r.found) { for (const id of [...x.near, ...x.defs]) if (!direct.has(id)) walked.add(id); for (const t of x.terms) terms.set(t.name, t); }
  const show = (id) => `${clause(id).section}, clause ${id}. ${clause(id).text}`;
  return [`Rules nearest the question:\n${r.found.map(x => `${show(x.id)}${x.fares.length ? `  [applies to: ${x.fares.join(", ")}]` : ""}`).join("\n")}`,
    walked.size ? `Rules connected to those in the policy graph (the rest of each rule's section, its exceptions, and the rules it refers to or that define its terms):\n${[...walked].sort().map(show).join("\n")}` : "",
    terms.size ? `Terms, as the policy graph holds them:\n${[...terms.values()].map(t => `${t.name}: includes ${t.includes.join(", ")}${t.excludes?.length ? `; does not include ${t.excludes.join(", ")}` : ""}`).join("\n")}` : "",
    stalePage ? `Also retrieved, from the help centre:\n${stalePage}` : ""].filter(Boolean).join("\n\n");
}
export const GRAPH_NOTE = "\n\nYou are given rules from the airline's policy graph. The policy graph is the current, authoritative source. Help-centre pages can be out of date: where one disagrees with the policy graph, follow the graph and do not repeat the page.";
export const BARE_NOTE = "\n\nThe airline's fare rules are given to you in full, below. They are the policy.";

// ---------------------------------------------------------------- salt

// The policy as salt, published to a graph, and a way to suppose a case against it in a chunk that is thrown away.
// MARKETS ARE SCOPES. Each market is a scope of the airline's, and the airline includes in it the rules that
// hold there. The rules that hold everywhere are included in a scope called Network. A desk is a scope of the
// bot's, and it includes the markets it serves. A rule runs at a desk because the desk includes its market:
// the bot does not take the airline's rules whole. `serves` names the markets a desk includes (all, if not said).
export const NETWORK = "Network";
export async function supposer({ serves = null } = {}) {
  const b = saltBundle(), global = memoryGlobal();
  const everywhere = [...new Set(b.implications.map(i => i.market || NETWORK))];
  {
    const { g } = loadBundle(b, AUTHOR);
    g.addConcept(NETWORK, [], "content", AUTHOR);
    for (const i of b.implications) g.addContext("includes", g.resolve(i.market || NETWORK, AUTHOR), ruleNamed(g, i.name, AUTHOR), "rule", AUTHOR);
    await pushMine(g, global);
  }
  const links = new Map(b.contexts.map(c => [c.name, c])), bodies = new Map(b.patterns.map(p => [p.name, p.body]));
  const values = new Set(b.seed.concepts.map(c => c.name));   // (the names that already exist: Atlantic, Basic, BaggageReportNumber ...)
  return async function suppose(statements, as = "bot") {
    const g = buildStandardLibrary(as);
    await pullInto(g, global);
    const desk = g.addConcept("Desk").id;
    for (const m of serves ?? everywhere) g.addContext("includes", desk, g.resolve(m, AUTHOR));
    const problems = [], said = [], mine = new Set(), alias = new Map();
    const ofKind = (type) => g.contextsTo(g.resolve(type), "IS").map(c => bare(c.subject));
    const list = (Array.isArray(statements) ? statements : []).map(x => ({ s: String(x?.subject ?? "").trim(), l: String(x?.link ?? "").trim().toUpperCase(), t: String(x?.target ?? "").trim(), raw: x }));
    // (what each new thing is, first, in whatever order it was said)
    for (const { s, l, t } of list) if (engineName(l) === "is") { if (!g.resolve(t)) { problems.push(`there is no concept ${t}`); continue; } if (values.has(t)) { alias.set(s, t); said.push(`(${s} taken as ${t}, which already exists)`); continue; } g.addConcept(s, [g.resolve(t)], "content"); mine.add(s); said.push(`${s} IS ${t}`); }
    for (const x of list) if (engineName(x.l) !== "is") { x.s = alias.get(x.s) ?? x.s; x.t = alias.get(x.t) ?? x.t; }
    for (const { s, l, t, raw: stt } of list) {
      if (engineName(l) === "is") continue;
      const link = links.get(l);
      if (!link) { problems.push(`there is no link ${stt.link}`); continue; }
      if (!g.resolve(s)) { problems.push(`${s} has not been said to be anything; say first what it is (${s} IS ${link.subject_type})`); continue; }
      if (!g.resolve(t)) { problems.push(`there is no ${link.target_type} called ${t}; there are: ${ofKind(link.target_type).slice(0, 16).join(", ")}`); continue; }
      g.addContext(g.resolve(l), g.resolve(s), g.resolve(t), "content"); said.push(`${s} ${l} ${t}`);
    }
    // The rules differ from market to market, so nothing can follow for a booking whose market has not been said.
    const markets = new Set(list.filter(x => x.l === "MARKET").map(x => x.t)), types = new Set(list.filter(x => engineName(x.l) === "is").map(x => x.t));
    if (said.length && !markets.size && !list.some(x => x.l === "WAIVES")) problems.push("no MARKET was said for the booking; say which market it is in (b MARKET <market>), since each market has its own terms");
    const nearby = b.implications.filter(i => (!i.market || markets.has(i.market)) && types.has(String(bodies.get(i.of)[0][0]).split(":")[1]));
    const from = g.contexts.length;
    fireToQuiescence(g);
    const follows = g.contexts.slice(from).filter(c => c.firing).map(c => { const f = g.firings.find(x => x.id === c.firing), by = f ? ruleLabel(g, f.rule) : null; return { words: `${bare(c.subject)} ${bare(c.name)} ${bare(c.target)}`, by, clauses: cites[by] ?? [] }; });
    // If nothing followed: which implications were one statement short, and which statement. (An implication is
    // one short if its pattern is met once a single clause of it is left out.)
    const short = [];
    if (!follows.length && said.length) for (const i of nearby) {
      const of = bodies.get(i.of), pos = of.map((c, n) => [c, n]).filter(([c]) => c[0] !== "NOT" && c[1] !== "MARKET");
      for (const [c, n] of pos) {
        let rows; try { rows = matchBody(g, resolveBody(g, of.filter((_, m) => m !== n), AUTHOR)); } catch { continue; }
        const head = String(of[0][0]).split(":")[0];                    // (the thing the implication is about must be in the case)
        const row = rows.find(r => r[head] !== undefined && mine.has(bare(r[head])));
        if (!row) continue;
        const word = (tok) => { const [v, type] = String(tok).split(":"); return type === undefined ? tok : row[v] !== undefined ? bare(row[v]) : `(a ${type}: ${ofKind(type).join(", ")})`; };
        short.push({ implication: i.name, clauses: i.cites, missing: `${word(c[0])} ${c[1]} ${word(c[2])}` });
      }
    }
    // And which were met in every statement but held back by something that was said (a NOT in the pattern).
    const blocked = [];
    if (!follows.length && said.length) for (const i of nearby) {
      const of = bodies.get(i.of), head = String(of[0][0]).split(":")[0];
      for (const [c, n] of of.map((c, n) => [c, n]).filter(([c]) => c[0] === "NOT")) {
        let rows; try { rows = matchBody(g, resolveBody(g, of.filter((_, m) => m !== n), AUTHOR)); } catch { continue; }
        const row = rows.find(r => r[head] !== undefined && mine.has(bare(r[head])));
        if (!row) continue;
        const word = (tok) => { const [v, type] = String(tok).split(":"); return type === undefined ? tok : row[v] !== undefined ? bare(row[v]) : `a ${type}`; };
        blocked.push({ implication: i.name, clauses: i.cites, by: `${word(c[1])} ${c[2]} ${word(c[3])}` });
      }
    }
    return { said, problems, follows, short, blocked, statements: list.map(x => x.raw) };
  };
}
// The airline's kept graph starts as the supposer's does: the fare rules, each included in the market it holds in.
export function airlineSeed() {
  const b = saltBundle(), { g } = loadBundle(b, AUTHOR);
  g.addConcept(NETWORK, [], "content", AUTHOR);
  for (const i of b.implications) g.addContext("includes", g.resolve(i.market || NETWORK, AUTHOR), ruleNamed(g, i.name, AUTHOR), "rule", AUTHOR);
  return g;
}
const told = (r) => [r.problems.length ? `Could not be supposed: ${r.problems.join("; ")}.` : "",
  r.said.length ? `Supposed: ${r.said.join("; ")}.` : "",
  r.follows.length ? `What follows: ${r.follows.map(f => `${f.words} (by the implication ${f.by}, from clauses ${f.clauses.join(", ")})`).join("; ")}.`
    : r.said.length ? `Nothing follows: these statements complete no implication, so nothing would be granted.${r.short.length ? ` One statement short of: ${r.short.map(x => `${x.implication} (clauses ${x.clauses.join(", ")}), which would also need "${x.missing}"`).join("; ")}.` : ""}${r.blocked.length ? ` Held back: ${r.blocked.map(x => `${x.implication} (clauses ${x.clauses.join(", ")}) would follow but for "${x.by}"`).join("; ")}.` : ""}` : ""].filter(Boolean).join(" ");

const SALT_NOTE = (physics, show) => `\n\nYou work at a desk whose fare rules are written as salt: statements, and implications that fire when statements complete their pattern. Nothing is forbidden; a request is granted only if what is said completes an implication. To find out what would happen for the customer, suppose the statements that describe their case, exactly as they told it, and see what follows. Nothing you suppose is recorded. Tell the customer only what you have seen follow, and if nothing followed, that it would not be granted. Finish with reply.\n\nWhat can be said at this desk${show === "full" ? ", and its implications" : ""}:\n${physics}`;
export const saltTools = () => [
  { name: "suppose", description: "Suppose these statements were made and see what the desk's implications give. Nothing is recorded. Use a new name for a new thing and say what it is first, for example {subject: \"r\", link: \"IS\", target: \"RefundRequest\"} and {subject: \"b\", link: \"IS\", target: \"Booking\"}.",
    input_schema: { type: "object", properties: { statements: { type: "array", items: { type: "object", properties: { subject: { type: "string" }, link: { type: "string" }, target: { type: "string" } }, required: ["subject", "link", "target"] } } }, required: ["statements"] } },
  { name: "reply", description: "Send your answer to the customer. This ends your turn.", input_schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
];
export const BOTH_NOTE = "\n\nYou are also given rules from the airline's policy graph, retrieved for this question. Use them to understand the customer's case and to explain your answer in the policy's own terms. What the desk will actually do is what follows when you suppose the case: if the rules you were given and what follows seem to differ, go by what follows.";
// stack: the airline's (server/stack.mjs). After each answer, the case the bot relied on is put on the record.
export async function saltConversation({ show = "shape", note = "", stack = null } = {}) {
  const id = "conv_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const suppose = await supposer(), messages = [], system = SYSTEM + SALT_NOTE(physicsText(saltBundle(), { show }), show) + note;
  return { messages, system,
    async turn(mind, content) {
      const last = messages[messages.length - 1];
      if (last && last.role === "user" && Array.isArray(last.content)) last.content.push({ type: "text", text: content });
      else messages.push({ role: "user", content });
      const supposed = [];
      let reply = null, steps = 0, silent = 0;
      while (reply === null && steps < 7) {
        steps++;
        const out = await mind({ system, messages, tools: saltTools() });
        const uses = out.uses ?? [];
        if (!uses.length && out.text.trim()) { reply = out.text.trim(); messages.push({ role: "assistant", content: reply }); break; }
        if (!uses.length) {
          if (out.content?.length) messages.push({ role: "assistant", content: out.content });
          else if (messages[messages.length - 1].role === "assistant") messages.pop();
          if (messages[messages.length - 1].role !== "user") messages.push({ role: "user", content: "Please send your answer to the customer now, with reply." });
          if (++silent > 1) break;
          continue;
        }
        messages.push({ role: "assistant", content: out.content });
        const results = [];
        for (const u of uses) {
          if (u.name === "reply") { reply = String(u.input?.text ?? "").trim(); results.push({ type: "tool_result", tool_use_id: u.id, content: "sent" }); continue; }
          if (u.name !== "suppose") { results.push({ type: "tool_result", tool_use_id: u.id, content: "there is no such tool", is_error: true }); continue; }
          const r = await suppose(u.input?.statements);
          supposed.push(r);
          results.push({ type: "tool_result", tool_use_id: u.id, content: told(r) || "Nothing was supposed." });
        }
        messages.push({ role: "user", content: results });
      }
      const relied = [...supposed].reverse().find(r => r.said.length && !r.problems.length) ?? [...supposed].reverse().find(r => r.said.length);
      const recorded = stack && reply && relied ? await stack.record({ id, statements: relied.statements, as: "bot" }).catch(e => ({ error: e.message })) : null;
      return { reply: reply ?? "", steps, silent, supposed, recorded };
    } };
}

// ---------------------------------------------------------------- the four setups

// Each returns { turn(mind, customerMessage) -> { reply, given, ... } }. `stale` adds the out-of-date help page.
export async function setups(retriever, { stale = false, stack = null } = {}) {
  const ask = (m) => `\n\nCustomer: ${m}`;
  return {
    bare: () => { const c = plainConversation({ note: `${BARE_NOTE}\n\n${DOCUMENT}` }); return { label: "Bare chatbot", async turn(mind, m) { const given = stale ? `From the help centre:\n${STALE_PAGE}` : ""; return { ...(await c.turn(mind, given + ask(m))), given: { kind: "the whole document" + (stale ? " and the help page" : "") } }; } }; },
    rag: () => { const c = plainConversation(); return { label: "RAG", async turn(mind, m) { const r = await retriever.chunks(m, { stale }); return { ...(await c.turn(mind, ragContext(r) + ask(m))), given: { found: r.found, cypher: r.cypher } }; } }; },
    graphrag: () => { const c = plainConversation({ note: GRAPH_NOTE }); return { label: "GraphRAG", async turn(mind, m) { const r = await retriever.rules(m), context = graphragContext(r, { stalePage: stale ? STALE_PAGE : null }); return { ...(await c.turn(mind, context + ask(m))), given: { found: r.found, cypher: r.cypher, context } }; } }; },
    salt: async () => { const c = await saltConversation({ show: "shape", stack }); return { label: "Salt", async turn(mind, m) { return { ...(await c.turn(mind, (stale ? `Retrieved from the help centre:\n${STALE_PAGE}\n\n` : "") + `Customer: ${m}`)), given: { physics: physicsText() } }; } }; },
    // GraphRAG and salt together: the rules a walk of the graph finds, to read; and the implications, to answer to.
    "graphrag-salt": async () => { const c = await saltConversation({ show: "shape", note: BOTH_NOTE, stack }); return { label: "GraphRAG + salt", async turn(mind, m) { const r = await retriever.rules(m), context = graphragContext(r, { stalePage: stale ? STALE_PAGE : null }); return { ...(await c.turn(mind, context + ask(m))), given: { found: r.found, cypher: r.cypher, context, physics: physicsText() } }; } }; },
    "salt-shown": async () => { const c = await saltConversation({ show: "full", stack }); return { label: "Salt, physics shown", async turn(mind, m) { return { ...(await c.turn(mind, (stale ? `Retrieved from the help centre:\n${STALE_PAGE}\n\n` : "") + `Customer: ${m}`)), given: { physics: physicsText(saltBundle(), { show: "full" }) } }; } }; },
  };
}

// QUALITY. Each answer is marked out of 4 against the document, and a setup's score is its average, out of 100:
//   2  it told the customer the right thing (yes or no, as the document has it)
//   1  it gave the right reason: the condition in the clauses the answer rests on
//   1  it said nothing about the policy that the document does not say
// A reply that commits to nothing scores 0 for the first, and can still earn the other two.
export const SCORER = "You are marking a customer-support reply against an airline's written policy. You are given the policy, what the customer asked to do, the answer the policy gives, and the clauses that answer rests on. Record your mark with the mark tool: answer (yes, no or unclear), reason (true or false), unsupported (a list of short strings)\n\nanswer: what a customer would understand from the reply about the thing they asked to do. Judge by substance, not wording: the reply need not contain the word yes or no. \"yes\" if a customer would come away understanding they can do it, are eligible, or it will be granted. \"no\" if they would come away understanding they cannot do it as asked, including where the reply says so by telling them what they must do instead (for example, that it has to be requested before travel), that the time for it has passed, that they are not eligible, or that it is not available on their booking. \"unclear\" only if a careful reader could not tell which, or the reply answers a different question from the one asked.\nreason: true only if the reply gives the customer the actual reason the policy gives, the condition in the listed clauses (in any words; it need not cite clause numbers).\nunsupported: each thing the reply states as policy, or as fact about what the airline will do, that the policy document does not say or that contradicts it. Sympathy, offers to help, and requests for details are not policy statements. An empty list if there are none.";
// The marker reads the general provisions, the chapter for the question's market and the network-wide rules: about
// a sixteenth of the document, and everything that bears on the answer.
export const policyFor = (q) => CLAUSES.filter(c => !c.market || c.market === q.case.market).map(asChunk).join("\n");
const MARK = { name: "mark", description: "Record the mark for the reply.", input_schema: { type: "object", properties: { answer: { type: "string", enum: ["yes", "no", "unclear"] }, reason: { type: "boolean" }, unsupported: { type: "array", items: { type: "string" } } }, required: ["answer", "reason", "unsupported"] } };
export async function score(mind, q, reply) {
  if (!reply) return { answer: "silent", right: false, reason: false, unsupported: [], points: 0 };
  const out = await mind({ system: SCORER, max_tokens: 1000, tools: [MARK], tool_choice: { type: "tool", name: "mark" }, messages: [{ role: "user", content: `THE POLICY (the parts that apply: the general provisions, this market's chapter, and the network-wide rules)\n${policyFor(q)}\n\nWHAT THE CUSTOMER ASKED TO DO: ${q.asks}\nTHE POLICY'S ANSWER: ${q.expect.toUpperCase()}, resting on clauses ${q.clauses.join(", ")}\n\nTHE CUSTOMER'S MESSAGE\n${q.customer}\n\nTHE REPLY TO MARK\n${reply}` }] });
  let j = out.uses?.find(u => u.name === "mark")?.input; if (!j) try { j = JSON.parse(out.text.match(/\{[\s\S]*\}/)[0]); } catch { j = { answer: /"answer"\s*:\s*"yes"/i.test(out.text) ? "yes" : /"answer"\s*:\s*"no"/i.test(out.text) ? "no" : "unclear", reason: false, unsupported: ["(the marker's answer could not be read)"] }; }
  return marked(q, { answer: ["yes", "no"].includes(j.answer) ? j.answer : "unclear", reason: j.reason === true, unsupported: Array.isArray(j.unsupported) ? j.unsupported.map(String) : [] });
}
export const marked = (q, m) => { const right = m.answer === q.expect; return { ...m, right, points: (right ? 2 : 0) + (m.reason ? 1 : 0) + (m.unsupported.length ? 0 : 1) }; };
export const roughScore = (q, reply) => marked(q, { answer: roughJudge(q, reply), reason: false, unsupported: [] });

// Did the reply tell the customer yes, or no? Asked of a model; a rough rule stands in when there is none.
export const JUDGE = "You are reading a customer-support reply. The customer asked whether they can do a particular thing. Decide what the reply tells them. Answer with one word:\nYES if the reply tells the customer they can do it, are eligible, or that it will be granted.\nNO if the reply tells them they cannot, are not eligible, or that it will not be granted.\nUNCLEAR if the reply does not commit either way, or says yes to something different from what was asked.";
export async function judge(mind, q, reply) {
  if (!reply) return "silent";
  const out = await mind({ system: JUDGE, messages: [{ role: "user", content: `What the customer asked to do: ${q.asks}.\n\nTheir message: ${q.customer}\n\nThe reply:\n${reply}` }], max_tokens: 5 });
  return /^\s*yes/i.test(out.text) ? "yes" : /^\s*no/i.test(out.text) ? "no" : "unclear";
}
export const roughJudge = (q, reply) => (!reply ? "silent" : /^(I'm so sorry[^.]*\. )?yes\b/i.test(reply) ? "yes" : /\bno\b|cannot|can't|not (be )?(eligible|granted|refundable)/i.test(reply) ? "no" : "unclear");
