// The stack every demo runs on.
//
//   runtime   the Salt runner, in this process (engine/neosalt.mjs): it settles the app's graph
//   local     a Relate chunk on this machine (data/chunks/<app>-<epoch>.rl): the graph is kept as it settles,
//             so the app comes back where it was, and its rules carry on from where they stopped
//   record    Aura, the app's world in the one shared record (server/push.mjs): what the app has said and
//             concluded, under each statement's own author, with every firing and its premises
//
// An app opens its stack once, works on stack.graph, and after each piece of work calls stack.commit(): save
// the chunk, then publish what is new. Each step degrades on its own: without Relate the graph is kept in
// memory only; without Aura (or with memory: true) nothing is published. stack.where says which is which.
//
//   const stack = await openStack({ app: "deid", author: "ocr", seed: () => graphWithBundleAndWorld });
//   ... assert into stack.graph, fireToQuiescence(stack.graph) ...
//   const rec = await stack.commit();   // { saved, published, record, local }

import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE_AUTHOR, engineName, fireToQuiescence, ruleLabel, parseCid } from "../engine/neosalt.mjs";
import { openChunk } from "../engine/relate-store.mjs";
import { pullInto } from "../engine/sync.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Everything in the graph not yet in the record, by author: the policy's author, the world's authors (census,
// roster...), the reader, the client's own conclusions. The engine's vocabulary is in every graph and is not
// published. The client goes last: its conclusions rest on the others' statements, and a firing is joined to
// its premises once they have landed.
export async function publishAll(graph, global, { chunk = 400 } = {}) {
  const pending = graph.contexts.filter(c => c.seq === null && c.author !== ENGINE_AUTHOR);
  if (!pending.length) return { triples: 0, authors: [] };
  const byAuthor = new Map();
  for (const c of pending) { if (!byAuthor.has(c.author)) byAuthor.set(c.author, []); byAuthor.get(c.author).push(c); }
  const order = [...byAuthor.keys()].sort((a, b) => (a === graph.author) - (b === graph.author) || a.localeCompare(b));
  for (const author of order) {
    const mine = byAuthor.get(author);
    const ids = new Set(mine.map(c => c.firing).filter(Boolean));
    const firings = graph.firings.filter(f => ids.has(f.id) && f.author === author)
      .map(f => ({ id: f.id, rule: f.rule, author: f.author, asOf: f.asOf, premises: f.premises, bindings: f.bindings }));
    const patterns = [...new Set(mine.flatMap(c => [c.subject, c.target]))].map(id => graph.patterns.get(id))
      .filter(p => p && p.author === author).map(p => ({ id: p.id, body: p.body, label: p.label }));
    for (let i = 0; i < mine.length; i += chunk) {
      const part = mine.slice(i, i + chunk).map(c => ({ pred: c.name, subject: c.subject, target: c.target, layer: c.layer, firing: c.firing }));
      await global.push(author, part, i === 0 ? firings : [], i === 0 ? patterns : []);
    }
  }
  await pullInto(graph, global);   // the record numbers what landed; the graph learns its seqs
  return { triples: pending.length, authors: order };
}

