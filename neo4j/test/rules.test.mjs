import { test } from "node:test";
import assert from "node:assert/strict";
import { ruleNamed, buildStandardLibrary, addImplication, reviseImplication, isSuperseded, ruleStatement, supersede, implies, patternName, cid } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto } from "../engine/sync.mjs";
import { patternRows } from "../server/push.mjs";

const ANN = "ann@example.com", BOB = "bob@example.com", LIB = "lib@example.com";

// The library is a client too: it authors the vocabulary and the rules, and
// pushes them. Nobody else sets anything up locally.
async function seed(global) {
  const lib = buildStandardLibrary(LIB);
  for (const k of ["Position", "Moved", "Displaced"]) lib.addConcept(k, ["Concept"], "rule");
  lib.addConcept("UPDATES", ["Link"], "rule");
  lib.addConcept("p1", ["Position"], "content");
  addImplication(lib, "MarkMoved",
    [["a:Position", "UPDATES", "b:Position"]],
    [["b:Position", "IS", "Moved"]]);
  await settleAndPush(lib, global);
  return lib;
}
// A client that starts with nothing but the engine vocabulary.
async function join(global, author, { trust = [LIB] } = {}) {
  const g = buildStandardLibrary(author);
  for (const a of trust) g.runs.add(a);
  await pullInto(g, global);
  return g;
}
const p1 = cid("p1", LIB);
async function move(g, global, name, onto = p1) {
  g.addConcept(name, ["Position"], "content");
  g.addContext("UPDATES", name, onto);
  return settleAndPush(g, global);
}

test("a pattern's id is the hash of its body", () => {
  const g = buildStandardLibrary(ANN);
  const body = [["a:Concept", "IS", "b:Concept"]];
  const p = g.addPattern("first", body), q = g.addPattern("second name, same body", body);
  assert.equal(p.id, q.id, "same body, same pattern, whatever it is called");
  assert.match(p.name, /^P_[0-9a-f]{32}$/);
  assert.notEqual(p.id, g.addPattern("other", [["a:Concept", "IS", "a:Concept"]]).id);
  assert.equal(patternName(p.body), p.name);
});

test("a pattern's id does not depend on the key order of a meta object", () => {
  const g = buildStandardLibrary(ANN);
  const p = g.addPattern("x", [["a:Concept", "IS", "b:Concept", { by: "?u", seq: "n" }]]);
  const q = g.addPattern("y", [["a:Concept", "IS", "b:Concept", { seq: "n", by: "?u" }]]);
  assert.equal(p.id, q.id);
});

test("a client that starts empty pulls the world and its rules, and can play", async () => {
  const global = memoryGlobal();
  await seed(global);
  const ann = await join(global, ANN);
  assert.equal(ann.isA(p1, "Position"), true, "vocabulary and content arrived");
  const of = ann.relationship(ruleNamed(ann, "MarkMoved", LIB)).subject;
  assert.equal(ann.patterns.get(of).label, "MarkMoved_of", "the rule's body arrived");

  const r = await move(ann, global, "a1");
  assert.equal(r.fires, 1);
  assert.deepEqual(ann.authorsOf("IS", p1, "Moved"), [ANN]);
});

test("pulling a rule is not running it", async () => {
  const global = memoryGlobal();
  await seed(global);
  const bob = await join(global, BOB, { trust: [] });
  const r = await move(bob, global, "b1");
  assert.equal(r.fires, 0, "bob holds the rule but has not opted in to the library's rules");
  assert.equal(bob.holds("IS", p1, "Moved"), false);
});

test("the same rule gets the same pattern ids in every session", async () => {
  const a = await seed(memoryGlobal()), b = await seed(memoryGlobal());
  assert.deepEqual([...a.patterns.keys()].sort(), [...b.patterns.keys()].sort());
});

