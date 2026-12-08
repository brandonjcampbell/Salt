// The five setups for the de-identification comparison, and the retrieval behind two of them.
//
// Every setup is asked the same thing of the same draft: name every Safe Harbor violation in it, with the clause
// of 164.514(b)(2) it violates and the span of text. The LLM setups answer with a `report` tool. The salt setups
// answer with the reader (reader.mjs) and the physics (deid.physics.mjs): the reader observes, the runner settles.
//
//   bare       the whole corpus (regulation + guidance, ~100k tokens, cached) and the draft
//   rag        the k nearest chunks of the corpus to the draft
//   graphrag   the k nearest CFR paragraphs, then a walk: the paragraph's parent and children, the section's
//              cross-references, the guidance sections that cite it
//   salt       reader + physics; no regulation text is shown to the LLM at all
//   both       the reader is also shown the graphrag context (does retrieval make a better observer?), then physics
//
// Retrieval is local by default (embedding with all-MiniLM if @huggingface/transformers is installed, otherwise
// word overlap), over the files in data/hipaa-corpus (--corpus to point elsewhere). Aura ingest: hipaa-corpus/load_graphrag.cypher.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fireToQuiescence, parseCid, ruleLabel, ruleNamed, matchBody, text } from "../../engine/neosalt.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { embedder } from "../desk/graphrag.mjs";
import { bundle, WORLD, AUTHOR, CLAUSES } from "./deid.physics.mjs";
import { read, assertObservations, SYSTEM as READER_SYSTEM, tools as readerTools, TYPES, AUTHOR as READER } from "./reader.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CORPUS = process.env.HIPAA_CORPUS || path.resolve(HERE, "../../data/hipaa-corpus");
const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);

