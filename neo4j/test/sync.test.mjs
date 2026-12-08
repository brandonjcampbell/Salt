import { test } from "node:test";
import assert from "node:assert/strict";
import { ruleNamed, buildStandardLibrary, addImplication, cid } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto, unpushed } from "../engine/sync.mjs";

const ANN = "ann@example.com", BOB = "bob@example.com", LIB = "lib@example.com";

// Vocabulary and rules every client starts with.
function client(author) {
  const g = buildStandardLibrary(author);
  g.runs.add(LIB);
  for (const k of ["Position", "Moved", "Head"]) g.addConcept(k, ["Concept"], "rule", LIB);
  g.addConcept("UPDATES", ["Link"], "rule", LIB);
  g.addConcept("p1", ["Position"], "content", LIB);
  addImplication(g, "MarkMoved",
    [["a:Position", "UPDATES", "b:Position"]],
    [["b:Position", "IS", "Moved"]], LIB);
  return g;
}
const p1 = cid("p1", LIB);

test("a client settles, pushes, and gets its triples back numbered", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  const r = await settleAndPush(ann, global);
  assert.equal(r.settled, true);
  assert.equal(unpushed(ann).length, 0);
  assert.equal(ann.asOf, await global.head());
  const seqs = ann.contexts.filter(c => c.author === ANN).map(c => c.seq).sort((x, y) => x - y);
  assert.deepEqual(seqs, seqs.map((_, i) => i + 1), "contiguous from 1");
});

test("another client pulls it and does not derive it again", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  await settleAndPush(ann, global);

  await pullInto(bob, global);
  assert.equal(bob.asOf, ann.asOf);
  assert.deepEqual(bob.authorsOf("IS", p1, "Moved"), [ANN]);
  const r = await settleAndPush(bob, global);
  assert.equal(r.fires, 0);
  assert.equal(r.pushed, 0);
  assert.equal(await global.head(), ann.asOf, "bob added nothing to the global graph");
});

test("a pulled instance keeps its type", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  await settleAndPush(ann, global);
  await pullInto(bob, global);
  assert.equal(bob.isA(cid("a1", ANN), "Position"), true);
  assert.equal(bob.concepts.get(cid("a1", ANN)).author, ANN);
});

test("a firing records its rule, its T and its premises", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  await settleAndPush(ann, global);
  const T = ann.asOf;

  // Bob has seen Ann's work as of T, then moves.
  await pullInto(bob, global);
  bob.addConcept("b1", ["Position"], "content");
  bob.addContext("UPDATES", "b1", cid("a1", ANN));
  await settleAndPush(bob, global);

  const derived = bob.contexts.find(c => c.author === BOB && c.firing);
  const firing = await global.firing(derived.firing);
  assert.match(firing.id, /^[0-9a-f]{64}$/, "a content id, not a local counter");
  assert.equal(derived.firing, firing.id);
  assert.deepEqual((await global.premises(firing.id)).map(t => t.seq), [bob.asOf - 1]);
  assert.equal(firing.rule, ruleNamed(bob, "MarkMoved", LIB));
  assert.equal(firing.author, BOB);
  assert.equal(firing.asOf, T);
  assert.deepEqual(firing.premises, [`${BOB}|${cid("UPDATES", LIB)}|${cid("b1", BOB)}|${cid("a1", ANN)}`]);
});

test("two clients moving from the same head make a fork, not a conflict", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  // Both start from the same T and each adds a successor to p1.
  ann.addConcept("next", ["Position"], "content");
  ann.addContext("UPDATES", "next", p1);
  bob.addConcept("next", ["Position"], "content");
  bob.addContext("UPDATES", "next", p1);
  await settleAndPush(ann, global);
  await settleAndPush(bob, global);
  await pullInto(ann, global);

  for (const g of [ann, bob]) {
    const successors = g.contextsTo(p1, "UPDATES").map(c => c.subject).sort();
    assert.deepEqual(successors, [cid("next", ANN), cid("next", BOB)].sort());
  }
  assert.equal(ann.asOf, bob.asOf);
  assert.equal(ann.asOf, await global.head());
});

test("a retried push adds nothing", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  await settleAndPush(ann, global);
  const before = await global.head();
  const again = await global.push(ANN, ann.contexts.filter(c => c.author === ANN)
    .map(c => ({ pred: c.name, subject: c.subject, target: c.target })));
  assert.equal(again.head, null);
  assert.equal(await global.head(), before);
});

test("a run that halts on a budget pushes nothing", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  addImplication(ann, "Runaway",
    [["a:Position", "IS", "Position"], ["NOT", "n:Position", "UPDATES", "a:Position"]],
    [["MINT", "n:Position"], ["n:Position", "UPDATES", "a:Position"]], LIB);
  const r = await settleAndPush(ann, global, { maxPasses: 3 });
  assert.equal(r.settled, false);
  assert.equal(r.pushed, 0);
  assert.equal(await global.head(), 0);
});

test("the same firing gets the same id in a new session", async () => {
  const run = async () => {
    const global = memoryGlobal(), ann = client(ANN);
    ann.addConcept("a1", ["Position"], "content");
    ann.addContext("UPDATES", "a1", p1);
    await settleAndPush(ann, global);
    return ann.contexts.find(c => c.firing).firing;
  };
  assert.equal(await run(), await run());
});

test("pushed triples come back with a datestamp", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  ann.addConcept("a1", ["Position"], "content");
  ann.addContext("UPDATES", "a1", p1);
  assert.equal(ann.contexts.find(c => c.author === ANN).at, null, "none before the push");
  await settleAndPush(ann, global);
  for (const c of ann.contexts.filter(c => c.author === ANN)) assert.ok(!Number.isNaN(Date.parse(c.at)));
});
