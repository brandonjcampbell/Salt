// Worlds in one record: each app pulls, counts and resets only its own; the corpus graphs and the other worlds stay.
// Runs the real push/pull Cypher against Relate in memory (skipped where Relate's native library is not available).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { auraGlobal } from "../server/push.mjs";
import { buildStandardLibrary } from "../engine/neosalt.mjs";
import { settleAndPush } from "../engine/sync.mjs";

let relate = null;
try { relate = createRequire(import.meta.url)("@relate/relate"); relate.Database.open(":memory:").connect().query("RETURN 1 AS one"); } catch { relate = null; }
const fresh = () => { const conn = relate.Database.open(":memory:").connect(); return { async run(q, p = {}) { return conn.query(q, p).rows; } }; };
const client = (author, ...names) => { const g = buildStandardLibrary(author); for (const n of names) g.addConcept(n, ["Concept"], "rule"); return g; };

test("worlds share one clock but pull, count and reset alone", { skip: !relate && "Relate is not available here" }, async () => {
  const db = fresh(), lio = auraGlobal(db), deid = auraGlobal(db, { world: "deid" });
  await db.run("CREATE (:HipaaParagraph {id: 'p1'})-[:HAS_CHILD]->(:HipaaParagraph {id: 'p2'})");   // a corpus graph beside the record
  await db.run("CREATE (:Relationship:Concept {id: 'old', name: 'Rel_old', author: 'brandon', seq: 1})");   // a record from before worlds
  const a = await settleAndPush(client("brandon", "Player"), lio), b = await settleAndPush(client("reviewer", "Draft"), deid);
  assert.ok(a.pushed > 0 && b.pushed > 0);
  const lioRows = await lio.pull(0), deidRows = await deid.pull(0);
  assert.ok(lioRows.every(r => r.author === "brandon") && deidRows.every(r => r.author === "reviewer"), "each world pulls only its own");
  const seqs = [...lioRows, ...deidRows].map(r => r.seq);
  assert.equal(new Set(seqs).size, seqs.length, "one clock: no seq shared between worlds");
  assert.equal(Number(await deid.head()), Math.max(...deidRows.map(r => r.seq)));
  assert.notEqual(await lio.epoch(), await deid.epoch());

  const out = await lio.reset();
  assert.ok(out.removed > 0);
  assert.equal(Number(await lio.head()), 0, "The shared world is empty, the old record with it");
  assert.equal((await deid.pull(0)).length, deidRows.length, "the deid world is untouched");
  const [{ n }] = await db.run("MATCH (p:HipaaParagraph) RETURN count(p) AS n");
  assert.equal(Number(n), 2, "the corpus graph is untouched");

  // after a reset, new triples number on past every world's, never reusing one
  await settleAndPush(client("brandon", "Tank"), lio);
  const after = await lio.pull(0);
  assert.ok(after.length && after.every(r => r.seq > Math.max(...deidRows.map(x => x.seq))));
});