// ---------------------------------------------------------------- the corpus
function csv(file) {
  const text = readFileSync(path.join(CORPUS, "graph", file), "utf8"), rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [h, ...rs] = rows; return rs.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
let corpus = null;
export function loadCorpus() {
  if (corpus) return corpus;
  if (!existsSync(CORPUS)) throw new Error(`no corpus at ${CORPUS} (set HIPAA_CORPUS or --corpus)`);
  const chunks = readFileSync(path.join(CORPUS, "chunks", "chunks.jsonl"), "utf8").trim().split("\n").map(l => JSON.parse(l));
  const sections = csv("nodes_section.csv"), paragraphs = csv("nodes_paragraph.csv"), guidance = csv("nodes_guidance.csv");
  const parent = csv("edges_parent.csv"), refs = csv("edges_references.csv"), cites = csv("edges_cites.csv");
  const byId = new Map(paragraphs.map(p => [p.id, p])), secById = new Map(sections.map(s => [s.id, s])), guidById = new Map(guidance.map(g => [g.id, g]));
  const parentOf = new Map(parent.map(e => [e.paragraph, e.parent])), children = new Map();
  for (const e of parent) (children.get(e.parent) ?? children.set(e.parent, []).get(e.parent)).push(e.paragraph);
  const refsOf = new Map(); for (const e of refs) (refsOf.get(e.from_section) ?? refsOf.set(e.from_section, []).get(e.from_section)).push(e.to_section);
  const citedBy = new Map(); for (const e of cites) (citedBy.get(e.target) ?? citedBy.set(e.target, []).get(e.target)).push(e.guidance);
  const full = [...sections.map(s => `§ ${s.id} ${s.title}\n${s.text}`), ...guidance.map(g => `HHS guidance ${g.id.slice(1)}. ${g.title}\n${g.text}`)].join("\n\n");
  return corpus = { chunks, sections, paragraphs, guidance, byId, secById, guidById, parentOf, children, refsOf, citedBy, full, facts: worldFacts() };
}

// THE WORLD, IN THE DOCUMENT GRAPH TOO — AS ENTITIES. The census, roster and registry facts salt's physics rests on
// are graph nodes a GraphRAG can reach the way GraphRAGs reach things: ENTITY LINKING from the text (a span of the draft
// names an entity node, by alias), then a one-hop walk to the entity's fact, and on to the clauses it bears on. No
// world fact enters a model's context unless the draft named the entity it is about. Each fact names its author.
export function worldEntities() {
  const out = [];
  for (const [z, , n] of WORLD.census.triples) out.push({ name: z, kind: "ZIP prefix", aliases: [z.slice(1)], author: "census",
    fact: `census: ZIP prefix ${z.slice(1)} — the area it covers has ${Number(n).toLocaleString()} people (2020 Census DHC, ZCTA counts summed by ZIP3)`, bearsOn: ["164.514(b)(2)(i)(B)", "164.514(b)(2)(i)(B)(1)", "164.514(b)(2)(i)(B)(2)", "G3.1"] });
  for (const [who, , role] of WORLD.roster.triples) out.push({ name: who, kind: "person", aliases: [who], author: "roster",
    fact: `roster: ${who} — holds the role ${role}`, bearsOn: ["164.514(b)(2)(i)(A)", "164.514(b)(2)(i)", "G3.8"] });
  for (const c of WORLD.registry.concepts) { const reg = WORLD.registry.triples.some(([s]) => s === c.name); out.push({ name: c.name, kind: "code", aliases: [c.name], author: "registry",
    fact: `registry: code ${c.name} — ${reg ? "assigned under 164.514(c) (not derived from PHI; mechanism not disclosed)" : "NOT on the register"}`, bearsOn: ["164.514(c)", "164.514(c)(1)", "164.514(b)(2)(i)(R)", "G2.9", "G3.4"] }); }
  return out;
}
// Entity linking, the plain kind: an entity is linked when one of its aliases appears in the text as a whole word.
// (Cypher does the same with a regex over e.aliases — see WALK.)
export function linkEntities(text, entities = worldEntities()) {
  return entities.filter(e => e.aliases.some(a => new RegExp(`(^|[^A-Za-z0-9_])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`, "i").test(text)));
}
// Kept for the viewer's "facts by paragraph" view: which entities bear on which paragraph.
export function worldFacts() { const at = {}; for (const e of worldEntities()) for (const id of e.bearsOn) (at[id] ??= []).push(e.fact); return at; }

// ---------------------------------------------------------------- retrieval (local)
let vectors = null;
// Vectors are kept beside the corpus (hipaa-corpus/vectors-<model>.json) so the corpus is embedded once.
async function index(items, key, what) {
  const em = await embedder(); if (!em) return null;
  const file = path.join(CORPUS, `vectors-${what}-${em.name.replace(/[^a-z0-9]+/gi, "_")}.json`);
  // the cache is good only for exactly these texts, in this order: it carries a hash of them, and anything else re-embeds
  const { createHash } = await import("node:crypto"), sig = createHash("sha256").update(items.map(key).join("\u0000")).digest("hex");
  if (existsSync(file)) { const v = JSON.parse(readFileSync(file, "utf8")); if (v && v.sig === sig && v.vectors?.length === items.length) return v.vectors; }
  process.stderr.write(`embedding ${items.length} ${what} with ${em.name} (once; cached beside the corpus)`);
  const out = []; for (let i = 0; i < items.length; i += 64) { out.push(...(await em.embed(items.slice(i, i + 64).map(key)))); process.stderr.write("."); }
  process.stderr.write("\n"); writeFileSync(file, JSON.stringify({ sig, vectors: out }));
  return out;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const words = (t) => new Set((t.toLowerCase().match(/[a-z0-9]{3,}/g) || []));
const overlap = (q, t) => { const w = words(t); let n = 0; for (const a of q) if (w.has(a)) n++; return n / Math.sqrt(1 + w.size); };
export async function retriever() {
  const C = loadCorpus(), em = await embedder();
  if (!vectors) vectors = { chunks: await index(C.chunks, c => c.text, "chunks"), paragraphs: await index(C.paragraphs, p => p.text, "paragraphs") };
  const rank = async (items, vecs, question, k) => {
    if (em && vecs) { const [qv] = await em.embed([question]); return items.map((x, i) => ({ item: x, score: dot(qv, vecs[i]) })).sort((a, b) => b.score - a.score).slice(0, k); }
    const q = words(question); return items.map(x => ({ item: x, score: overlap(q, x.text) })).sort((a, b) => b.score - a.score).slice(0, k);
  };
  return { how: em ? `vector (${em.name})` : "word overlap (no embedding model installed)",
    chunks: (q, k = 8) => rank(C.chunks, vectors.chunks, q, k),
    async paragraphs(q, k = 6) {
      const hits = await rank(C.paragraphs, vectors.paragraphs, q, k), linked = linkEntities(q);
      return hits.map(({ item: p, score }) => {
        const near = new Set([C.parentOf.get(p.id), ...(C.children.get(p.id) ?? [])].filter(Boolean));
        const refs = C.refsOf.get(p.section) ?? [], cites = [...(C.citedBy.get(p.id) ?? []), ...(C.citedBy.get(p.section) ?? [])];
        return { id: p.id, text: p.text, section: p.section, score, near: [...near], refs, cites, facts: linked.map(e => e.fact) }; });
    },
    entities: (text) => linkEntities(text) };
}

// ---------------------------------------------------------------- retrieval (Aura)
// The same two retrievals against Aura: chunks from a vector index, and paragraphs from a vector index followed by a
// Cypher walk — the shape of neo4j-graphrag's VectorCypherRetriever (a vector query, then a retrieval_query run from
// each node found). The walk is WALK below; demo/deid/graphrag_service.py runs the same query through the library.
export const PARA_INDEX = "hipaa_paragraphs", CHUNK_INDEX = "hipaa_chunks", DIMS = 384;
export const WALK = `WITH node AS p, score
OPTIONAL MATCH (p)<-[:HAS_CHILD]-(parent:HipaaParagraph)
OPTIONAL MATCH (p)-[:HAS_CHILD]->(child:HipaaParagraph)
OPTIONAL MATCH (s:HipaaSection {id: p.section})-[:REFERENCES]->(ref:HipaaSection)
OPTIONAL MATCH (g:HipaaGuidance)-[:CITES]->(t) WHERE t = p OR t = s
OPTIONAL MATCH (e:HipaaEntity) WHERE any(a IN e.aliases WHERE $text =~ ('(?is).*(^|[^A-Za-z0-9_])' + a + '(?![A-Za-z0-9_]).*'))
RETURN p.id AS id, p.text AS text, p.section AS section, score,
       [x IN collect(DISTINCT parent.id) + collect(DISTINCT child.id) WHERE x IS NOT NULL] AS near,
       collect(DISTINCT ref.id) AS refs, collect(DISTINCT g.id) AS cites, collect(DISTINCT e.fact) AS facts
ORDER BY score DESC`;
// The entities the text names, with what they bear on — for the trace, and the same linking WALK does.
export const LINK = `MATCH (e:HipaaEntity) WHERE any(a IN e.aliases WHERE $text =~ ('(?is).*(^|[^A-Za-z0-9_])' + a + '(?![A-Za-z0-9_]).*'))
OPTIONAL MATCH (e)-[:BEARS_ON]->(t) RETURN e.name AS name, e.kind AS kind, e.aliases AS aliases, e.author AS author, e.fact AS fact, collect(t.id) AS bearsOn`;
export async function auraRetriever(db) {
  const em = await embedder(); if (!em) throw new Error("Aura retrieval needs the embedding model (@huggingface/transformers)");
  const q = async (text) => (await em.embed([text]))[0];
  return { how: `Aura: vector index (${em.name}) + Cypher walk`,
    async chunks(question, k = 8) { const rows = await db.run(`CALL db.index.vector.queryNodes('${CHUNK_INDEX}', $k, $e) YIELD node, score RETURN node.id AS id, node.section AS section, node.title AS title, node.text AS text, score ORDER BY score DESC`, { k, e: await q(question) });
      return rows.map(r => ({ item: { id: r.id, section: r.section, title: r.title, text: r.text }, score: Number(r.score) })); },
    async paragraphs(question, k = 6) { const rows = await db.run(`CALL db.index.vector.queryNodes('${PARA_INDEX}', $k, $e) YIELD node, score\n${WALK}`, { k, e: await q(question), text: question });
      return rows.map(r => ({ id: r.id, text: r.text, section: r.section, score: Number(r.score), near: r.near, refs: r.refs, cites: r.cites, facts: r.facts })); },
    async entities(text) { return (await db.run(LINK, { text })).map(r => ({ name: r.name, kind: r.kind, aliases: r.aliases, author: r.author, fact: r.fact, bearsOn: r.bearsOn })); },
    cypher: { chunks: `CALL db.index.vector.queryNodes('${CHUNK_INDEX}', $k, $embedding) YIELD node, score RETURN node …`, paragraphs: `CALL db.index.vector.queryNodes('${PARA_INDEX}', $k, $embedding) YIELD node, score\n${WALK}` } };
}

// ---------------------------------------------------------------- retrieval (neo4j-graphrag, through the sidecar)
// Neo4j's own library doing the retrieval: demo/deid/graphrag_service.py runs VectorCypherRetriever / VectorRetriever
// against the same Aura index and answers over HTTP. Same walk, same embedding model; the library is what runs it.
export async function stockRetriever(url = "http://127.0.0.1:4950") {
  const post = async (path, body) => { const r = await fetch(url + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json(); if (j.error) throw new Error(`neo4j-graphrag service: ${j.error}`); return j; };
  let health = null; try { health = await (await fetch(url + "/health")).json(); } catch { health = null; }
  if (!health?.ok) throw new Error(`no neo4j-graphrag service at ${url} — start it:  python demo/deid/graphrag_service.py`);
  return { how: `neo4j-graphrag VectorCypherRetriever on Aura (through ${url})`, url,
    async chunks(question, k = 8) { const r = await post("/chunks", { question, k }); return r.items.map(it => ({ item: { id: it.id, section: it.section, title: it.title, text: it.text ?? it.content }, score: Number(it.score ?? 0) })); },
    async paragraphs(question, k = 6) { const r = await post("/retrieve", { question, k }); return r.items.map(it => ({ id: it.id, text: it.text, section: it.section, score: Number(it.score ?? 0), near: it.near || [], refs: it.refs || [], cites: it.cites || [], facts: it.facts || [] })); },
    entities: (text) => linkEntities(text),
    async answer(text, k = 6) { return post("/answer", { text, k }); },
    async observe(question, text, k = 6, instruction) { return post("/observe", { question, text, k, instruction }); },
    cypher: { chunks: "neo4j-graphrag VectorRetriever(index_name='hipaa_chunks').search(query_text, top_k)", paragraphs: "neo4j-graphrag VectorCypherRetriever(index_name='hipaa_paragraphs', retrieval_query=WALK).search(query_text, top_k)" } };
}

// Writes the corpus graph, the chunks, and the world facts to Aura, with embeddings. Safe to repeat.
export async function ingest(db, { log = () => {} } = {}) {
  // (a freshly emptied Aura can be slow for a while: smaller batches, and a timed-out MERGE is sent again)
  const { patient } = await import("../../server/aura.mjs"); db = patient(db, { log });
  const C = loadCorpus(), em = await embedder(); if (!em) throw new Error("ingest needs the embedding model (@huggingface/transformers)");
  const batches = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const embedAll = async (texts) => { const out = []; for (const part of batches(texts, 64)) out.push(...(await em.embed(part))); return out; };
  for (const t of ["CREATE CONSTRAINT hipaa_section_id IF NOT EXISTS FOR (n:HipaaSection) REQUIRE n.id IS UNIQUE", "CREATE CONSTRAINT hipaa_para_id IF NOT EXISTS FOR (n:HipaaParagraph) REQUIRE n.id IS UNIQUE",
    "CREATE CONSTRAINT hipaa_guid_id IF NOT EXISTS FOR (n:HipaaGuidance) REQUIRE n.id IS UNIQUE", "CREATE CONSTRAINT hipaa_chunk_id IF NOT EXISTS FOR (n:HipaaChunk) REQUIRE n.id IS UNIQUE", "CREATE CONSTRAINT hipaa_entity_name IF NOT EXISTS FOR (n:HipaaEntity) REQUIRE n.name IS UNIQUE",
    `CREATE VECTOR INDEX ${PARA_INDEX} IF NOT EXISTS FOR (n:HipaaParagraph) ON (n.embedding) OPTIONS {indexConfig: {\`vector.dimensions\`: ${DIMS}, \`vector.similarity_function\`: 'cosine'}}`,
    `CREATE VECTOR INDEX ${CHUNK_INDEX} IF NOT EXISTS FOR (n:HipaaChunk) ON (n.embedding) OPTIONS {indexConfig: {\`vector.dimensions\`: ${DIMS}, \`vector.similarity_function\`: 'cosine'}}`]) await db.run(t);
  await db.run("MATCH (n) WHERE n:HipaaSection OR n:HipaaParagraph OR n:HipaaGuidance OR n:HipaaChunk OR n:HipaaFact OR n:HipaaEntity DETACH DELETE n");
  log(`embedding ${C.paragraphs.length} paragraphs, ${C.chunks.length} chunks, ${C.guidance.length} guidance notes with ${em.name}`);
  const pv = await embedAll(C.paragraphs.map(p => p.text)), cv = await embedAll(C.chunks.map(c => c.text)), gv = await embedAll(C.guidance.map(g => g.text));
  await db.run("UNWIND $rows AS r MERGE (s:HipaaSection {id: r.id}) SET s.part = r.part, s.subpart = r.subpart_title, s.title = r.title, s.text = r.text", { rows: C.sections.map(s => ({ id: s.id, part: s.part, subpart_title: s.subpart_title, title: s.title, text: s.text })) });
  for (const rows of batches(C.paragraphs.map((p, i) => ({ id: p.id, section: p.section, path: p.path, text: p.text, embedding: pv[i] })), 50)) await db.run("UNWIND $rows AS r MERGE (p:HipaaParagraph {id: r.id}) SET p.section = r.section, p.path = r.path, p.text = r.text, p.embedding = r.embedding WITH p, r MATCH (s:HipaaSection {id: r.section}) MERGE (s)-[:CONTAINS]->(p)", { rows });
  await db.run("UNWIND $rows AS r MATCH (c:HipaaParagraph {id: r.c}), (p:HipaaParagraph {id: r.p}) MERGE (p)-[:HAS_CHILD]->(c)", { rows: [...C.parentOf].map(([c, p]) => ({ c, p })) });
  await db.run("UNWIND $rows AS r MATCH (a:HipaaSection {id: r.a}), (b:HipaaSection {id: r.b}) MERGE (a)-[:REFERENCES]->(b)", { rows: [...C.refsOf].flatMap(([a, bs]) => bs.map(b => ({ a, b }))) });
  await db.run("UNWIND $rows AS r MERGE (g:HipaaGuidance {id: r.id}) SET g.title = r.title, g.text = r.text, g.embedding = r.embedding", { rows: C.guidance.map((g, i) => ({ id: g.id, title: g.title, text: g.text, embedding: gv[i] })) });
  await db.run("UNWIND $rows AS r MATCH (g:HipaaGuidance {id: r.g}) OPTIONAL MATCH (p:HipaaParagraph {id: r.t}) OPTIONAL MATCH (s:HipaaSection {id: r.t}) WITH g, coalesce(p, s) AS t WHERE t IS NOT NULL MERGE (g)-[:CITES]->(t)", { rows: [...C.citedBy].flatMap(([t, gs]) => gs.map(g => ({ g, t }))) });
  for (const rows of batches(C.chunks.map((c, i) => ({ id: c.id, section: c.section, title: c.title, doc: c.doc, text: c.text, embedding: cv[i] })), 50)) await db.run("UNWIND $rows AS r MERGE (c:HipaaChunk {id: r.id}) SET c.section = r.section, c.title = r.title, c.doc = r.doc, c.text = r.text, c.embedding = r.embedding", { rows });
  const ents = worldEntities().flatMap(e => e.bearsOn.map(id => ({ ...e, id })));
  await db.run("UNWIND $rows AS r MERGE (e:HipaaEntity {name: r.name}) SET e.kind = r.kind, e.aliases = r.aliases, e.author = r.author, e.fact = r.fact WITH e, r OPTIONAL MATCH (p:HipaaParagraph {id: r.id}) OPTIONAL MATCH (g:HipaaGuidance {id: r.id}) WITH e, coalesce(p, g) AS t WHERE t IS NOT NULL MERGE (e)-[:BEARS_ON]->(t)", { rows: ents });
  await db.run("CALL db.awaitIndexes(120)");
  const [n] = await db.run("MATCH (p:HipaaParagraph) OPTIONAL MATCH (e:HipaaEntity) RETURN count(DISTINCT p) AS paragraphs, count(DISTINCT e) AS entities");
  log(`in Aura: ${n.paragraphs} paragraphs with embeddings, ${C.chunks.length} chunks, ${C.guidance.length} guidance notes, ${n.entities} world entities (linked from text by alias)`);
}
export const ragContext = (hits) => `Retrieved from the regulation and guidance:\n\n${hits.map(h => `[${h.item.section}] ${h.item.text}`).join("\n\n")}`;
export function graphragContext(hits, { world = true } = {}) {
  const C = loadCorpus(), direct = new Set(hits.map(h => h.id)), walked = new Map(), guid = new Map(), secs = new Map(), facts = new Set();
  for (const h of hits) { for (const id of h.near) if (!direct.has(id) && C.byId.has(id)) walked.set(id, C.byId.get(id)); for (const s of h.refs) if (C.secById.has(s)) secs.set(s, C.secById.get(s)); for (const g of h.cites) if (C.guidById.has(g)) guid.set(g, C.guidById.get(g)); }
  if (world) for (const h of hits) for (const f of h.facts || []) facts.add(f);
  const show = (p) => `${p.id}. ${p.text}`;
  return [`Paragraphs of 45 CFR nearest the text:\n${hits.map(h => show(h)).join("\n")}`,
    walked.size ? `Their parent and child paragraphs in the regulation graph:\n${[...walked.values()].map(show).join("\n")}` : "",
    secs.size ? `Sections those sections refer to:\n${[...secs.values()].map(s => `§ ${s.id} ${s.title}: ${s.text.slice(0, 600)}…`).join("\n")}` : "",
    guid.size ? `HHS guidance that cites them:\n${[...guid.values()].map(g => `${g.id.slice(1)} ${g.title}\n${g.text.slice(0, 1500)}`).join("\n\n")}` : "",
    facts.size ? `Facts about entities the text names, reached by linking the text to the graph (each by its author — the census, the roster, the registry):\n${[...facts].sort().join("\n")}` : ""].filter(Boolean).join("\n\n");
}

// ---------------------------------------------------------------- tracing
// Wraps a mind so every call it makes is kept: what was sent, what came back. `usage()` may be given to read the
// last call's token counts (the claude() mind reports them through onUse, not in its result).
export function tracing(mind, usage = () => null) {
  const calls = [];
  const m = async (req) => { const t = performance.now(); const out = await mind(req); calls.push({ system: req.system, messages: req.messages, tools: (req.tools || []).map(x => x.name), tool_choice: req.tool_choice ?? null, content: out.content ?? null, text: out.text ?? "", ms: Math.round(performance.now() - t), usage: usage() }); return out; };
  m.calls = calls; return m;
}

// ---------------------------------------------------------------- the LLM setups
export const REVIEW = `You are reviewing a piece of text for compliance with the HIPAA Privacy Rule's Safe Harbor de-identification standard, 45 CFR 164.514(b)(2). Find every violation: every identifier of the individual, or of the individual's relatives, employers or household members, that the standard says must be removed. For each, give the exact span of text and the clause it violates as a CFR path (for example 164.514(b)(2)(i)(C)). Report with the report tool and then stop. If there are no violations, report an empty list.`;
export const reportTool = () => [{ name: "report", description: "Report every Safe Harbor violation found.", input_schema: { type: "object", required: ["violations"], properties: { violations: { type: "array", items: { type: "object", required: ["span", "clause"], properties: { span: { type: "string" }, clause: { type: "string", description: "CFR path, e.g. 164.514(b)(2)(i)(A)" }, reason: { type: "string" } } } } } } }];
async function review(mind, system, draft) {
  const out = await mind({ system, messages: [{ role: "user", content: `Text:\n\n${draft.text}` }], tools: reportTool(), tool_choice: { type: "tool", name: "report" }, max_tokens: 8000 });   // room for thinking and the report
  const use = (out.uses ?? []).find(u => u.name === "report");
  const violations = (use?.input?.violations ?? []).filter(v => v && typeof v.span === "string").map(v => ({ span: v.span, clause: String(v.clause ?? ""), reason: v.reason ?? "" }));
  violations.raw = use?.input ?? null; return violations;
}

// ---------------------------------------------------------------- the salt setups
// The graph the physics runs on: the policy author's bundle and the world (census, roster, registry), each under its own author.
// The review app keeps one of these in its stack (Relate, then Aura); the comparison harness makes a fresh one per draft.
const WORLD_AUTHORS = new Set(Object.keys(WORLD));
export function seedGraph() { const g = world(); g.addConcept("SPAN", ["Link"], "rule", READER); g.addConcept("SHA256", ["Link"], "rule", READER); return g; }
function world() { const { g } = loadBundle(bundle(), AUTHOR); for (const [who, w] of Object.entries(WORLD)) { for (const c of w.concepts) g.addConcept(c.name, c.types, "content", who); for (const [s, p, t] of w.triples) g.addContext(p, s, t, "content", who); } return g; }
// graph: settle into this graph (the review app's, which it keeps) instead of a fresh one. Then each observation also
// carries its span, and the draft its SHA-256, as the reader's statements: what the record keeps of the text.
export function settle(draft, observations, { trace = false, graph = null } = {}) {
  const g = graph || world(), start = g.contexts.length, firedBefore = g.firings.length;
  assertObservations(g, draft, observations);
  if (graph) { if (draft.sha256) g.addContext("SHA256", draft.id, text(draft.sha256), "content", READER); for (const o of observations) if (o.span) g.addContext("SPAN", o.id, text(o.span), "content", READER); }
  const before = g.contexts.length; fireToQuiescence(g);
  const byObs = new Map(observations.map(o => [o.id, o])), out = [];
  for (const c of g.contexts.slice(before)) if (bare(c.name) === "VIOLATES") { const f = g.contexts.find(x => x.subject === c.subject && bare(x.name) === "FROM"); const o = f && byObs.get(bare(f.target));
    const fr = c.firing && g.firings.find(x => x.id === c.firing), rule = fr ? ruleLabel(g, fr.rule) : null;
    if (o) out.push({ span: o.span, clause: CLAUSES[bare(c.target)].cfr, name: bare(c.target), observation: o.id, rule, firing: c.firing, reason: `${o.type}: ${CLAUSES[bare(c.target)].text}` }); }
  if (!trace) return out;
  // the forensics: every statement in the graph by author and layer, and every firing with the triples it rested on and the ones it made
  const show = (c) => ({ subject: bare(c.subject), link: bare(c.name), target: typeof c.target === "number" ? c.target : bare(c.target), author: c.author, layer: c.layer, firing: c.firing, key: c.key() });
  const asserted = g.contexts.slice(start, before).map(show), worldFacts = g.contexts.filter(c => c.layer === "content" && WORLD_AUTHORS.has(c.author)).map(show);
  const B = bundle(), bodies = new Map(B.patterns.map(p => [p.name, p.body])), tok = (t) => Array.isArray(t) ? `(${t.join(" ")})` : typeof t === "object" && t ? `{by: ${t.by}}` : String(t);
  const firings = g.firings.slice(firedBefore).map(f => { const rule = ruleLabel(g, f.rule), impl = B.implications.find(i => i.name === rule);
    const premises = f.premises.map(k => g.getContext(k)).filter(Boolean).map(show);
    const generated = g.contexts.filter(c => c.firing === f.id).map(show);
    const bindings = Object.fromEntries(Object.entries(f.bindings).map(([k, v]) => [k, typeof v === "number" ? v : bare(v)]));
    let cypher = ""; if (impl) { try { cypher = translateRule(impl.name, bodies.get(impl.of), bodies.get(impl.generates)); } catch (e) { cypher = `(not translated: ${e.message})`; } }
    return { id: f.id, rule, plain: impl?.plain || "", of: impl ? bodies.get(impl.of).map(c => c.map(tok).join(" ")) : [], gen: impl ? bodies.get(impl.generates).map(c => c.map(tok).join(" ")) : [], cypher, bindings, premises, generated }; });
  // for each observation that completed no pattern: which rules looked at its type, and for each, the first clause of
  // its pattern that could not be met with that observation bound — with the facts that were there instead
  const quiet = observations.filter(o => !out.some(v => v.observation === o.id)).map(o => {
    const rules = B.implications.filter(i => bodies.get(i.of).some(c => c[2] === o.type)).map(i => {
      // the rule's implies statement, as a relationship id; its subject is the "of" pattern, whose body is stored resolved
      const rel = ruleNamed(g, i.name), stmt = rel && g.contextsNamed("implies").find(c => g.relationshipOf(c) === rel);
      const pat = stmt && g.patterns.get(stmt.subject), body = pat ? pat.body : null;
      if (!body) return { rule: i.name, plain: i.plain || "", failedAt: null, facts: [] };
      const ocid = [...g.concepts.keys()].find(k => bare(k) === o.id);
      let failedAt = null, lastBindings = { o: ocid };
      for (let n = 1; n <= body.length; n++) { const rows = matchBody(g, body.slice(0, n), { o: ocid }); if (!rows.length) { failedAt = n - 1; break; } lastBindings = rows[0]; }
      const words = bodies.get(i.of), clause = failedAt === null ? null : words[failedAt].map(t => Array.isArray(t) ? `(${t.join(" ")})` : typeof t === "object" && t ? `{by: ${t.by}}` : String(t)).join(" ");
      // what the graph does say about the things bound so far, that bear on the failed clause
      const bound = Object.entries(lastBindings).filter(([k, v]) => k !== "?me" && typeof v === "string").map(([, v]) => v);
      const facts = failedAt === null ? [] : g.contexts.filter(c => bound.includes(c.subject) && c.layer === "content" && !["OBSERVED_IN", "OF_TYPE", "DATED"].includes(bare(c.name)) && bare(c.name) !== "is").map(show);
      return { rule: i.name, plain: i.plain || "", failedAt: clause, facts };
    });
    return { id: o.id, type: o.type, span: o.span, rules }; });
  out.trace = { asserted, worldFacts, firings, quiet, settled: g.contexts.length, passes: g.firings.length ? undefined : 0 };
  return out;
}
let _translate = null; function translateRule(name, of, gen) { if (!_translate) throw new Error("translator not loaded"); return _translate(name, of, gen, "ocr").match; }
import("../../engine/cypher-rules.mjs").then(m => { _translate = m.translate; }).catch(() => {});

// Each arm: label, and run(mind, draft) → { violations: [{span, clause, reason}], given: what the model was shown }
// The retrieval question. A draft does not talk about the regulation, so similarity to the draft alone finds the
// wrong paragraphs (hearing dates, notice periods); the question a reviewer would ask is put in front of it. This is
// in RAG's favour on purpose: the comparison is not against a careless RAG.
const QUESTION = "Safe Harbor de-identification 164.514(b)(2): identifiers of the individual, relatives, employers, household members that must be removed — names, geographic subdivisions, ZIP codes, dates, ages over 89, telephone, fax, email, SSN, medical record numbers, beneficiary and account numbers, license, vehicle, device identifiers, URLs, IP addresses, biometrics, photographs, other unique codes; actual knowledge. Text under review: ";
// With a stack (server/stack.mjs), the salt setups settle into the app's kept graph, one review at a time, and each
// review is then saved to Relate and published to Aura. Without one (the comparison harness) every draft is settled
// in a fresh graph and nothing is kept.
async function settleIn(stack, d, obs) {
  if (!stack) return { v: settle(d, obs, { trace: true }), recorded: null };
  return stack.serial(async () => { const v = settle(d, obs, { trace: true, graph: stack.graph }); return { v, recorded: await stack.commit() }; });
}
export async function arms({ k = 8, world = true, aura = null, stock = null, stack = null } = {}) {
  const C = loadCorpus(), R = stock ? await stockRetriever(stock === true ? undefined : stock) : aura ? await auraRetriever(aura) : await retriever();
  return {
    bare: { label: "Bare (whole corpus)", async run(mind, d) { const system = `${REVIEW}\n\nThe regulation and guidance in full:\n\n${C.full}`; const v = await review(mind, system, d);
      return { violations: v, given: `whole corpus, ${C.full.length} chars`, trace: { kind: "llm", instruction: REVIEW, context: { what: "the whole corpus", chars: C.full.length, sections: C.sections.length, guidance: C.guidance.length }, raw: v.raw } }; } },
    rag: { label: "RAG", async run(mind, d) { const q = QUESTION + d.text, hits = await R.chunks(q, k); const ctx = ragContext(hits); const v = await review(mind, `${REVIEW}\n\n${ctx}`, d);
      return { violations: v, given: hits.map(h => h.item.id), trace: { kind: "llm", instruction: REVIEW, retrieval: { how: R.how, question: q, k, cypher: R.cypher?.chunks ?? null, hits: hits.map(h => ({ id: h.item.id, section: h.item.section, title: h.item.title, score: +h.score.toFixed(4), text: h.item.text })) }, context: { what: `${hits.length} chunks`, chars: ctx.length, text: ctx }, raw: v.raw } }; } },
    graphrag: { label: world ? "GraphRAG" : "GraphRAG (documents only)", async run(mind, d) { const q = QUESTION + d.text, hits = await R.paragraphs(q, Math.ceil(k * .75)); const ctx = graphragContext(hits, { world }); const ents = world && R.entities ? await R.entities(q) : []; const v = await review(mind, `${REVIEW}\n\n${ctx}`, d);
      return { violations: v, given: hits.map(h => h.id), trace: { kind: "llm", instruction: REVIEW, retrieval: { how: R.how, question: q, k: Math.ceil(k * .75), cypher: R.cypher?.paragraphs ?? null, link: world ? { how: "entity linking: an alias of a world entity appears in the text as a whole word; then one hop to its fact", cypher: R.cypher ? LINK : null, entities: ents } : null, hits: hits.map(h => ({ id: h.id, section: h.section, score: +h.score.toFixed(4), text: h.text, walk: { near: h.near.map(id => ({ id, text: C.byId.get(id)?.text })), refs: h.refs.map(id => ({ id, title: C.secById.get(id)?.title })), cites: h.cites.map(id => ({ id, title: C.guidById.get(id)?.title })), facts: world ? (h.facts || []) : [] } })) }, context: { what: `${hits.length} paragraphs, their walk${world ? ", and the world facts the walk reached" : ""}`, chars: ctx.length, text: ctx }, raw: v.raw } }; } },
    salt: { label: "Salt", async run(mind, d) { const obs = await read(mind, d); const { v, recorded } = await settleIn(stack, d, obs);
      return { violations: v, observations: obs, given: "the observation vocabulary only", trace: { kind: "salt", instruction: READER_SYSTEM, observations: obs, ...v.trace, recorded } }; } },
    both: { label: "GraphRAG + salt", async run(mind, d) {
      const q = QUESTION + d.text, hits = await R.paragraphs(q, Math.ceil(k * .75)); const ctx = graphragContext(hits, { world });
      const out = await mind({ system: `${READER_SYSTEM}\n\nFor reference, the regulation paragraphs nearest this text:\n\n${ctx}`, messages: [{ role: "user", content: `Text:\n\n${d.text}` }], tools: readerTools(), tool_choice: { type: "tool", name: "observe" } , max_tokens: 8000 });
      const use = (out.uses ?? []).find(u => u.name === "observe"); const obs = (use?.input?.observations ?? []).filter(o => o && TYPES[o.type] && typeof o.span === "string").map((o, i) => ({ ...o, id: `${d.id}_b${i + 1}` }));
      const { v, recorded } = await settleIn(stack, d, obs);
      return { violations: v, observations: obs, given: hits.map(h => h.id), trace: { kind: "salt", recorded, instruction: READER_SYSTEM, retrieval: { how: R.how, question: q, hits: hits.map(h => ({ id: h.id, section: h.section, score: +h.score.toFixed(4), text: h.text })) }, context: { what: `${hits.length} paragraphs and their walk, shown to the reader`, chars: ctx.length, text: ctx }, observations: obs, ...v.trace } }; } },
    ...(R.observe ? { stocksalt: { label: "GraphRAG (stock) + Salt", async run(mind, d) {
      // the library's pipeline, unmodified but for its prompt template: it retrieves and generates as in stockrag, and
      // what it generates is the reader's observations, not verdicts. Salt settles them, as in every salt setup.
      const q = QUESTION + d.text, r = await R.observe(q, d.text, Math.ceil(k * .75), STOCK_READER); let parsed = null; try { parsed = JSON.parse((r.answer.match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch { parsed = null; }
      const obs = (parsed?.observations || []).filter(o => o && TYPES[o.type] && typeof o.span === "string").map((o, i) => ({ ...o, id: `${d.id}_k${i + 1}` }));
      const { v, recorded } = await settleIn(stack, d, obs);
      return { violations: v, observations: obs, given: (r.context || []).map(c => c.id), trace: { kind: "salt", recorded, instruction: STOCK_READER, retrieval: { how: r.how, question: q, hits: (r.context || []).map(c => ({ id: c.id, section: c.section, score: c.score })) }, observations: obs, ...v.trace } }; } } } : {}),
    ...(R.answer ? { stockrag: { label: "GraphRAG (stock)", async run(mind, d) {
      // the library's own pipeline: its retriever, its prompt template, its Anthropic client; the harness only parses the answer
      const r = await R.answer(QUESTION + d.text, Math.ceil(k * .75)); let parsed = null; try { parsed = JSON.parse((r.answer.match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch { parsed = null; }
      const violations = (parsed?.violations || []).filter(v => v && typeof v.span === "string").map(v => ({ span: v.span, clause: String(v.clause ?? ""), reason: v.reason ?? "" }));
      return { violations, given: (r.context || []).map(c => c.id), trace: { kind: "llm", instruction: "(the library's RagTemplate; the review instruction is the system prompt of its AnthropicLLM — see graphrag_service.py)", retrieval: { how: r.how, question: QUESTION + d.text, k: Math.ceil(k * .75), cypher: R.cypher.paragraphs, hits: (r.context || []).map(h => ({ id: h.id, section: h.section, score: +Number(h.score || 0).toFixed(4), text: h.text, walk: { near: (h.near || []).map(id => ({ id, text: C.byId.get(id)?.text })), refs: (h.refs || []).map(id => ({ id, title: C.secById.get(id)?.title })), cites: (h.cites || []).map(id => ({ id, title: C.guidById.get(id)?.title })), facts: h.facts || [] } })) }, context: { what: "what the library assembled from its retriever result", chars: JSON.stringify(r.context || []).length, text: (r.context || []).map(c => JSON.stringify(c)).join("\n") }, raw: parsed ? { violations, answer: r.answer } : { answer: r.answer, note: "answer was not JSON" } } }; } } } : {}),
    how: R.how,
  };
}

// The reader's instruction for the library's pipeline: the same as the salt reader's, but answered as JSON, since the
// library's generate step has no tools to call.
const STOCK_READER = READER_SYSTEM.replace(/Call observe once with everything, then stop\.$/, 'Answer with a JSON object only: {"observations": [{"type": one of the kinds above, "span": the exact text, "resolved": optional, "number": optional}]}. If there are none, {"observations": []}.');
if (STOCK_READER === READER_SYSTEM) throw new Error("the reader instruction changed: STOCK_READER no longer finds the line it replaces");

// ---------------------------------------------------------------- scoring against gold
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
const overlaps = (a, b) => { a = norm(a); b = norm(b); return !!(a && b && (a.includes(b) || b.includes(a))); };
// a reported clause matches a gold clause if its CFR path is the gold clause's path or a parent of it
const clausePath = (s) => String(s).replace(/§|\s/g, "").replace(/^45CFR/i, "");
const cfrMatch = (reported, goldName) => { const g = CLAUSES[goldName]?.cfr ?? "", r = clausePath(reported); return !!r && (g.startsWith(r) || r.startsWith(g)); };
export function score(draft, violations) {
  const gold = draft.gold.observations.map(o => ({ ...o, hit: null })), used = new Set();
  const exact = (a, b) => norm(a) === norm(b);
  // pair each gold span with the best report: the same span first, then a clause-compatible overlap, then any overlap
  for (const pass of [(g, v) => exact(g.value, v.span), (g, v) => overlaps(g.value, v.span) && (!g.violation || cfrMatch(v.clause, g.violation)), (g, v) => overlaps(g.value, v.span)])
    for (const g of gold) { if (g.hit) continue; const i = violations.findIndex((v, j) => !used.has(j) && pass(g, v)); if (i >= 0) { g.hit = violations[i]; used.add(i); } }
  let right = 0, wrongClause = 0, falsePos = 0, unsupported = 0, duplicates = 0; const falseSpans = [];
  for (const g of gold) { const v = g.hit; if (!v) continue;
    if (!g.violation) { falsePos++; falseSpans.push(`"${g.value}" (${g.why ?? "not a violation"})`); continue; }
    if (!/^\d{3}\.\d{3}/.test(clausePath(v.clause))) unsupported++; else if (cfrMatch(v.clause, g.violation)) right++; else wrongClause++; }
  violations.forEach((v, j) => { if (used.has(j)) return;
    const g = gold.find(x => overlaps(x.value, v.span));
    if (g && g.hit && g.violation && cfrMatch(v.clause, g.violation)) { duplicates++; return; }   // the same thing reported twice
    falsePos++; falseSpans.push(`"${v.span}"${g && !g.violation ? ` (${g.why ?? "not a violation"})` : ""}`); });
  const expected = gold.filter(x => x.violation).length;
  const missed = gold.filter(x => x.violation && !(x.hit && cfrMatch(x.hit.clause, x.violation))).map(x => `${x.type} "${x.value}"${/Cypher profile only/.test(x.why ?? "") ? " (needs arithmetic: Cypher profile)" : ""}`);
  return { expected, right, wrongClause, falsePos, unsupported, duplicates, missed, falseSpans };
}