test("a body that does not match its id is refused, by client and by server", async () => {
  const global = memoryGlobal();
  const lib = await seed(global);
  const real = [...lib.patterns.values()][0];
  const forged = [["a:Concept", "IS", "b:Concept"]];
  const ann = buildStandardLibrary(ANN);
  assert.throws(() => ann.loadPattern(real.id, forged), /does not match/);
  assert.throws(() => patternRows(LIB, [{ id: real.id, body: forged }]), /does not match/);
  await assert.rejects(global.push(LIB, [], [], [{ id: real.id, body: forged }]), /does not match/);
});

test("a client cannot push a pattern under another author's name", async () => {
  const global = memoryGlobal();
  const lib = await seed(global);
  const real = [...lib.patterns.values()][0];
  assert.throws(() => patternRows(BOB, [{ id: real.id, body: real.body }]), /not bob@example.com's/);
  await assert.rejects(global.push(BOB, [], [], [{ id: real.id, body: real.body }]), /not bob@example.com's/);
});

test("revising a rule supersedes it without changing it", async () => {
  const global = memoryGlobal();
  const lib = await seed(global);
  const ann = await join(global, ANN);
  await move(ann, global, "a1");                       // under the first version
  const oldRule = ruleNamed(lib, "MarkMoved", LIB);
  const oldPatterns = [...lib.patterns.keys()];

  const next = reviseImplication(lib, "MarkMoved",
    [["a:Position", "UPDATES", "b:Position"]],
    [["b:Position", "IS", "Displaced"]]);
  await settleAndPush(lib, global);

  // The old rule and its patterns are all still there, untouched.
  assert.ok(lib.relationship(oldRule), "the old statement is still held");
  for (const id of oldPatterns) assert.ok(lib.patterns.has(id));
  assert.equal(isSuperseded(lib, oldRule), true);
  assert.equal(isSuperseded(lib, next.id), false);

  await pullInto(ann, global);
  const r = await move(ann, global, "a2", cid("a1", ANN));
  assert.equal(ann.holds("IS", cid("a1", ANN), "Displaced"), true, "the new version fired");
  assert.equal(ann.holds("IS", cid("a1", ANN), "Moved"), false, "the old version did not");
  assert.equal(r.settled, true);

  // What the old version derived still stands, and still says which rule made it.
  const earlier = ann.contextsFrom(p1, "IS").find(c => c.target === cid("Moved", LIB));
  assert.equal((await global.firing(earlier.firing)).rule, oldRule);
  const later = ann.contextsFrom(cid("a1", ANN), "IS").find(c => c.target === cid("Displaced", LIB));
  assert.equal((await global.firing(later.firing)).rule, next.id);
});

test("only a rule's own author can supersede it", async () => {
  const global = memoryGlobal();
  await seed(global);
  const bob = await join(global, BOB);
  // Bob claims to supersede the library's rule with one that does nothing useful.
  reviseImplication(bob, cid("MarkMoved", LIB),
    [["a:Position", "UPDATES", "b:Position"]],
    [["a:Position", "IS", "Displaced"]]);
  await settleAndPush(bob, global);

  const ann = await join(global, ANN);
  const libs = ruleStatement(ann, cid("MarkMoved", LIB));
  const claim = ann.contextsTo(libs, "SUPERSEDES")[0];
  assert.equal(claim.author, BOB, "bob's claim is in the graph, said of the library's implies statement");
  assert.equal(isSuperseded(ann, cid("MarkMoved", LIB)), false, "and it does not stop the rule");
  await move(ann, global, "a1");
  assert.equal(ann.holds("IS", p1, "Moved"), true, "the library's rule still fires");
  assert.equal(ann.holds("IS", cid("a1", ANN), "Displaced"), false, "bob's does not: ann does not run his rules");
});

test("revising twice keeps a clean name and a chain", async () => {
  const lib = await seed(memoryGlobal());
  const v2 = reviseImplication(lib, "MarkMoved", [["a:Position", "UPDATES", "b:Position"]], [["b:Position", "IS", "Displaced"]]);
  const v3 = reviseImplication(lib, v2.id, [["a:Position", "UPDATES", "b:Position"]], [["a:Position", "IS", "Displaced"]]);
  assert.equal(v3.name, "MarkMoved", "a rule keeps its label through every revision");
  assert.equal(ruleNamed(lib, "MarkMoved"), v3.id, "and asked for by label, it is the one that stands");
  assert.equal(isSuperseded(lib, v2.id), true);
  assert.equal(isSuperseded(lib, v3.id), false);
});

test("opting in to an author's rules makes their vocabulary the default", async () => {
  const global = memoryGlobal();
  await seed(global);
  // A second library with the same names.
  const other = buildStandardLibrary("other@example.com");
  other.addConcept("Position", ["Concept"], "rule");
  await settleAndPush(other, global);

  const ann = await join(global, ANN);                       // trusts LIB
  assert.equal(ann.resolve("Position"), cid("Position", LIB));
  const dan = await join(global, "dan@example.com", { trust: [] });
  assert.throws(() => dan.resolve("Position"), /ambiguous/);
  assert.equal(dan.resolve(cid("Position", LIB)), cid("Position", LIB));
});

test("superseding is said of the implies statement, and a rule with no name can be superseded", async () => {
  const lib = await seed(memoryGlobal());
  const was = ruleStatement(lib, cid("MarkMoved", LIB));
  const v2 = reviseImplication(lib, "MarkMoved", [["a:Position", "UPDATES", "b:Position"]], [["b:Position", "IS", "Displaced"]]);
  const now = ruleStatement(lib, v2.id);
  assert.equal(lib.relationship(was).name, cid("implies", "salt"));
  assert.equal(lib.holds("supersedes", now, was), true, "the new statement supersedes the old statement");
  assert.equal(lib.concepts.has(cid("MarkMoved", LIB)), false, "there is no concept for the name: nothing joins a name to a rule");
  assert.equal(isSuperseded(lib, was), true);
  // Two rules with no names: one pattern implies another, and a later statement supersedes it.
  const p = lib.addPattern("P", [["a:Position", "UPDATES", "b:Position"]]), q = lib.addPattern("Q", [["a:Position", "IS", "Stale"]]);
  const r = lib.addPattern("R", [["b:Position", "IS", "Fresh"]]);
  const first = lib.relationshipOf(implies(lib, p.id, q.id)), second = lib.relationshipOf(implies(lib, p.id, r.id));
  assert.equal(isSuperseded(lib, first), false);
  supersede(lib, second, first);
  assert.equal(isSuperseded(lib, first), true);
  assert.equal(isSuperseded(lib, second), false);
  assert.throws(() => supersede(lib, first, first), /itself/);
});

test("a pattern writes that two things differ as a distinction between two placeholders", async () => {
  const { settle } = await import("../engine/neosalt.mjs");
  const { translate } = await import("../engine/cypher-rules.mjs");
  const run = (extra) => {
    const g = buildStandardLibrary("ann");
    for (const k of ["Player", "Friend"]) g.addConcept(k);
    g.addConcept("x", ["Player", "Friend"]); g.addConcept("y", ["Friend"]);
    g.addContext("KNOWS", "x", "x"); g.addContext("KNOWS", "x", "y");
    addImplication(g, "R", [["a:Player", "KNOWS", "b:Friend"], ...extra], [["a:Player", "MET", "b:Friend"]]);
    settle(g);
    return [g.holds("MET", "x", "y"), g.holds("MET", "x", "x")];
  };
  assert.deepEqual(run([]), [true, true], "two placeholders may be one thing");
  assert.deepEqual(run([["a:Player", "isn't", "b:Friend"]]), [true, false], "the distinction keeps them apart, with nobody asserting it of each pair");
  assert.deepEqual(run([["NEQ", "a", "b"]]), [true, false], "the older way of writing it still works");
  const cy = translate("R", [["a:Player", "KNOWS", "b:Friend"], ["a:Player", "isn't", "b:Friend"]], [["a:Player", "MET", "b:Friend"]]).match;
  assert.match(cy, /a <> b/, "and it is the same test in Cypher");
  const bare = translate("R", [["a:Player", "KNOWS", "b:Friend"]], [["a:Player", "MET", "b:Friend"]]).match;
  assert.doesNotMatch(bare, /a <> b/, "where, between two kinds, it has to be said");
});
