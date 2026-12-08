// A client's working chunk, kept in Relate.
//
// The chunk is a real graph database on disk: a directory, or one .rl file.
// It holds the same shape as the global graph in Aura,
//
//   (:Concept {id, name, author})-[:TRIPLE {key, pred, author, seq, ...}]->(:Concept)
//
// so the Cypher that reads Aura reads the chunk too, and `relate query
// --database chunk.rl` opens it.
//
// The engine still works on its in-memory Graph: that is where the matcher's
// indexes are. This module loads that Graph from Relate when a client starts
// and writes back what has changed whenever save() is called. A client that
// comes back therefore has its chunk as of the T it had reached, pulls only
// what is above that, and its rules carry on from where they stopped instead
// of looking at everything again.
//
// Node only. Pass the Relate module in:
//
//   import { createRequire } from "node:module";
//   const relate = createRequire(import.meta.url)("@relate/relate");
//   const chunk = openChunk({ path: "./ann.rl", author: "ann", relate });
//   ... work on chunk.graph ...
//   chunk.save();

import { Graph, buildStandardLibrary, parseCid, canonBody } from "./neosalt.mjs";

// Every statement this module runs. Each starts with a name in a comment.
export const Q = {
  schema: `// neosalt:schema
CREATE CONSTRAINT concept_id IF NOT EXISTS FOR (c:Concept) REQUIRE c.id IS UNIQUE`,

  loadMeta: `// neosalt:loadMeta
MATCH (m:Meta {id: 'chunk'}) RETURN m.data AS data`,
  loadConcepts: `// neosalt:loadConcepts
MATCH (c:Concept) WHERE c.n IS NOT NULL
RETURN c.id AS id, c.layer AS layer, c.body AS body, c.label AS label, c.n AS n
ORDER BY c.n`,
  loadTriples: `// neosalt:loadTriples
MATCH (s:Concept)-[r:TRIPLE]->(o:Concept)
RETURN r.key AS key, r.pred AS pred, s.id AS subject, o.id AS target, r.author AS author,
       r.layer AS layer, r.seq AS seq, r.at AS at, r.firing AS firing, r.stamp AS stamp, r.n AS n
ORDER BY r.n`,
  loadFirings: `// neosalt:loadFirings
MATCH (f:Firing) RETURN f.data AS data ORDER BY f.n`,

  saveConcepts: `// neosalt:saveConcepts
UNWIND $rows AS c
MERGE (x:Concept {id: c.id})
SET x.name = c.name, x.author = c.author, x.layer = c.layer, x.n = c.n,
    x.body = c.body, x.label = c.label`,
  saveTriples: `// neosalt:saveTriples
UNWIND $rows AS t
MERGE (s:Concept {id: t.subject})
MERGE (o:Concept {id: t.target})
MERGE (s)-[r:TRIPLE {key: t.key}]->(o)
SET r.pred = t.pred, r.author = t.author, r.layer = t.layer, r.n = t.n,
    r.seq = t.seq, r.at = t.at, r.firing = t.firing, r.stamp = t.stamp`,
  saveFirings: `// neosalt:saveFirings
UNWIND $rows AS f
MERGE (x:Firing {id: f.id})
SET x.data = f.data, x.n = f.n`,
  saveMeta: `// neosalt:saveMeta
MERGE (m:Meta {id: 'chunk'}) SET m.data = $data`,
};

const BATCH = 500;

// A number in a target slot is kept as a value node named by its digits under the value author ("13153#="),
// the same spelling the global graph uses, and comes back as the number.
const VALUE = "#=";
const storeSlot = (t) => typeof t === "number" ? `${t}${VALUE}` : t;
const loadSlot = (t) => typeof t === "string" && t.endsWith(VALUE) && t !== VALUE ? Number(t.slice(0, -VALUE.length)) : t;

