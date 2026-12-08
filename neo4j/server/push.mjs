// Push and pull against the global graph.
//
// The server, not the client, decides who the author is and what a triple's
// id and seq are. Callers pass an author that has already been verified.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { canonFiring, newEpoch } from "../engine/sync.mjs";
import { canonBody, patternName, isText, textOf, relationshipName } from "../engine/neosalt.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const PUSH = readFileSync(here("../cypher/push.cypher"), "utf8");
const FIRINGS = readFileSync(here("../cypher/firings.cypher"), "utf8");
const PATTERNS = readFileSync(here("../cypher/patterns.cypher"), "utf8");
const LINK = readFileSync(here("../cypher/link.cypher"), "utf8");
// The record's own edges. No predicate may be mistaken for one.
export const RECORD_PREFIX = "SALT_";

export function parseCid(id) {
  const i = id.indexOf("#");
  if (i < 1) throw new Error(`not a concept id: ${JSON.stringify(id)}`);
  return { name: id.slice(0, i), author: id.slice(i + 1) };
}

// Whose name a number is stored under. No person or client can be this author.
export const VALUE_AUTHOR = "=";
const VALUE_SUFFIX = "#" + VALUE_AUTHOR;
// A pulled row whose target is a value node gets its number back.
// Text is a value too: a node named by its own words under the text author, with the words in `text`.
export const TEXT_AUTHOR = '"';
const TEXT_SUFFIX = "#" + TEXT_AUTHOR;
export function decodeRow(r) {
  if (typeof r.target !== "string") return r;
  if (r.target.endsWith(TEXT_SUFFIX)) return { ...r, target: '"' + r.target.slice(0, -TEXT_SUFFIX.length) };
  return r.target.endsWith(VALUE_SUFFIX) ? { ...r, target: Number(r.target.slice(0, -VALUE_SUFFIX.length)) } : r;
}

export function tripleId(author, pred, subject, target) {
  return createHash("sha256").update(`${author}|${pred}|${subject}|${target}`).digest("hex");
}

// Turns client triples {pred, subject, target, layer, firing} (concept ids)
// into the rows the push statement takes.
export function toRows(author, triples) {
  const seen = new Set(), rows = [];
  for (const t of triples) {
    for (const slot of [t.pred, t.subject]) {
      if (typeof slot !== "string") throw new Error("a triple's predicate and subject must be concepts");
    }
    const isNum = typeof t.target === "number";
    if (isNum && !Number.isFinite(t.target)) throw new Error("a numeric value must be finite");
    if (!isNum && typeof t.target !== "string") throw new Error("a triple's target must be a concept or a number");
    const id = tripleId(author, t.pred, t.subject, t.target);
    if (seen.has(id)) continue;
    seen.add(id);
    // A number is a value, not an authored concept. It is stored as a node
    // named by its own digits under the value author, with the number itself
    // in `value` so Cypher can compare and sum it.
    const s = parseCid(t.subject), p = parseCid(t.pred);
    if (p.name.startsWith(RECORD_PREFIX)) throw new Error(`${p.name}: no predicate may begin with ${RECORD_PREFIX}`);
    const isTxt = !isNum && isText(t.target);
    const o = isNum ? { name: String(t.target), author: VALUE_AUTHOR } : isTxt ? { name: textOf(t.target), author: TEXT_AUTHOR } : parseCid(t.target);
    rows.push({
      id, rel: relationshipName(t.pred, t.subject, t.target), s: s.name, sAuthor: s.author, t: o.name, tAuthor: o.author, num: isNum ? t.target : null, txt: isTxt ? textOf(t.target) : null,
      pred: p.name, predAuthor: p.author, layer: t.layer || "content", firing: t.firing ?? null,
    });
  }
  return rows;
}

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// Turns client firings into rows. The server stamps the author and works out
// the id from the content itself; a firing whose id does not match is refused.
// Premises arrive as triple keys and are stored as triple ids.
export function firingRows(author, firings) {
  return firings.map(f => {
    const id = sha256(canonFiring({ ...f, author }));
    if (f.id !== id) throw new Error(`firing id does not match its content: ${f.id}`);
    const rule = parseCid(f.rule);
    return { id, rule: rule.name, ruleAuthor: rule.author, asOf: f.asOf,
             premises: f.premises.map(sha256) };
  });
}

