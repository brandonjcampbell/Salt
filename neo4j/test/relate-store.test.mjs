import { test } from "node:test";
import assert from "node:assert/strict";
import { ruleNamed, addImplication, fireToQuiescence, cid } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto, unpushed } from "../engine/sync.mjs";
import { openChunk } from "../engine/relate-store.mjs";
import { fakeRelate as relate } from "./fake-relate.mjs";

// These run against a stand-in for Relate (see fake-relate.mjs). They check
// what the store saves and restores. The Cypher itself is checked by
// scripts/relate-smoke.mjs against the real package.

let n = 0;
const fresh = () => `mem://chunk-${++n}`;
const LIB = "lib";

async function seedGlobal() {
  const global = memoryGlobal();
  const lib = openChunk({ path: fresh(), author: LIB, relate }).graph;
  for (const k of ["Position", "Moved"]) lib.addConcept(k, ["Concept"], "rule");
  lib.addConcept("UPDATES", ["Link"], "rule");
  lib.addConcept("p1", ["Position"], "content");
  addImplication(lib, "MarkMoved", [["a:Position", "UPDATES", "b:Position"]], [["b:Position", "IS", "Moved"]]);
  await settleAndPush(lib, global);
  return global;
}
// Everything about a graph that should survive a save and a reopen.
const picture = (g) => ({
  author: g.author, asOf: g.asOf, runs: [...g.runs].sort(),
  concepts: [...g.concepts.values()].map(c => `${c.id}:${c.layer}`),
  patterns: [...g.patterns.values()].map(p => `${p.id}:${p.label}:${JSON.stringify(p.body)}`),
  triples: g.contexts.map(c => `${c.key()}|${c.layer}|${c.seq}|${c.at}|${c.firing}|${c.stamp}`),
  // The log in a running client lists a triple again when it is numbered;
  // a restored one lists each once, at its latest place. Same order of change.
  log: [...new Set(g._log.slice().reverse())].reverse().map(c => c.key()),
  firings: g.firings.map(f => JSON.stringify(f)),
  // What a rule has still to look at: everything stamped after its mark.
  fired: [...g._fired].map(([k, v]) => `${k}@${v.tick}:${[...new Set(g._log.slice(v.logPos))].filter(c => c.stamp > v.tick).length} to look at`).sort(),
});

test("a new chunk starts with the engine vocabulary and is saved at once", () => {
  const path = fresh(), chunk = openChunk({ path, author: "ann", relate });
  assert.equal(chunk.restored, false);
  assert.equal(chunk.graph.resolve("IS"), cid("IS", "salt"));
  assert.ok(relate._peek(path).triples.size > 0);
  assert.equal(JSON.parse(relate._peek(path).meta).author, "ann");
});

test("a chunk comes back exactly as it was saved", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.graph.addConcept("a1", ["Position"], "content");
  a.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  await settleAndPush(a.graph, global);
  a.graph.addConcept("a2", ["Position"], "content");       // left unpushed on purpose
  a.graph.addContext("UPDATES", "a2", cid("a1", "ann"));
  fireToQuiescence(a.graph);
  a.save();

  const b = openChunk({ path, author: "ann", relate });
  assert.equal(b.restored, true);
  assert.deepEqual(picture(b.graph), picture(a.graph));
  assert.ok(b.graph.asOf > 0);
  assert.ok(unpushed(b.graph).length > 0, "work not yet pushed is still there to push");
  assert.ok(b.graph.firings.length >= 2);
});

test("a returning client pulls only what is above its T", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.save();
  const T = a.graph.asOf;

  const bob = openChunk({ path: fresh(), author: "bob", relate }).graph;
  bob.runs.add(LIB);
  await pullInto(bob, global);
  bob.addConcept("b1", ["Position"], "content");
  bob.addContext("UPDATES", "b1", cid("p1", LIB));
  await settleAndPush(bob, global);

  const asked = [];
  const watched = { ...global, pull: (cursor) => { asked.push(cursor); return global.pull(cursor); } };
  const b = openChunk({ path, author: "ann", relate });
  const added = await pullInto(b.graph, watched);
  assert.deepEqual(asked, [T], "asked for what is above its T, not for everything");
  assert.equal(added, (await global.head()) - T);
  assert.equal(b.graph.holds("IS", cid("p1", LIB), "Moved"), true);
});

