// A graph in Relate that Cypher rules run against directly, in one of two shapes.
//
// "property": the shape of the global graph in Aura today.
//
//   (:Concept {id, name, author})-[:TRIPLE {key, pred, author, firing, n}]->(:Concept)
//   (:Value   {id, value})        a number, as the target of a triple
//   (:Firing  {id, rule, premises})
//
// "type": every fact is kept twice, once to be matched and once to be pointed at.
//
//   (s)-[:FEELS {key, author, n}]->(o)          the edge a rule matches: the
//                                               predicate is the relationship type
//   (x:Relationship {id, key, pred, author, firing, n})    the same fact as a thing: the relationship it is
//   (x)-[:SALT_OF]->(s)  (x)-[:SALT_LINK]->(the link's concept)  (x)-[:SALT_TO]->(o)
//   (x)-[:SALT_BY]->(:Firing)-[:SALT_PREMISE]->(:Relationship)
//
//   x.id is the relationship's id in salt, so a triple said of a triple ends at
//   this node. What a relationship is of, its link and what it is to are kept
//   here as edges (salt answers them and does not store them); they carry the
//   SALT_ prefix so that a bundle's own link called OF or TO is never mistaken
//   for them.
//
//   The edge's key is the record's key. Both are written in one statement and
//   neither is ever changed, so they cannot drift apart. Because the record
//   is a node, a firing can point at the triples it rested on, a triple can
//   point at the firing that made it, and "why is this here" is a walk.
//   No predicate may begin with SALT_: those are the record's own edges.
//
// There is no in-memory copy and no matcher here: a rule is a query, and
// Relate answers it. Node only; pass the Relate module in.
import { valueId } from "./cypher-rules.mjs";
import { isText, textOf, cid, relationshipName, isRelationshipId, engineName } from "./neosalt.mjs";

const split = (id) => { const i = id.indexOf("#"); return { name: id.slice(0, i), author: id.slice(i + 1) }; };

export const S = {
  concepts: `UNWIND $rows AS t
MERGE (s:Concept {id: t.s})
MERGE (o:Concept {id: t.o})
MERGE (s)-[r:TRIPLE {key: t.key}]->(o)
SET s.name = t.sName, s.author = t.sAuthor, o.name = t.oName, o.author = t.oAuthor,
    r.pred = t.pred, r.author = t.author, r.firing = t.firing, r.n = t.n`,
  values: `UNWIND $rows AS t
MERGE (s:Concept {id: t.s})
MERGE (o:Value {id: t.o})
MERGE (s)-[r:TRIPLE {key: t.key}]->(o)
SET s.name = t.sName, s.author = t.sAuthor, o.value = t.num, o.text = t.txt,
    r.pred = t.pred, r.author = t.author, r.firing = t.firing, r.n = t.n`,
  firing: `MERGE (f:Firing {id: $id}) SET f.rule = $rule, f.premises = $premises`,
  literal: `MATCH (c:Concept {name: $name}) RETURN c.id AS id`,
  minted: `MATCH (c:Concept) WHERE c.author = $author AND c.name STARTS WITH $type RETURN count(c) AS n`,
};
export const SCHEMA = [
  ["concept ids are unique", "CREATE CONSTRAINT concept_id IF NOT EXISTS FOR (c:Concept) REQUIRE c.id IS UNIQUE"],
  ["value ids are unique", "CREATE CONSTRAINT value_id IF NOT EXISTS FOR (v:Value) REQUIRE v.id IS UNIQUE"],
  ["index on concept name", "CREATE INDEX concept_name IF NOT EXISTS FOR (c:Concept) ON (c.name)"],
  ["index on a triple's predicate", "CREATE INDEX triple_pred IF NOT EXISTS FOR ()-[r:TRIPLE]-() ON (r.pred)"],
  ["index on a triple's key", "CREATE INDEX triple_key IF NOT EXISTS FOR ()-[r:TRIPLE]-() ON (r.key)"],
];

// Whole numbers may come back as BigInt. A value in the graph is a number.
function plain(x) {
  if (typeof x === "bigint") return Number(x);
  if (Array.isArray(x)) return x.map(plain);
  if (x && typeof x === "object") { const o = {}; for (const k of Object.keys(x)) o[k] = plain(x[k]); return o; }
  return x;
}

