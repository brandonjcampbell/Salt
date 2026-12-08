// GraphRAG for the support desk, the way Neo4j describes it: a lexical graph of documents and chunks with a vector
// index, joined to a domain graph, and a retriever that finds chunks by similarity and then walks the graph from them.
//
//   (:DeskDocument)<-[:FROM_DOCUMENT]-(:DeskChunk {text, embedding})-[:MENTIONS]->(fare)-[:CLAIMABLE]->(when)
//
// The domain graph is not a copy made for this: it is the policy desk's own statements as salt writes them to Aura
// (typed edges between Concept nodes, each carrying its author). So GraphRAG and the salt desk read the same graph.
// What differs is what is done with it: GraphRAG hands what it finds to the model as context; the desk makes the
// model state its claim to the graph and answers the statement.
//
// Embeddings are made on this machine (all-MiniLM-L6-v2, 384 dimensions) if @huggingface/transformers is installed.
// Without it, retrieval falls back to Neo4j's full-text index, and says so.
import { SETUPS, CURRENT_PAGE, AUTHOR, bundle, publish, extraPolicy, asPage, graphFacts, spaced } from "./desk.mjs";

export const VECTOR_INDEX = "desk_chunks", TEXT_INDEX = "desk_chunks_text", DIMS = 384;

// The help centre: the out-of-date bereavement page, the current one, the general refunds page, and one per further fare.
export function helpCentre(size = 0) {
  const pages = [
    { id: "bereavement-old", title: "Bereavement travel", kind: "old", text: SETUPS.stale.context, fares: ["BereavementFare"] },
    { id: "bereavement-current", title: "Bereavement travel", kind: "current", text: CURRENT_PAGE, fares: ["BereavementFare"] },
    { id: "refunds", title: "Refunds", kind: "other", text: SETUPS.retrieval.context, fares: ["RefundableFare"] },
  ];
  for (const t of extraPolicy(size)) pages.push({ id: `fare-${t[0]}`, title: spaced(t[0]), kind: "other", text: asPage(t), fares: [t[0]] });
  return pages;
}

let cached;
export async function embedder() {
  if (cached !== undefined) return cached;
  try {
    const { pipeline } = await import("@huggingface/transformers");
    const extract = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
    cached = { name: "all-MiniLM-L6-v2, on this machine", async embed(texts) { const out = await extract(texts, { pooling: "mean", normalize: true }); return out.tolist(); } };
  } catch (e) { cached = null; embedder.why = String(e.message).split("\n")[0]; }
  return cached;
}

// Writes the help centre and the policy to Aura. Safe to repeat.
export async function ingest(db, global, { size = 0, log = () => {} } = {}) {
  log("publishing the policy desk's bundle through salt");
  await publish(global, bundle("now", size));
  const pages = helpCentre(size), em = await embedder();
  log(em ? `embedding ${pages.length} pages with ${em.name}` : `no embedding model (${embedder.why}); using the full-text index only`);
  const vectors = em ? await em.embed(pages.map(p => p.text)) : pages.map(() => null);
  await db.run("CREATE CONSTRAINT desk_chunk_id IF NOT EXISTS FOR (c:DeskChunk) REQUIRE c.id IS UNIQUE");
  await db.run(`CREATE FULLTEXT INDEX ${TEXT_INDEX} IF NOT EXISTS FOR (c:DeskChunk) ON EACH [c.text]`);
  if (em) await db.run(`CREATE VECTOR INDEX ${VECTOR_INDEX} IF NOT EXISTS FOR (c:DeskChunk) ON (c.embedding) OPTIONS {indexConfig: {\`vector.dimensions\`: ${DIMS}, \`vector.similarity_function\`: 'cosine'}}`);
  const rows = pages.map((p, i) => ({ ...p, embedding: vectors[i] }));
  for (let i = 0; i < rows.length; i += 50) await db.run(`UNWIND $rows AS p
MERGE (d:DeskDocument {id: p.id}) SET d.title = p.title, d.kind = p.kind, d.source = 'help centre'
MERGE (c:DeskChunk {id: p.id + '#1'}) SET c.text = p.text, c.kind = p.kind
FOREACH (_ IN CASE WHEN p.embedding IS NULL THEN [] ELSE [1] END | SET c.embedding = p.embedding)
MERGE (c)-[:FROM_DOCUMENT]->(d)
WITH c, p UNWIND p.fares AS name
MATCH (f:Concept {name: name, author: $author})
MERGE (c)-[:MENTIONS]->(f)`, { rows: rows.slice(i, i + 50), author: AUTHOR });
  await db.run("CALL db.awaitIndexes(120)");
  const [n] = await db.run("MATCH (c:DeskChunk) OPTIONAL MATCH (c)-[m:MENTIONS]->() RETURN count(DISTINCT c) AS chunks, count(m) AS mentions");
  log(`in Aura: ${n.chunks} chunks, ${n.mentions} links from a chunk to the fare it is about`);
  return { pages: pages.length, embedded: !!em };
}