// seed: what a new chunk starts from, a Graph of this author's (an app's bundle and the world it reads);
// without it, the engine vocabulary alone.
export function openChunk({ path, author, relate, seed = null }) {
  if (!relate || !relate.Database) throw new Error("pass the Relate module: openChunk({ relate: require('@relate/relate'), ... })");
  const db = relate.Database.open(path);
  const conn = db.connect();
  const rows = (q, params) => conn.query(q, params).rows;
  try { conn.query(Q.schema); } catch (e) { /* MERGE on id still works without it, just slower */ }

  const metaRow = rows(Q.loadMeta)[0];
  let graph;
  // Anything else the owner wants kept with the chunk, such as which life of
  // the global graph it was cloned from. Saved with everything else.
  const extra = metaRow ? (JSON.parse(metaRow.data).extra || {}) : {};
  // What has been written so far, as positions in the graph's own lists.
  const saved = { concepts: 0, patterns: 0, firings: 0, logPos: 0, order: new Map() };
  let nextTripleN = 0;

  if (!metaRow) {
    graph = seed ? seed() : buildStandardLibrary(author);
    if (graph.author !== author) throw new Error(`the seed graph is ${graph.author}'s, not ${author}'s`);
  } else {
    const meta = JSON.parse(metaRow.data);
    if (meta.author !== author) {
      throw new Error(`this chunk belongs to ${meta.author}, not ${author}. A chunk is one client's working copy.`);
    }
    graph = new Graph(author);
    for (const a of meta.runs || []) graph.runs.add(a);
    for (const c of rows(Q.loadConcepts)) {
      if (c.body != null) graph.loadPattern(c.id, JSON.parse(c.body), c.label || "");
      else graph.restoreConcept(c);
    }
    for (const t of rows(Q.loadTriples)) {
      const c = graph.restoreContext({ ...t, target: loadSlot(t.target) });
      if (c) saved.order.set(c, t.n);
      if (t.n >= nextTripleN) nextTripleN = t.n + 1;
    }
    graph.restoreLog();
    for (const f of rows(Q.loadFirings)) graph.firings.push(JSON.parse(f.data));
    // Where each rule had got to. The log is back in the same order, so a
    // rule's mark is the first entry stamped after the tick it was set at.
    for (const [impl, tick] of Object.entries(meta.fired || {})) {
      let logPos = graph._log.findIndex(c => c.stamp > tick);
      if (logPos < 0) logPos = graph._log.length;
      graph._fired.set(impl, { logPos, tick });
    }
    saved.concepts = graph.concepts.size;
    saved.patterns = graph.patterns.size;
    saved.firings = graph.firings.length;
    saved.logPos = graph._log.length;
  }

  function inBatches(q, list) {
    for (let i = 0; i < list.length; i += BATCH) conn.query(q, { rows: list.slice(i, i + BATCH) });
  }

  // Writes what has changed since the last save. Returns how much that was.
  function save() {
    const g = graph;
    const concepts = [...g.concepts.values()].slice(saved.concepts).map((c, i) => ({
      id: c.id, name: c.name, author: c.author, layer: c.layer, n: saved.concepts + i, body: null, label: null,
    }));
    const patterns = [...g.patterns.values()].slice(saved.patterns).map((p, i) => ({
      id: p.id, name: p.name, author: p.author, layer: "rule", n: 1e9 + saved.patterns + i,
      body: canonBody(p.body), label: p.label || "",
    }));
    // The change log past the saved mark is exactly the triples that are new
    // or have just been numbered.
    const changed = [...new Set(g._log.slice(saved.logPos))];
    const triples = changed.map(c => {
      for (const slot of [c.name, c.subject]) {
        if (typeof slot !== "string") throw new Error("a predicate and a subject must be concepts");
      }
      if (typeof c.target !== "string" && !Number.isFinite(c.target)) throw new Error("a numeric target must be finite");
      if (!saved.order.has(c)) saved.order.set(c, nextTripleN++);
      return { key: c.key(), pred: c.name, subject: c.subject, target: storeSlot(c.target), author: c.author,
               layer: c.layer, n: saved.order.get(c), seq: c.seq, at: c.at, firing: c.firing, stamp: c.stamp };
    });
    const firings = g.firings.slice(saved.firings).map((f, i) => ({
      id: f.id, n: saved.firings + i, data: JSON.stringify(f),
    }));
    const fired = Object.fromEntries([...g._fired].map(([impl, m]) => [impl, m.tick]));
    const meta = JSON.stringify({ author: g.author, runs: [...g.runs], fired, asOf: g.asOf, extra });

    conn.begin();
    try {
      inBatches(Q.saveConcepts, [...concepts, ...patterns]);
      inBatches(Q.saveTriples, triples);
      inBatches(Q.saveFirings, firings);
      conn.query(Q.saveMeta, { data: meta });
      conn.commit();
    } catch (e) {
      try { conn.rollback(); } catch { /* the original error is the one to report */ }
      throw e;
    }
    saved.concepts = g.concepts.size;
    saved.patterns = g.patterns.size;
    saved.firings = g.firings.length;
    saved.logPos = g._log.length;
    return { concepts: concepts.length, patterns: patterns.length, triples: triples.length, firings: firings.length };
  }

  if (!metaRow) save();   // a new chunk starts with the engine vocabulary in it
  return { graph, save, extra, restored: !!metaRow, query: (q, params) => conn.query(q, params), db };
}

// The ids parseCid needs are stored whole, so nothing here depends on how a
// name and an author are joined; this is only for callers that want the parts.
export const partsOf = parseCid;