// With predicates as types: the edge to match, and the record beside it.
// A triple said of a relationship ends at that relationship's own node, whichever of the two is written first.
const typed = (pred, value, sRel = false, oRel = false) => `UNWIND $rows AS t
MERGE (s:${sRel ? "Relationship" : "Concept"} {id: t.s})
MERGE (o:${value ? "Value" : oRel ? "Relationship" : "Concept"} {id: t.o})
MERGE (p:Concept {id: t.p})
MERGE (s)-[r:\`${pred.replace(/`/g, "``")}\` {key: t.key}]->(o)
MERGE (x:Relationship {id: t.rel})
MERGE (x)-[xs:SALT_OF]->(s)
MERGE (x)-[xp:SALT_LINK]->(p)
MERGE (x)-[xo:SALT_TO]->(o)
SET s.name = t.sName, s.author = t.sAuthor, p.name = t.pred, p.author = t.pAuthor,
    ${value ? "o.value = t.num, o.text = t.txt" : "o.name = t.oName, o.author = t.oAuthor"},
    r.pred = t.pred, r.author = t.author, r.n = t.n,
    xs.key = t.key, xp.key = t.key, xo.key = t.key,
    x.key = t.key, x.name = t.relName, x.pred = t.pred, x.author = t.author, x.firing = t.firing, x.n = t.n`;
const RECORD = {
  premises: `UNWIND $premises AS k
MATCH (f:Firing {id: $id})
MATCH (x:Relationship {key: k})
MERGE (f)-[:SALT_PREMISE]->(x)`,
  products: `MATCH (f:Firing {id: $id})
MATCH (x:Relationship {firing: $id})
MERGE (x)-[:SALT_BY]->(f)`,
};
const RECORD_SCHEMA = [
  ["relationship ids are unique", "CREATE CONSTRAINT relationship_id IF NOT EXISTS FOR (x:Relationship) REQUIRE x.id IS UNIQUE"],
  ["index on a relationship's key", "CREATE INDEX relationship_key IF NOT EXISTS FOR (x:Relationship) ON (x.key)"],
  ["index on a relationship's firing", "CREATE INDEX relationship_firing IF NOT EXISTS FOR (x:Relationship) ON (x.firing)"],
  ["index on a relationship's link", "CREATE INDEX relationship_pred IF NOT EXISTS FOR (x:Relationship) ON (x.pred)"],
  ["firing ids are unique", "CREATE CONSTRAINT firing_id IF NOT EXISTS FOR (f:Firing) REQUIRE f.id IS UNIQUE"],
];

