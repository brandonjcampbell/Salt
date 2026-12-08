import { test } from "node:test";
import assert from "node:assert/strict";
import { runnerOf,
  buildStandardLibrary, addImplication, fireToQuiescence, matchBody, resolveBody, cid, ENGINE_AUTHOR,
} from "../engine/neosalt.mjs";

const ANN = "ann@example.com";
const BOB = "bob@example.com";
const BUNDLE = "bundle@example.com";

// A small shared vocabulary, authored by a bundle.
function world(author) {
  const g = buildStandardLibrary(author);
  g.runs.add(BUNDLE);   // this client runs the bundle's rules
  g.addConcept("Position", ["Concept"], "rule", BUNDLE);
  g.addConcept("Piece", ["Concept"], "rule", BUNDLE);
  g.addConcept("Moved", ["Concept"], "rule", BUNDLE);
  g.addConcept("UPDATES", ["Link"], "rule", BUNDLE);
  g.addConcept("AT", ["Link"], "rule", BUNDLE);
  return g;
}

test("author is part of triple identity", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  g.addConcept("p2", ["Position"], "content", BUNDLE);
  const a = g.addContext("UPDATES", "p2", "p1", "content", ANN);
  const b = g.addContext("UPDATES", "p2", "p1", "content", BOB);
  const again = g.addContext("UPDATES", "p2", "p1", "content", ANN);
  assert.ok(a && b, "two authors make two triples");
  assert.notEqual(a.key(), b.key());
  assert.equal(a.spo(), b.spo());
  assert.equal(again, null, "the same author asserting it twice is one triple");
  assert.deepEqual(g.authorsOf("UPDATES", "p2", "p1").sort(), [ANN, BOB]);
});

test("author is part of node identity", () => {
  const g = world(ANN);
  const a = g.addConcept("Dragon", ["Piece"], "content", ANN);
  const b = g.addConcept("Dragon", ["Piece"], "content", BOB);
  assert.notEqual(a.id, b.id);
  assert.equal(a.id, cid("Dragon", ANN));
  assert.equal(g.resolve("Dragon"), a.id, "an ambiguous name resolves to the graph author's own");
  assert.equal(g.resolve("Dragon", BOB), b.id, "or to the preferred author's");
});

test("an ambiguous name with no preferred owner must be qualified", () => {
  const g = world(ANN);
  g.addConcept("Dragon", ["Piece"], "content", BOB);
  g.addConcept("Dragon", ["Piece"], "content", "carol@example.com");
  assert.throws(() => g.resolve("Dragon"), /ambiguous/);
  assert.equal(g.resolve(cid("Dragon", BOB)), cid("Dragon", BOB));
});

test("engine vocabulary is authored by the engine, not the client", () => {
  const g = world(ANN);
  assert.equal(g.resolve("IS"), cid("IS", ENGINE_AUTHOR));
  assert.equal(g.concepts.get(cid("Implication", ENGINE_AUTHOR)).author, ENGINE_AUTHOR);
});

test("a rule's output is authored by the client that fired it", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  g.addConcept("p2", ["Position"], "content", BUNDLE);
  g.addContext("UPDATES", "p2", "p1", "content", BOB);
  addImplication(g, "MarkMoved",
    [["a:Position", "UPDATES", "b:Position"]],
    [["b:Position", "IS", "Moved"]], BUNDLE);
  const r = fireToQuiescence(g);
  assert.equal(r.settled, true);
  assert.deepEqual(g.authorsOf("IS", cid("p1", BUNDLE), "Moved"), [ANN]);
});

test("a fact asserted by two authors is one row to a rule", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  g.addConcept("p2", ["Position"], "content", BUNDLE);
  g.addContext("UPDATES", "p2", "p1", "content", ANN);
  g.addContext("UPDATES", "p2", "p1", "content", BOB);
  const body = resolveBody(g, [["a:Position", "UPDATES", "b:Position"]], BUNDLE);
  assert.equal(g.contextsNamed("UPDATES").length, 2, "two triples in the graph");
  assert.equal(matchBody(g, body).length, 1, "one match");
});

test("a rule does not re-derive what already holds under another author", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  g.addConcept("p2", ["Position"], "content", BUNDLE);
  g.addContext("UPDATES", "p2", "p1", "content", BOB);
  g.addContext("IS", cid("p1", BUNDLE), "Moved", "runtime", BOB);
  addImplication(g, "MarkMoved",
    [["a:Position", "UPDATES", "b:Position"]],
    [["b:Position", "IS", "Moved"]], BUNDLE);
  const r = fireToQuiescence(g);
  assert.equal(r.fires, 0);
  assert.deepEqual(g.authorsOf("IS", cid("p1", BUNDLE), "Moved"), [BOB]);
});

test("two clients minting the same name make two nodes", () => {
  const run = (who) => {
    const g = world(who);
    g.addConcept("p1", ["Position"], "content", BUNDLE);
    addImplication(g, "Spawn",
      [["a:Position", "IS", "Position"], ["NOT", "x:Piece", "AT", "a:Position"]],
      [["MINT", "x:Piece"], ["x:Piece", "AT", "a:Position"]], BUNDLE);
    fireToQuiescence(g);
    return g.conceptsOfType("Piece").map(c => c.id);
  };
  const ann = run(ANN), bob = run(BOB);
  assert.deepEqual(ann, [cid("Piece1", runnerOf(ANN))]);
  assert.deepEqual(bob, [cid("Piece1", runnerOf(BOB))]);
});

test("NOT filters a match", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  g.addConcept("p2", ["Position"], "content", BUNDLE);
  g.addConcept("Head", ["Concept"], "rule", BUNDLE);
  g.addContext("UPDATES", "p2", "p1", "content", ANN);
  addImplication(g, "MarkHead",
    [["a:Position", "IS", "Position"], ["NOT", "s:Position", "UPDATES", "a:Position"]],
    [["a:Position", "IS", "Head"]], BUNDLE);
  fireToQuiescence(g);
  assert.equal(g.holds("IS", cid("p2", BUNDLE), "Head"), true);
  assert.equal(g.holds("IS", cid("p1", BUNDLE), "Head"), false);
});

test("a budget halt is not settled", () => {
  const g = world(ANN);
  g.addConcept("p1", ["Position"], "content", BUNDLE);
  // Every Position spawns another: never reaches a fixpoint.
  addImplication(g, "Runaway",
    [["a:Position", "IS", "Position"], ["NOT", "n:Position", "UPDATES", "a:Position"]],
    [["MINT", "n:Position"], ["n:Position", "UPDATES", "a:Position"]], BUNDLE);
  const r = fireToQuiescence(g, { maxPasses: 3 });
  assert.equal(r.settled, false);
  assert.match(r.halted, /pass limit|concept budget/);
});