// global: a record to use instead of Aura (a test passes one)
export async function openStack({ app, author, seed, memory = false, global: given = null, dir = join(ROOT, "data", "chunks"), log = (m) => console.log(m) }) {
  // the record: this app's world in Aura
  let global = null, epoch = null, record = "none (in memory only)";
  if (given) { global = given; epoch = await given.epoch(); record = `given, world "${app}"`; }
  else if (!memory) {
    try {
      const { loadEnv, connect } = await import("./aura.mjs"); loadEnv(join(ROOT, ".env"));
      const { auraGlobal } = await import("./push.mjs");
      global = auraGlobal(connect(), { world: app });
      epoch = await global.epoch();
      record = `Aura (${new URL(process.env.NEO4J_HTTP).host}), world "${app}"`;
    } catch (e) { global = null; record = `none (Aura: ${String(e.message).split("\n")[0]})`; }
  }
  // the local copy: a Relate chunk, one per life of the world (a reset of the world starts a new one)
  let relate = null, chunk = null, local = "memory only", path = null;
  try { relate = createRequire(import.meta.url)("@relate/relate"); }
  catch (e) { relate = null; local = e.code === "MODULE_NOT_FOUND" ? "memory only (Relate is not installed: npm install @relate/relate)" : `memory only (Relate could not be loaded here: ${String(e.message).split("\n")[0]})`; }
  if (relate) {
    try {
      mkdirSync(dir, { recursive: true });
      path = join(dir, `${app}${epoch ? "-" + epoch : ""}.rl`);
      chunk = openChunk({ path, author, relate, seed });
      if (epoch && !chunk.extra.epoch) chunk.extra.epoch = epoch;
      local = `Relate, ${path.replace(ROOT, ".")} (${chunk.restored ? "reopened" : "new"})`;
    } catch (e) { chunk = null; local = `memory only (Relate: ${String(e.message).split("\n")[0]})`; }
  }
  const graph = chunk ? chunk.graph : seed();
  if (graph.author !== author) throw new Error(`the stack's graph is ${graph.author}'s, not ${author}'s`);
  // a new copy learns what the record already holds of this world (its own statements come back numbered)
  if (global && !chunk?.restored) { try { await pullInto(graph, global); } catch (e) { log(`  could not read the record: ${e.message}`); } }

  // one piece of work at a time on the graph: reviews and requests arrive concurrently
  let queue = Promise.resolve();
  const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

  async function commit() {
    let saved = null, published = null, error = null;
    if (chunk) { try { saved = chunk.save(); } catch (e) { error = `Relate: ${e.message}`; } }
    if (global) { try { published = await publishAll(graph, global); } catch (e) { error = (error ? error + "; " : "") + `Aura: ${String(e.message).split("\n")[0]}`; } }
    if (chunk && published?.triples) { try { chunk.save(); } catch { /* the seqs are saved next time */ } }
    return { saved, published, error, local, record, world: app };
  }

  // A conversation's case, on the record. A support bot supposes a customer's case in a scratch graph of its own to
  // see what follows; nothing it supposes is kept. When it answers, the case it relied on is said here in its name:
  // each new thing named for the conversation (claim1 in conversation c becomes c_claim1), each existing thing (a
  // fare, a market) taken as itself. The kept graph settles it for real, so the record holds the case, the rule
  // that granted it or the absence of one, and the firing with its premises.
  const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);
  async function recordCase({ id, statements, as = "bot" }) {
    return serial(async () => {
      const g = graph, from = g.contexts.length, alias = new Map(), said = [], skipped = [];
      const own = (s) => `${id}_${s}`;
      const isIs = (l) => engineName(l.toUpperCase()) === "is";
      const list = (Array.isArray(statements) ? statements : []).map(x => ({ s: String(x?.subject ?? "").trim(), l: String(x?.link ?? "").trim(), t: String(x?.target ?? "").trim() })).filter(x => x.s && x.l && x.t);
      for (const { s, l, t } of list) {
        if (!isIs(l)) continue;
        const type = g.resolve(t);
        if (!type) { skipped.push(`${s} IS ${t} (no such concept)`); continue; }
        if (g.concepts.get(type)?.layer !== "rule") { alias.set(s, t); continue; }   // an existing thing: the case means it
        if (!g.resolve(own(s), as)) g.addConcept(own(s), [type], "content", as);
        said.push(`${own(s)} IS ${t}`);
      }
      const name = (x) => alias.get(x) ?? (g.resolve(own(x), as) ? own(x) : x);
      for (const { s, l, t } of list) {
        if (isIs(l)) continue;
        const L = g.resolve(l.toUpperCase()), S = g.resolve(name(s), as), T = g.resolve(name(t), as);
        if (!L || !S || !T) { skipped.push(`${s} ${l} ${t}`); continue; }
        g.addContext(L, S, T, "content", as); said.push(`${bare(S)} ${bare(L)} ${bare(T)}`);
      }
      fireToQuiescence(g);
      const follows = g.contexts.slice(from).filter(c => c.firing).map(c => { const f = g.firings.find(x => x.id === c.firing); return { words: `${bare(c.subject)} ${bare(c.name)} ${bare(c.target)}`, by: f ? ruleLabel(g, f.rule) : null }; });
      return { case: id, as, said, skipped, follows, ...(await commit()) };
    });
  }

  // What each scope holds, for a viewer: the runner's graph in this process, and the Relate chunk (which only the
  // process holding it can read). The record is read from Aura by whoever asks.
  const show = (x) => typeof x === "number" ? x : String(x).startsWith('"') ? String(x).slice(1) : bare(x);
  function view({ limit = 30 } = {}) {
    const mine = graph.contexts.filter(c => c.author !== ENGINE_AUTHOR);
    const process = { author: graph.author, statements: mine.length, unpublished: mine.filter(c => c.seq === null).length, firings: graph.firings.length,
      latest: mine.slice(-limit).reverse().map(c => ({ subject: show(c.subject), link: bare(c.name), target: show(c.target), author: c.author, seq: c.seq, derived: !!c.firing })) };
    let loc = { where: local, statements: null, latest: [] };
    if (chunk) {
      try {
        const n = chunk.query("MATCH ()-[r:TRIPLE]->() WHERE r.author <> $engine RETURN count(r) AS n, sum(CASE WHEN r.seq IS NULL THEN 1 ELSE 0 END) AS unpublished", { engine: ENGINE_AUTHOR }).rows[0];
        const rows = chunk.query("MATCH (s)-[r:TRIPLE]->(o) WHERE r.author <> $engine RETURN s.id AS s, r.pred AS p, o.id AS o, r.author AS author, r.seq AS seq, r.firing AS firing ORDER BY r.n DESC LIMIT $limit", { engine: ENGINE_AUTHOR, limit }).rows;
        loc = { where: local, path, statements: Number(n.n), unpublished: Number(n.unpublished), latest: rows.map(r => ({ subject: show(r.s), link: bare(r.p), target: show(r.o), author: r.author, seq: r.seq ?? null, derived: !!r.firing })) };
      } catch (e) { loc = { where: local, error: e.message, latest: [] }; }
    }
    return { app, world: app, process, local: loc, record: { where: record } };
  }
  // Read-only Cypher against the chunk, for the viewer's query box.
  const WRITES = /\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE|DROP|LOAD|CALL|FOREACH)\b/i;
  function query(cypher) {
    if (!chunk) throw new Error("this app keeps no Relate chunk");
    if (WRITES.test(cypher)) throw new Error("the viewer only reads: no CREATE, MERGE, DELETE, SET, REMOVE, DROP, LOAD, CALL or FOREACH");
    return chunk.query(cypher).rows;
  }

  const where = { runtime: "the Salt runner (engine/neosalt.mjs), in this process", local, record, world: app };
  log(`  ${app}: runtime in process · local ${local} · record ${record}`);
  return { graph, global, chunk, where, serial, commit, record: recordCase, view, query, app, author };
}