// Safe to retry: a firing already present is left as it is.
export async function pushFirings(db, author, firings, { world = DEFAULT_WORLD } = {}) {
  const rows = firingRows(author, firings);
  if (rows.length) await db.run(FIRINGS, { author, world, firings: rows });
  return rows.length;
}

// A client may only push its own patterns, and a body must hash to the name
// it claims. The body is stored as its canonical JSON.
export function patternRows(author, patterns) {
  return patterns.map(p => {
    const { name, author: owner } = parseCid(p.id);
    if (owner !== author) throw new Error(`pattern ${p.id} is not ${author}'s to push`);
    if (patternName(p.body) !== name) throw new Error(`pattern body does not match its id: ${p.id}`);
    return { name, body: canonBody(p.body), label: p.label || "" };
  });
}

// Safe to retry: a pattern already present is left as it is.
export async function pushPatterns(db, author, patterns) {
  const rows = patternRows(author, patterns);
  if (rows.length) await db.run(PATTERNS, { author, patterns: rows });
  return rows.length;
}

const isSeqCollision = (e) =>
  e && typeof e.code === "string" && e.code.includes("ConstraintValidationFailed");

// Appends the triples as `author`. Safe to retry: triples already present are
// skipped. If another push took the same seq numbers first, the constraint on
// seq fails this one and it is run again against the new count.
// The two rules numbering rests on: no two relationships share a seq, and none shares an id. Made sure of
// once per connection, before the first triples land, so a world begun after a rename is never without them.
const ensured = new WeakSet();
export async function ensureSchema(db) {
  if (ensured.has(db)) return;
  for (const text of [
    "CREATE CONSTRAINT relationship_seq IF NOT EXISTS FOR (x:Relationship) REQUIRE x.seq IS UNIQUE",
    "CREATE CONSTRAINT relationship_record_id IF NOT EXISTS FOR (x:Relationship) REQUIRE x.id IS UNIQUE",
  ]) await db.run(text);
  try { await db.run("CREATE INDEX relationship_world IF NOT EXISTS FOR (x:Relationship) ON (x.world)"); } catch { /* a store without indexes still works, slower */ }
  ensured.add(db);
}

export async function push(db, author, triples, { retries = 8, world = DEFAULT_WORLD } = {}) {
  const rows = toRows(author, triples);
  if (rows.length === 0) return { head: null, attempts: 0 };
  await ensureSchema(db);
  for (let attempt = 1; ; attempt++) {
    try {
      const out = await db.run(PUSH, { author, world, triples: rows });
      return { head: out[0]?.head ?? null, attempts: attempt };
    } catch (e) {
      if (!isSeqCollision(e) || attempt > retries) throw e;
      await new Promise(r => setTimeout(r, 15 * attempt + Math.random() * 30));
    }
  }
}

// Everything above the cursor in one world, in commit order. Read from the records.
export async function pull(db, cursor = 0, world = DEFAULT_WORLD) {
  return (await db.run(
    `MATCH (x:Relationship) WHERE x.seq > $cursor AND coalesce(x.world, '${DEFAULT_WORLD}') = $world
     MATCH (x)-[:SALT_OF]->(s:Concept), (x)-[:SALT_TO]->(o:Concept)
     RETURN x.seq AS seq, toString(x.at) AS at, x.id AS id, x.author AS author,
            x.layer AS layer, x.firing AS firing,
            x.pred + '#' + x.predAuthor AS pred,
            s.name + '#' + s.author AS subject,
            o.name + '#' + o.author AS target,
            o.body AS targetBody, o.label AS targetLabel,
            s.body AS subjectBody, s.label AS subjectLabel
     ORDER BY x.seq`, { cursor, world })).map(decodeRow);
}

// The clock of one world: the seq of its latest triple. The record numbers every world's triples on one count,
// so with one world this is also how many triples the record holds.
export async function head(db, world = DEFAULT_WORLD) {
  const out = await db.run(`MATCH (x:Relationship) WHERE coalesce(x.world, '${DEFAULT_WORLD}') = $world RETURN coalesce(max(x.seq), 0) AS n`, { world });
  if (!Number(out[0].n)) {
    // A world from before triples were Relationships would be numbered over from 1. Refuse it instead.
    const old = await db.run("MATCH (x:Triple) RETURN count(x) AS n");
    if (Number(old[0].n)) throw new Error("this graph holds Triple records from before triples were Relationships: wipe it and start a new world");
  }
  return out[0].n;
}

