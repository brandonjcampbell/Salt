import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStandardLibrary, addImplication, fireToQuiescence, matchBody, resolveBody, cid } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto } from "../engine/sync.mjs";

const ANN = "ann", BOB = "bob", LIB = "lib";

// Vocabulary and rules belong to a library that every client runs rules for.
function world(author = ANN) {
  const g = buildStandardLibrary(author);
  g.runs.add(LIB);
  g.addConcept("Node", ["Concept"], "rule", LIB);
  for (const k of ["EDGE", "HOP", "CUT", "FIRST"]) g.addConcept(k, ["Link"], "rule", LIB);
  for (let i = 0; i < 10; i++) g.addConcept(`n${i}`, ["Node"], "content", LIB);
  return g;
}
const hops = (g) => g.contextsNamed("HOP").map(c => `${c.subject}>${c.target}`).sort();
// A small fixed-seed generator, so a failure can be reproduced.
function rng(seed) { let x = seed; return () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; }

test("firing after every change derives exactly what firing once at the end does", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const rule = (g) => addImplication(g, "TwoHops",
      [["a:Node", "EDGE", "b:Node"], ["b:Node", "EDGE", "c:Node"], ["NOT", "a:Node", "CUT", "c:Node"]],
      [["a:Node", "HOP", "c:Node"]], LIB);
    const stepwise = world(), atOnce = world(), rand = rng(seed), facts = [];
    rule(stepwise);
    for (let i = 0; i < 80; i++) {
      const a = `n${Math.floor(rand() * 10)}`, b = `n${Math.floor(rand() * 10)}`;
      if (a === b) continue;
      // Cuts only ever arrive before the links they would block, so the
      // order of firing cannot change the answer.
      const pred = i < 15 ? "CUT" : "EDGE";
      facts.push([pred, a, b]);
      stepwise.addContext(pred, a, b);
      assert.equal(fireToQuiescence(stepwise).settled, true);
    }
    for (const [p, a, b] of facts) atOnce.addContext(p, a, b);
    rule(atOnce);
    fireToQuiescence(atOnce);
    assert.ok(hops(atOnce).length > 0, "the scenario derives something");
    assert.deepEqual(hops(stepwise), hops(atOnce), `seed ${seed}`);
  }
});

test("a rule added later still sees everything that came before it", () => {
  const g = world();
  g.addContext("EDGE", "n0", "n1"); g.addContext("EDGE", "n1", "n2");
  fireToQuiescence(g);                      // no rules yet
  addImplication(g, "TwoHops",
    [["a:Node", "EDGE", "b:Node"], ["b:Node", "EDGE", "c:Node"]],
    [["a:Node", "HOP", "c:Node"]], LIB);
  fireToQuiescence(g);
  assert.deepEqual(hops(g), [`${cid("n0", LIB)}>${cid("n2", LIB)}`]);
});

test("a second run with nothing new does no matching work and fires nothing", () => {
  const g = world();
  addImplication(g, "TwoHops",
    [["a:Node", "EDGE", "b:Node"], ["b:Node", "EDGE", "c:Node"]],
    [["a:Node", "HOP", "c:Node"]], LIB);
  g.addContext("EDGE", "n0", "n1"); g.addContext("EDGE", "n1", "n2");
  assert.equal(fireToQuiescence(g).fires, 1);
  const again = fireToQuiescence(g);
  assert.equal(again.fires, 0);
  assert.equal(again.passes, 1);
});

test("a triple getting its seq counts as new to a rule that asks for seq", async () => {
  const global = memoryGlobal(), g = world();
  addImplication(g, "MarkNumbered",
    [["a:Node", "EDGE", "b:Node", { seq: "n" }]],
    [["a:Node", "FIRST", "b:Node"]], LIB);
  g.addContext("EDGE", "n0", "n1");
  assert.equal(fireToQuiescence(g).fires, 0, "not numbered yet, so no match");
  await settleAndPush(g, global);           // pushed, pulled back numbered
  assert.equal(fireToQuiescence(g).fires, 1, "the same triple, now numbered, is seen");
});

test("before and after compare a triple's seq with a bound number", async () => {
  const global = memoryGlobal(), g = world();
  g.addContext("EDGE", "n0", "n1"); await settleAndPush(g, global);   // seq low
  g.addContext("CUT", "n0", "n1");  await settleAndPush(g, global);   // seq higher
  g.addContext("EDGE", "n2", "n3"); await settleAndPush(g, global);   // seq highest
  const m = (body) => matchBody(g, resolveBody(g, body, LIB));
  const cutSeq = g.contextsNamed("CUT")[0].seq;
  // Links with no cut before them / after them.
  const noCutBefore = m([["a:Node", "EDGE", "b:Node", { seq: "s" }], ["NOT", "x:Node", "CUT", "y:Node", { before: "s" }]]);
  const noCutAfter  = m([["a:Node", "EDGE", "b:Node", { seq: "s" }], ["NOT", "x:Node", "CUT", "y:Node", { after: "s" }]]);
  assert.deepEqual(noCutBefore.map(r => r.a), [cid("n0", LIB)]);
  assert.deepEqual(noCutAfter.map(r => r.a), [cid("n2", LIB)]);
  assert.equal(m([["a:Node", "EDGE", "b:Node", { after: cutSeq }]]).length, 1, "a number works as well as a variable");
});

test("an unnumbered triple counts as after everything", async () => {
  const global = memoryGlobal(), g = world();
  g.addContext("EDGE", "n0", "n1"); await settleAndPush(g, global);
  g.addContext("CUT", "n0", "n1");                                     // local, no seq yet
  const m = (body) => matchBody(g, resolveBody(g, body, LIB));
  assert.equal(m([["a:Node", "EDGE", "b:Node", { seq: "s" }], ["NOT", "x:Node", "CUT", "y:Node", { after: "s" }]]).length, 0);
  assert.equal(m([["a:Node", "EDGE", "b:Node", { seq: "s" }], ["NOT", "x:Node", "CUT", "y:Node", { before: "s" }]]).length, 1);
});

test("pulled triples are new to the rules of the client that pulled them", async () => {
  const global = memoryGlobal(), ann = world(ANN), bob = world(BOB);
  addImplication(bob, "TwoHops",
    [["a:Node", "EDGE", "b:Node"], ["b:Node", "EDGE", "c:Node"]],
    [["a:Node", "HOP", "c:Node"]], LIB);
  fireToQuiescence(bob);
  ann.addContext("EDGE", "n0", "n1"); ann.addContext("EDGE", "n1", "n2");
  await settleAndPush(ann, global);
  await pullInto(bob, global);
  assert.equal(fireToQuiescence(bob).fires, 1);
});