test("work left unpushed is pushed after a restart, with its reasons", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.graph.addConcept("a1", ["Position"], "content");
  a.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  fireToQuiescence(a.graph);                               // derives "p1 IS Moved", not pushed
  a.save();
  const before = await global.head();

  const b = openChunk({ path, author: "ann", relate });
  const r = await settleAndPush(b.graph, global);
  assert.equal(r.fires, 0, "nothing is derived twice");
  assert.ok(r.pushed >= 3);
  assert.ok((await global.head()) > before);
  const derived = b.graph.contexts.find(c => c.author === "ann" && c.firing);
  assert.equal((await global.firing(derived.firing)).rule, ruleNamed(b.graph, "MarkMoved", LIB), "the firing went up with it");
  assert.equal(unpushed(b.graph).length, 0);
});

test("rules carry on from where they stopped instead of starting over", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.graph.addConcept("a1", ["Position"], "content");
  a.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  await settleAndPush(a.graph, global);
  a.save();

  const b = openChunk({ path, author: "ann", relate });
  const rule = ruleNamed(b.graph, "MarkMoved", LIB);
  assert.ok(b.graph._fired.has(rule), "the rule's place in the log came back");
  const mark = b.graph._fired.get(rule);
  const toLookAt = b.graph._log.slice(mark.logPos).filter(c => c.stamp > mark.tick).length;
  assert.ok(toLookAt <= 3 && toLookAt < b.graph.contexts.length / 4,
    `${toLookAt} of ${b.graph.contexts.length} triples left to look at: only what was numbered after it last ran`);
  assert.equal(fireToQuiescence(b.graph).fires, 0);
  // And it still sees what is new after the restart.
  b.graph.addConcept("a2", ["Position"], "content");
  b.graph.addContext("UPDATES", "a2", cid("a1", "ann"));
  assert.equal(fireToQuiescence(b.graph).fires, 1);
});

test("save writes only what changed", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.save();
  assert.deepEqual(a.save(), { concepts: 0, patterns: 0, triples: 0, firings: 0 });
  a.graph.addConcept("a1", ["Position"], "content");
  a.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  assert.deepEqual(a.save(), { concepts: 1, patterns: 0, triples: 2, firings: 0 });
  await settleAndPush(a.graph, global);
  const afterPush = a.save();
  assert.equal(afterPush.triples, 3, "the two now numbered, and the one derived");
  assert.equal(afterPush.firings, 1);
});

test("a triple that gets its seq is saved again with it", async () => {
  const global = await seedGlobal(), path = fresh();
  const a = openChunk({ path, author: "ann", relate });
  a.graph.runs.add(LIB);
  await pullInto(a.graph, global);
  a.graph.addConcept("a1", ["Position"], "content");
  const t = a.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  a.save();
  assert.equal(relate._peek(path).triples.get(t.key()).seq, null);
  await settleAndPush(a.graph, global);
  a.save();
  assert.equal(relate._peek(path).triples.get(t.key()).seq, t.seq);
  assert.ok(t.seq > 0);
});

test("a chunk belongs to one client", () => {
  const path = fresh();
  openChunk({ path, author: "ann", relate });
  assert.throws(() => openChunk({ path, author: "bob", relate }), /belongs to ann/);
});

test("a failed save leaves the stored chunk as it was", async () => {
  const path = fresh(), a = openChunk({ path, author: "ann", relate });
  const before = relate._peek(path).triples.size;
  a.graph.addConcept("Thing", ["Concept"], "rule");
  a.graph.addContext("IS", "Thing", Infinity);             // a number that is no value cannot be stored
  assert.throws(() => a.save(), /must be finite/);
  assert.equal(relate._peek(path).triples.size, before);
});

test("a number in a target slot is saved as a value and comes back a number", () => {
  const path = fresh(), a = openChunk({ path, author: "ann", relate });
  a.graph.addConcept("Lamp", ["Concept"], "rule"); a.graph.addConcept("WATTS", ["Link"], "rule");
  a.graph.addContext("WATTS", "Lamp", 60);
  a.save();
  const b = openChunk({ path, author: "ann", relate });
  const w = b.graph.contexts.find(c => c.name.startsWith("WATTS#"));
  assert.equal(w.target, 60);
  assert.equal(typeof w.target, "number");
});

test("a new chunk can start from a seed graph, which must be its author's", () => {
  const seed = () => { const g = openChunk({ path: fresh(), author: "policy", relate }).graph; g.addConcept("Rule", ["Concept"], "rule"); return g; };
  const a = openChunk({ path: fresh(), author: "policy", relate, seed });
  assert.ok(a.graph.resolve("Rule"));
  assert.throws(() => openChunk({ path: fresh(), author: "ann", relate, seed }), /seed graph is policy's/);
});

test("the Relate module must be passed in", () => {
  assert.throws(() => openChunk({ path: fresh(), author: "ann" }), /pass the Relate module/);
});