// Joins firings to the records they rested on, once those have landed.
export async function linkFirings(db, firings) {
  const ids = firings.map(f => f.id);
  if (ids.length) await db.run(LINK, { ids });
  return ids.length;
}

// Is this graph still in the shape from before the Triple records? Then
// nothing in it can be pulled, and it must be reset.
export async function oldShape(db) {
  const out = await db.run("OPTIONAL MATCH ()-[r:TRIPLE]->() WITH count(r) AS old OPTIONAL MATCH (x:Relationship) RETURN old, count(x) AS records");
  return out[0].old > 0 && out[0].records === 0;
}

// The Aura-backed global graph, in the shape engine/sync.mjs expects, for one world.
// Patterns and firings are written before the triples that point at them, so
// a triple never refers to something that is not there.
//
// One Aura holds every app's record: the shared world (the default: the room game and anything that names no world), the
// de-identification review, the desk, the airline. They share one clock and one set of concepts; a world is
// what a client pulls, what its head is, and what its reset removes. Nothing else in the database is touched
// by a reset: not another world, not the corpus graphs the retrievers read.
export const DEFAULT_WORLD = "shared";
export function auraGlobal(db, { world = DEFAULT_WORLD } = {}) {
  const epochId = world === DEFAULT_WORLD ? "epoch" : `epoch:${world}`, mine = `coalesce(x.world, '${DEFAULT_WORLD}') = $world`;
  return {
    world,
    async push(author, triples, firings = [], patterns = []) {
      await pushPatterns(db, author, patterns);
      await pushFirings(db, author, firings, { world });
      const out = await push(db, author, triples, { world });
      await linkFirings(db, firings);
      return out;
    },
    pull: (cursor) => pull(db, cursor, world),
    head: () => head(db, world),
    // The epoch is one node, not a triple, so it does not move the clock.
    async epoch() {
      const out = await db.run(
        `MERGE (m:Meta {id: $id})
         ON CREATE SET m.value = $fresh, m.at = datetime()
         RETURN m.value AS value`, { id: epochId, fresh: newEpoch() });
      return out[0].value;
    },
    // Deletes this world's records, in batches: each triple's edge and its Relationship, then the world's
    // firings, then any concept no longer joined to anything. Starts a new epoch for the world. Other worlds,
    // the nodes that are not concepts (the corpus graphs), and the constraints stay.
    async reset() {
      let removed = 0;
      for (;;) {
        const out = await db.run(
          `MATCH (x:Relationship) WHERE ${mine} WITH x LIMIT 2000
           OPTIONAL MATCH (x)-[:SALT_OF]->(s), (x)-[:SALT_TO]->(o)
           OPTIONAL MATCH (s)-[r {id: x.id}]->(o)
           DELETE r WITH DISTINCT x DETACH DELETE x RETURN count(*) AS n`, { world });
        removed += Number(out[0].n);
        if (!Number(out[0].n)) break;
      }
      for (;;) {
        const out = await db.run(`MATCH (x:Firing) WHERE ${mine} WITH x LIMIT 5000 DETACH DELETE x RETURN count(*) AS n`, { world });
        removed += Number(out[0].n);
        if (!Number(out[0].n)) break;
      }
      await db.run("MATCH (c:Concept) WHERE NOT (c)--() DELETE c");
      await db.run("MATCH (m:Meta {id: $id}) DELETE m", { id: epochId });
      const epoch = newEpoch();
      await db.run("CREATE (:Meta {id: $id, value: $epoch, at: datetime()})", { id: epochId, epoch });
      return { epoch, removed, world };
    },
    async firing(id) {
      const out = await db.run(
        `MATCH (f:Firing {id: $id})
         RETURN f.id AS id, f.author AS author, f.asOf AS asOf, toString(f.at) AS at,
                f.rule + '#' + f.ruleAuthor AS rule`, { id });
      return out[0] || null;
    },
    premises: (id) => db.run(
      `MATCH (f:Firing {id: $id})
       MATCH (p:Relationship) WHERE p.id IN f.premises
       MATCH (p)-[:SALT_OF]->(s:Concept), (p)-[:SALT_TO]->(o:Concept)
       RETURN p.seq AS seq, toString(p.at) AS at, p.author AS author,
              p.pred + '#' + p.predAuthor AS pred,
              s.name + '#' + s.author AS subject,
              o.name + '#' + o.author AS target
       ORDER BY p.seq`, { id }).then(rows => rows.map(decodeRow)),
  };
}