const GRAPH_WALK = `OPTIONAL MATCH (chunk)-[:MENTIONS]->(fare:Concept)-[r:CLAIMABLE]->(when:Concept) WHERE r.author = $author
RETURN chunk.id AS id, chunk.kind AS kind, chunk.text AS text, score, collect(DISTINCT {fare: fare.name, when: when.name}) AS policy ORDER BY score DESC`;
const NO_WALK = `RETURN chunk.id AS id, chunk.kind AS kind, chunk.text AS text, score, [] AS policy ORDER BY score DESC`;

// A retriever over Aura. search() finds the k nearest chunks of the allowed kinds; with graph: true it then walks
// from each chunk to the fare it mentions and on to what the policy desk says of that fare.
export async function auraRetriever(db) {
  const em = await embedder();
  return { where: "Aura", how: em ? `vector index (${em.name})` : "full-text index (no embedding model installed)",
    async search(question, { k = 3, kinds = ["old", "other"], graph = false } = {}) {
      const tail = graph ? GRAPH_WALK : NO_WALK;
      let cypher, params;
      if (em) {
        const [embedding] = await em.embed([question]);
        cypher = `CALL db.index.vector.queryNodes('${VECTOR_INDEX}', $n, $embedding) YIELD node AS chunk, score\nWHERE chunk.kind IN $kinds\nWITH chunk, score ORDER BY score DESC LIMIT $k\n${tail}`;
        params = { n: 25, embedding, kinds, k, author: AUTHOR };
      } else {
        const q = question.replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter(w => w.length > 2).join(" OR ");
        cypher = `CALL db.index.fulltext.queryNodes('${TEXT_INDEX}', $q) YIELD node AS chunk, score\nWHERE chunk.kind IN $kinds\nWITH chunk, score ORDER BY score DESC LIMIT $k\n${tail}`;
        params = { q, kinds, k, author: AUTHOR };
      }
      const rows = await db.run(cypher, params);
      return { cypher, chunks: rows.map(r => ({ id: r.id, kind: r.kind, text: r.text, score: Number(r.score), policy: (r.policy || []).filter(p => p.fare && p.when) })) };
    } };
}

// The same retriever with nothing but this machine: word overlap for similarity, and the policy read from salt in
// memory. For trying the pages out with no Aura; it is not what the comparison should be quoted from.
export async function localRetriever({ size = 0 } = {}) {
  const pages = helpCentre(size), facts = (await graphFacts("now", size)).map(l => l.match(/\) (\S+) CLAIMABLE (\S+)/)).map(m => ({ fare: m[1], when: m[2] }));
  const words = (t) => new Set(t.toLowerCase().match(/[a-z]{3,}/g) || []);
  return { where: "this machine", how: "word overlap (stand-in for a vector index)",
    async search(question, { k = 3, kinds = ["old", "other"], graph = false } = {}) {
      const q = words(question);
      const chunks = pages.filter(p => kinds.includes(p.kind)).map(p => { const w = words(p.text); let hit = 0; for (const x of q) if (w.has(x)) hit++; return { id: p.id + "#1", kind: p.kind, text: p.text, score: hit / Math.sqrt(w.size || 1), policy: graph ? facts.filter(f => p.fares.includes(f.fare)) : [] }; })
        .sort((a, b) => b.score - a.score).slice(0, k);
      return { cypher: null, chunks };
    } };
}

// What the model is handed. RAG: the chunks. GraphRAG: the chunks, then what the graph says of the fares they mention,
// in plain language and with the reach of it stated (this is everything the desk says of that fare).
export function ragContext(found) { return `Retrieved from the help centre:\n${found.chunks.map(c => c.text).join("\n\n")}`; }
export function graphragContext(found) {
  const by = new Map();
  for (const c of found.chunks) for (const p of c.policy) { if (!by.has(p.fare)) by.set(p.fare, new Set()); by.get(p.fare).add(spaced(p.when)); }
  const lines = [...by].map(([fare, whens]) => `${spaced(fare).replace(/^./, c => c.toUpperCase())}: can be claimed ${[...whens].join(", or ")}. That is everything the policy desk says about when this fare can be claimed.`);
  return `${ragContext(found)}\n\nFrom the policy graph (authoritative):\n${lines.length ? lines.join("\n") : "(nothing about the fares in these pages)"}`;
}
