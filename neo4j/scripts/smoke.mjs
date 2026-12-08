// Live check of the schema and the push protocol against a real instance.
//
//   node scripts/smoke.mjs           run the checks
//   node scripts/smoke.mjs --stress  also run 40 overlapping pushes, to force
//                                    seq collisions and exercise the retry
//   node scripts/smoke.mjs --clean   remove what the checks wrote, then exit
//
// Everything it writes is authored by smoke-* authors. Run --clean before the
// instance holds real data: removing triples lowers the count the clock is
// built on.

import { connect, loadEnv } from "../server/aura.mjs";
import { push, pull, head, oldShape } from "../server/push.mjs";

loadEnv();
const db = connect();
const ANN = "smoke-ann", BOB = "smoke-bob", LIB = "smoke-lib";
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
};
const c = (name, author = LIB) => `${name}#${author}`;
// Names are unique to this run, so the checks pass whether or not earlier
// smoke data is still in the graph.
const RUN = Date.now().toString(36);
const P1 = `p1_${RUN}`, P2 = `p2_${RUN}`;

async function clean() {
  const out = await db.run(
    `MATCH (n:Concept) WHERE n.author STARTS WITH 'smoke-'
     DETACH DELETE n RETURN count(n) AS removed`);
  await db.run(`MATCH (x:Relationship) WHERE x.author STARTS WITH 'smoke-' DETACH DELETE x`);
  const f = await db.run(
    `MATCH (f:Firing) WHERE f.author STARTS WITH 'smoke-'
     DETACH DELETE f RETURN count(f) AS removed`);
  // Engine vocabulary that only smoke triples pointed at is left with no edges.
  const o = await db.run(
    `MATCH (n:Concept) WHERE NOT (n)--() DELETE n RETURN count(n) AS removed`);
  console.log(`removed ${out[0].removed} smoke nodes and their triples, ${f[0].removed} firings, ` +
              `and ${o[0].removed} nodes left with no edges`);
}

if (process.argv.includes("--clean")) { await clean(); process.exit(0); }

// 0. A graph from before the Triple records cannot be read any more.
if (await oldShape(db)) {
  console.log("This graph is in the old shape (TRIPLE relationships, no Triple records).");
  console.log("Nothing in it can be pulled now. Run:  npm run reset   and then this again.");
  process.exit(1);
}

// 1. Connection.
const comp = await db.run("CALL dbms.components() YIELD name, versions, edition RETURN name, versions, edition");
console.log(`connected: ${comp[0].name} ${comp[0].versions[0]} ${comp[0].edition}`);

// 2. Schema. The open question is whether this tier accepts a uniqueness
// constraint on a relationship property.
const schema = [
  ["relationship_seq", "CREATE CONSTRAINT relationship_seq IF NOT EXISTS FOR (x:Relationship) REQUIRE x.seq IS UNIQUE"],
  ["relationship_record_id", "CREATE CONSTRAINT relationship_record_id IF NOT EXISTS FOR (x:Relationship) REQUIRE x.id IS UNIQUE"],
  ["concept_key", "CREATE CONSTRAINT concept_key IF NOT EXISTS FOR (c:Concept) REQUIRE (c.author, c.name) IS UNIQUE"],
  ["firing_id", "CREATE CONSTRAINT firing_id IF NOT EXISTS FOR (f:Firing) REQUIRE f.id IS UNIQUE"],
];
let schemaOk = true;
for (const [name, stmt] of schema) {
  try { await db.run(stmt); check(`constraint ${name}`, true); }
  catch (e) { schemaOk = false; check(`constraint ${name}`, false, e.message); }
}
if (!schemaOk) {
  console.log("\nSchema did not apply. If triple_seq was refused, pushes must be serialized in the server instead.");
  process.exit(1);
}

// 3. Push, and the clock.
const start = await head(db);
const move = (author) => [{ pred: c("UPDATES"), subject: c(P2), target: c(P1) }];
const a = await push(db, ANN, move(ANN));
check("push numbers from the count", a.head === start + 1, `head ${a.head}, was ${start}`);

// 4. Same assertion by another author is a second triple.
const b = await push(db, BOB, move(BOB));
check("another author's same assertion is a new triple", b.head === start + 2, `head ${b.head}`);

// 5. A retried push adds nothing.
const again = await push(db, ANN, move(ANN));
check("a retried push is a no-op", again.head === null && (await head(db)) === start + 2);

