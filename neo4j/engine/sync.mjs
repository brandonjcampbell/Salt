// Sync between a client's working chunk and the global graph.
//
// A "global" is anything with this contract:
//   push(author, triples, firings, patterns) → { head }
//                                    append; skip what is present
//   pull(cursor)                   → rows above the cursor, in seq order
//   head()                         → the triple count, which is the clock
//   firing(id)                     → { id, rule, author, asOf } or null
//   premises(id)                   → the triples that firing rested on
//   epoch()                        → an id for this life of the graph
//   reset()                        → wipe everything; a new epoch begins
//
// memoryGlobal() below is one, for tests and offline work. The Aura one lives
// in server/. No dependencies; runs in a browser or in Node.

import { parseCid, fireToQuiescence, canonBody, patternName, canonFiring, firingId, isText } from "./neosalt.mjs";

// Kept here for callers that import them from the sync module.
export { canonFiring, firingId };

// This client's own triples that the global graph has not numbered yet.
export function unpushed(graph) {
  return graph.contexts.filter(c => c.author === graph.author && c.seq === null);
}

function ensureConcept(graph, id, layer) {
  if (typeof id !== "string" || isText(id) || graph.concepts.has(id) || graph.patterns.has(id)) return;
  const { name, author } = parseCid(id);
  graph.addConcept(name, [], layer, author);
}

// Applies pulled rows to the chunk and advances its T. Rows for triples the
// client already holds (its own, coming back numbered) just receive their seq.
export function applyPulled(graph, rows) {
  let added = 0;
  for (const r of rows) {
    const key = `${r.author}|${r.pred}|${r.subject}|${r.target}`;
    // A pattern arrives with the triple that points at it.
    if (r.targetBody && !graph.patterns.has(r.target)) {
      graph.loadPattern(r.target, JSON.parse(r.targetBody), r.targetLabel || "");
    }
    // (and with the triple that starts from it: "pattern implies pattern" has one at each end)
    if (r.subjectBody && !graph.patterns.has(r.subject)) {
      graph.loadPattern(r.subject, JSON.parse(r.subjectBody), r.subjectLabel || "");
    }
    let ctx = graph.getContext(key);
    if (!ctx) {
      for (const id of [r.pred, r.subject, r.target]) ensureConcept(graph, id, r.layer || "content");
      ctx = graph.addContext(r.pred, r.subject, r.target, r.layer || "content", r.author);
      added++;
    }
    if (ctx.seq === null) { ctx.seq = r.seq; graph.touch(ctx); }   // numbered: rules may care
    if (r.at != null) ctx.at = r.at;
    if (r.firing != null) ctx.firing = r.firing;
    if (r.seq > graph.asOf) graph.asOf = r.seq;
  }
  return added;
}

export async function pullInto(graph, global) {
  return applyPulled(graph, await global.pull(graph.asOf));
}

// Fire to a fixpoint, then push what this client authored. A run that halted
// on a budget is not settled and nothing is pushed.
export async function settleAndPush(graph, global, budget) {
  const run = fireToQuiescence(graph, budget);
  if (!run.settled) return { ...run, pushed: 0 };
  const mine = unpushed(graph);
  if (mine.length === 0) return { ...run, pushed: 0 };
  const ids = new Set(mine.map(c => c.firing).filter(Boolean));
  const firings = graph.firings.filter(f => ids.has(f.id));
  // Patterns this client authored that its outgoing triples point at.
  const patterns = [...new Set(mine.flatMap(c => [c.subject, c.target]))]
    .map(id => graph.patterns.get(id))
    .filter(p => p && p.author === graph.author)
    .map(p => ({ id: p.id, body: p.body, label: p.label }));
  await global.push(graph.author, mine.map(c => ({
    pred: c.name, subject: c.subject, target: c.target, layer: c.layer, firing: c.firing,
  })), firings.map(f => ({ id: f.id, rule: f.rule, author: f.author, asOf: f.asOf,
                           premises: f.premises, bindings: f.bindings })), patterns);
  await pullInto(graph, global);
  return { ...run, pushed: mine.length };
}

// A graph's life has an id. Wiping the graph starts a new life: its clock
// goes back to zero, and nothing cloned from the old one is good any more.
export function newEpoch() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// An in-memory global graph with the same rules as the Neo4j one: append
// only, author in identity, seq is the count at landing.
export function memoryGlobal() {
  const triples = [], byId = new Map(), firings = new Map(), patterns = new Map();
  let epoch = newEpoch();
  return {
    async epoch() { return epoch; },
    async reset() {
      const removed = triples.length;
      triples.length = 0; byId.clear(); firings.clear(); patterns.clear();
      epoch = newEpoch();
      return { epoch, removed };
    },
    async push(author, batch, fired = [], pats = []) {
      for (const p of pats) {
        const { name, author: owner } = parseCid(p.id);
        if (owner !== author) throw new Error(`pattern ${p.id} is not ${author}'s to push`);
        if (patternName(p.body) !== name) throw new Error(`pattern body does not match its id: ${p.id}`);
        if (!patterns.has(p.id)) patterns.set(p.id, { body: canonBody(p.body), label: p.label || "" });
      }
      let landed = 0;
      for (const t of batch) {
        const id = `${author}|${t.pred}|${t.subject}|${t.target}`;
        if (byId.has(id)) continue;
        const row = { seq: triples.length + 1, at: new Date().toISOString(), id, author, pred: t.pred, subject: t.subject,
                      target: t.target, layer: t.layer || "content", firing: t.firing ?? null };
        triples.push(row); byId.set(id, row); landed++;
      }
      for (const f of fired) if (!firings.has(f.id)) firings.set(f.id, { ...f, at: new Date().toISOString() });
      return { head: landed ? triples.length : null };
    },
    async pull(cursor = 0) {
      return triples.filter(t => t.seq > cursor).map(t => {
        const p = patterns.get(t.target), q = patterns.get(t.subject);
        return { ...t, ...(p ? { targetBody: p.body, targetLabel: p.label } : {}), ...(q ? { subjectBody: q.body, subjectLabel: q.label } : {}) };
      });
    },
    async head() { return triples.length; },
    async firing(id) { return firings.get(id) || null; },
    async premises(id) {
      const f = firings.get(id);
      return f ? f.premises.map(k => byId.get(k)).filter(Boolean).map(t => ({ ...t })) : [];
    },
  };
}