// predicates: "property"  one relationship type, TRIPLE, with the predicate in
//                         r.pred. The shape of the global graph in Aura.
//             "type"      each predicate is its own relationship type, as the
//                         friendly form is written. r.pred is still set.
//   vocabulary  whose predicates these are, when the author writing is not the author of the words it writes with
export function openCypherStore({ relate, path, author, predicates = "property", vocabulary = null }) {
  const conn = relate.Database.open(path).connect();
  const stats = { queries: 0, ms: 0 };
  const query = (text, params = {}) => {
    const t = performance.now();
    try { return plain(conn.query(text, params).rows); }
    catch (e) { e.statement = text; throw e; }
    finally { stats.queries++; stats.ms += performance.now() - t; }
  };
  const schema = (predicates === "property" ? SCHEMA : [...SCHEMA.filter(([what]) => !what.includes("triple")), ...RECORD_SCHEMA]).map(([what, text]) => { try { conn.query(text); return [what, true]; } catch (e) { return [what, String(e.message).split("\n")[0]]; } });

  const fired = new Set(), literals = new Map(), mintCount = new Map();
  const changedAt = new Map(), marks = new Map();
  // What the engine needs to hold an event to its own time: each triple's
  // place in the order it arrived, what made it, and what each concept is.
  const EVENT = "Event#salt";
  const known = new Map(), types = new Map(), complete = new Map(), firings = new Map();
  const isaEvent = (t, seen = new Set()) => t === EVENT || (!seen.has(t) && (seen.add(t), [...(types.get(t) || [])].some(x => isaEvent(x, seen))));
  const isEvent = (id) => typeof id === "string" && types.has(id) && !types.get(id).has(EVENT) && [...types.get(id)].some(t => isaEvent(t));
  const descends = (info, e, seen = new Set()) => {
    if (!info || !info.firing || seen.has(info)) return false;
    seen.add(info);
    const f = firings.get(info.firing);
    if (!f) return false;
    const bound = Object.entries(f.row || {}).filter(([k]) => k !== "premises").map(([, v]) => v);
    if (bound.includes(e)) return true;
    if (bound.some(isEvent)) return false;       // another event's doing
    return f.premises.some(k => descends(known.get(k), e, seen));
  };
  let n = 0, clock = 0;
  return {
    author, stats, schema, query, marks, predicates,
    tick: () => clock,
    changed: (key) => changedAt.get(key) || 0,
    // Asks the database itself whether a query only reads. EXPLAIN does not run it.
    onlyReads(text) { try { const r = conn.query("EXPLAIN " + text); return (r._summary || r.summary || {}).queryType === "r"; } catch (e) { return null; } },
    raw: (text, params = {}) => conn.query(text, params),
    // triples are [subjectId, predName, targetIdOrNumber], and may carry the relationship's id as a fourth
    // (whoever knows the link's own author knows the id for certain; without it the id is worked out here)
    assert(triples, firing = null, as = author) {
      const concepts = [], values = [];
      for (const [s, said, t, relId] of triples) {
        const pred = engineName(said);                              // (kept under the formalism's word: IS is stored as is)
        if (pred.startsWith("SALT_")) throw new Error(`${pred}: no predicate may begin with SALT_`);
        // (a value is a number, or words: neither is a concept, and each is a node of its own)
        const sp = split(s), isNum = typeof t === "number", isTxt = !isNum && isText(t), isVal = isNum || isTxt;
        clock++; changedAt.set(pred, clock);
        for (const end of ["SALT_OF", "SALT_LINK", "SALT_TO"]) changedAt.set(end, clock);     // a new triple is a new relationship
        if (engineName(pred) === "is" && !isVal) changedAt.set("IS>" + split(t).name, clock);
        const pAuthor = engineName(pred) === "is" ? "salt" : (vocabulary ?? author);
        const row = { s, sName: sp.name, sAuthor: sp.author, pred, p: `${pred}#${pAuthor}`, pAuthor, author: as, firing, n: n++,
                      key: `${as}|${pred}|${s}|${isNum ? valueId(t) : t}` };
        row.rel = relId ?? cid(relationshipName(row.p, s, t), as); row.relName = split(row.rel).name;
        row.sRel = isRelationshipId(s); row.oRel = !isVal && isRelationshipId(t);
        if (!known.has(row.key)) {
          known.set(row.key, { n: row.n, s, t: isVal ? null : t, firing });
          if (!firing) complete.set(s, row.n);                      // the last thing asserted about s
          if (engineName(pred) === "is" && !isVal) { if (!types.has(s)) types.set(s, new Set()); types.get(s).add(t); }
        }
        if (isVal) values.push({ ...row, o: isNum ? valueId(t) : t, num: isNum ? t : null, txt: isTxt ? textOf(t) : null });
        else { const op = split(t); concepts.push({ ...row, o: t, oName: op.name, oAuthor: op.author }); }
      }
      const write = (text, rows) => { for (let i = 0; i < rows.length; i += 500) query(text, { rows: rows.slice(i, i + 500) }); };
      if (predicates === "property") { write(S.concepts, concepts); write(S.values, values); return; }
      // one statement per predicate, since a relationship's type is part of the statement
      for (const [value, rows] of [[false, concepts], [true, values]]) {
        const by = new Map();
        for (const r of rows) { const k = `${r.sRel ? 1 : 0}${r.oRel ? 1 : 0}${r.pred}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
        for (const group of by.values()) write(typed(group[0].pred, value, group[0].sRel, group[0].oRel), group);
      }
    },
    hasFiring: (id) => fired.has(id),
    // May this row be acted on? See EVENTS in engine/neosalt.mjs: the same
    // rule, kept here over what this store has been told.
    admissible(row) {
      const events = Object.entries(row).filter(([k, v]) => k !== "premises" && isEvent(v)).map(([, v]) => v);
      for (const e of events) {
        const at = complete.has(e) ? complete.get(e) : -1;
        for (const k of row.premises || []) {
          const info = known.get(k);
          if (!info || info.s === e || info.t === e || info.n <= at) continue;
          if (!descends(info, e)) return false;
        }
      }
      return true;
    },
    recordFiring({ id, rule, premises, row }) {
      fired.add(id); firings.set(id, { row, premises });
      query(S.firing, { id, rule, premises });
      if (predicates === "type") { if (premises.length) query(RECORD.premises, { id, premises }); query(RECORD.products, { id }); }
    },
    countTriples: () => Number(query(predicates === "type" ? "MATCH (x:Relationship) WHERE x.n >= 0 RETURN count(x) AS n" : "MATCH ()-[r:TRIPLE]->() RETURN count(r) AS n")[0].n),
    // What a bare name means: the one concept of that name, or else the
    // author's own.
    literal(name) {
      if (!literals.has(name)) {
        const rows = query(S.literal, { name });
        if (rows.length > 1) throw new Error(`"${name}" names ${rows.length} concepts here; say whose`);
        literals.set(name, rows.length ? rows[0].id : `${name}#${author}`);
      }
      return literals.get(name);
    },
    mint(type) {
      // (the runner is the author of what an implication mints: "Feeling3#game.runner")
      const by = `${author}.runner`;
      if (!mintCount.has(type)) mintCount.set(type, Number(query(S.minted, { author: by, type })[0].n));
      const k = mintCount.get(type) + 1; mintCount.set(type, k);
      return `${type}${k}#${by}`;
    },
  };
}
