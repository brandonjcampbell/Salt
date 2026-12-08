// The stack: the runner in process, a Relate chunk kept on disk, the record in a world of the global graph.
// Runs against real Relate, for the chunk and for a stand-in Aura (the record's own Cypher); skipped without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { auraGlobal } from "../server/push.mjs";
import { openStack } from "../server/stack.mjs";
import { buildStandardLibrary, addImplication, fireToQuiescence } from "../engine/neosalt.mjs";

let relate = null;
try { relate = createRequire(import.meta.url)("@relate/relate"); relate.Database.open(":memory:").connect().query("RETURN 1 AS one"); } catch { relate = null; }
const recordDb = () => { const conn = relate.Database.open(":memory:").connect(); return { async run(q, p = {}) { return conn.query(q, p).rows; } }; };

// a policy author's rule, a fact by another author, and room for a client's statements
export function seed() {
  const g = buildStandardLibrary("policy");
  for (const k of ["Switch", "Lamp", "On", "Lit"]) g.addConcept(k, ["Concept"], "rule");
  for (const k of ["POWERS", "STATE", "WATTS"]) g.addConcept(k, ["Link"], "rule");
  g.addConcept("lamp1", ["Lamp"], "content", "electrician");
  g.addConcept("switch1", ["Switch"], "content", "electrician");
  g.addContext("POWERS", "switch1", "lamp1", "content", "electrician");
  g.addContext("WATTS", "lamp1", 60, "content", "electrician");
  addImplication(g, "Light", [["s:Switch", "STATE", "On"], ["s:Switch", "POWERS", "l:Lamp"]], [["l:Lamp", "STATE", "Lit"]]);
  return g;
}

test("a stack settles in process, keeps its graph in Relate, and publishes every author's statements to its world", { skip: !relate && "Relate is not available here" }, async () => {
  const db = recordDb(), dir = mkdtempSync(join(tmpdir(), "stack-"));
  const st = await openStack({ app: "lamps", author: "policy", seed, dir, global: auraGlobal(db, { world: "lamps" }), log: () => {} });
  assert.match(st.where.local, /Relate/);
  st.graph.addContext("STATE", "switch1", "On", "content", "guest");
  fireToQuiescence(st.graph);
  const rec = await st.commit();
  assert.equal(rec.error, null);
  assert.ok(rec.published.authors.includes("guest") && rec.published.authors.includes("electrician"), "each author's statements go up under that author");
  assert.equal(rec.published.authors.at(-1), "policy", "the client's conclusions go last, after the premises they rest on");
  const lit = await db.run("MATCH (l:Concept {name: 'lamp1'})-[r:STATE]->(o:Concept {name: 'Lit'}) RETURN r.author AS author");
  assert.equal(lit.length, 1, "the conclusion is in the record");
  const prem = await db.run("MATCH (f:Firing {world: 'lamps'})-[:SALT_PREMISE]->(p:Relationship) RETURN count(p) AS n");
  assert.ok(Number(prem[0].n) >= 2, "the firing is joined to its premises in the record");
  const watts = await db.run("MATCH (:Concept {name: 'lamp1'})-[:WATTS]->(v:Value) RETURN v.value AS w");
  assert.equal(Number(watts[0].w), 60, "a number is a value in the record");
  const again = await st.commit();
  assert.equal(again.published.triples, 0, "nothing is published twice");
});

test("a conversation's case goes on the record: named for the conversation, settled for real, published", { skip: !relate && "Relate is not available here" }, async () => {
  const db = recordDb(), dir = mkdtempSync(join(tmpdir(), "stack-"));
  const st = await openStack({ app: "lamps", author: "policy", seed, dir, global: auraGlobal(db, { world: "lamps" }), log: () => {} });
  // the bot supposed: a new switch, said to power the existing lamp, and on
  const out = await st.record({ id: "conv_1", as: "bot", statements: [
    { subject: "s", link: "IS", target: "Switch" }, { subject: "s", link: "POWERS", target: "lamp1" }, { subject: "s", link: "STATE", target: "On" }, { subject: "s", link: "NOPE", target: "x" }] });
  assert.deepEqual(out.follows.map(f => f.words), ["lamp1 STATE Lit"]);
  assert.ok(out.said.includes("conv_1_s IS Switch") && out.skipped.length === 1);
  assert.equal(out.error, null);
  const rows = await db.run("MATCH (s:Concept {name: 'conv_1_s', author: 'bot'})-[r:POWERS]->(:Concept {name: 'lamp1'}) RETURN r.author AS by");
  assert.equal(rows[0].by, "bot", "the case is on the record in the bot's name");
  // the next turn of the same conversation means the same switch
  const again = await st.record({ id: "conv_1", as: "bot", statements: [{ subject: "s", link: "IS", target: "Switch" }, { subject: "s", link: "STATE", target: "On" }] });
  assert.equal(again.follows.length, 0, "already lit: nothing new follows");
});