// 6. Concurrent pushes: all land, with no gaps and no duplicates in seq.
const N = 6;
const before = await head(db);
const results = await Promise.allSettled(
  Array.from({ length: N }, (_, i) =>
    push(db, i % 2 ? ANN : BOB, [{ pred: c("UPDATES"), subject: c(`q${i}_${RUN}`), target: c(P1) }])));
const rejected = results.filter(r => r.status === "rejected");
check("concurrent pushes all commit", rejected.length === 0, rejected.map(r => r.reason.message).join("; "));
const retried = results.filter(r => r.status === "fulfilled" && r.value.attempts > 1).length;
console.log(`      ${retried} of ${N} needed a retry`);
const rows = await pull(db, before);
const seqs = rows.map(r => r.seq);
check("seq is contiguous after concurrency",
  seqs.length === N && seqs.every((s, i) => s === before + 1 + i), `[${seqs.join(", ")}]`);

// 7. Pull above a cursor.
const tail = await pull(db, start + 1);
check("pull returns only what is above the cursor", tail.length === N + 1 && tail[0].author === BOB);

// 8. Forks: two authors, two successors of one head.
const forks = await db.run(
  `MATCH (a:Concept)-[x:UPDATES]->(h:Concept {name: $p1, author: $lib})
         <-[y:UPDATES]-(b:Concept)
   WHERE x.id < y.id AND a <> b
   RETURN count(*) AS n`, { lib: LIB, p1: P1 });
check("fork query finds competing successors", forks[0].n > 0, `${forks[0].n} pairs`);

// 8b. Every triple landed twice: a record with its three edges, and an edge
// to match whose type is the predicate and whose id is the record's.
const both = await db.run(
  `MATCH (x:Relationship) WHERE x.seq > $start
   OPTIONAL MATCH (x)-[:SALT_OF]->(s)
   OPTIONAL MATCH (x)-[:SALT_TO]->(o)
   OPTIONAL MATCH (x)-[:SALT_LINK]->(p)
   OPTIONAL MATCH (s)-[r]->(o) WHERE r.id = x.id AND type(r) = x.pred
   RETURN count(x) AS records, count(s) AS subjects, count(o) AS targets, count(p) AS predicates, count(r) AS edges,
          sum(CASE WHEN r.seq = x.seq AND p.name = x.pred THEN 1 ELSE 0 END) AS agreeing`, { start });
const b0 = both[0];
check("each triple is a record with a subject, a predicate and a target", b0.records > 0 && b0.subjects === b0.records && b0.targets === b0.records && b0.predicates === b0.records, JSON.stringify(b0));
check("each record has its edge to match, typed by the predicate, with the same seq", b0.edges === b0.records && b0.agreeing === b0.records, `${b0.edges} edges for ${b0.records} records`);

// 9. Optional: enough overlapping pushes, on unrelated nodes, that some must
// read the same count. Those collide on the seq constraint and are retried.
if (process.argv.includes("--stress")) {
  const P = 40, K = 5, run = RUN;
  const s0 = await head(db);
  const res = await Promise.allSettled(Array.from({ length: P }, (_, i) =>
    push(db, i % 2 ? ANN : BOB, Array.from({ length: K }, (_, j) =>
      ({ pred: c("UPDATES"), subject: c(`s_${run}_${i}_${j}`), target: c(`t_${run}_${i}_${j}`) })),
      { retries: 60 })));
  const bad = res.filter(r => r.status === "rejected");
  check("stress: every push commits", bad.length === 0, bad.slice(0, 2).map(r => r.reason.message).join("; "));
  const tries = res.filter(r => r.status === "fulfilled").map(r => r.value.attempts);
  const collided = tries.filter(a => a > 1).length;
  console.log(`      ${collided} of ${P} pushes collided and retried; most attempts for one push: ${Math.max(0, ...tries)}`);
  const got = (await pull(db, s0)).map(r => r.seq);
  check("stress: seq is contiguous", got.length === P * K && got.every((q, i) => q === s0 + 1 + i),
    `${got.length} triples, expected ${P * K}`);
  if (collided === 0) console.log("      no collisions happened, so the retry path was not exercised this run");
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
console.log("run `node scripts/smoke.mjs --clean` to remove the smoke data");
process.exit(failed ? 1 : 0);
