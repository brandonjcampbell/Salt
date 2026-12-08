import { extend } from "../engine/formalism.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStandardLibrary, addImplication, fireToQuiescence, matchBody, resolveBody, cid, RELATIONSHIP } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto } from "../engine/sync.mjs";

const LIB = "lib";
function world(author) {
  const g = buildStandardLibrary(author);
  g.runs.add(LIB);
  for (const k of ["Player", "Keeper", "Doubt"]) g.addConcept(k, ["Concept"], "rule", LIB);
  for (const k of ["FEELS", "DOUBTS", "DOUBT_OF", "RAISED_BY"]) g.addConcept(k, ["Link"], "rule", LIB);
  for (const k of ["L3", "L5", "L7"]) g.addConcept(k, ["Player"], "content", LIB);
  g.addConcept("Opus", ["Keeper"], "content", LIB);
  // the library extends the formalism: FEELS is a verb, and what it leaves behind is a feeling
  extend(g, ["FEELS specifies is", "FEELS implies feeling", "feeling is relation", "feeling specifies existence"], LIB);
  return g;
}
const m = (g, body) => matchBody(g, resolveBody(g, body, LIB));
const nm = (id) => id.split("#")[0];

test("every triple is a relationship: what it is of and what it is to are answered, what it is comes from its verb's noun, and nothing is stored to say so", () => {
  const g = world("ann");
  const before = g.contexts.length;
  const t = g.addContext("FEELS", "L3", "L5", "content");
  const r = g.relationshipOf(t);
  assert.equal(g.contexts.length, before + 1, "one triple was said, and one is held");
  assert.ok(g.isA(r, RELATIONSHIP));
  assert.ok(!g.isA(cid("L3", LIB), RELATIONSHIP));
  assert.equal(nm(g.contextsFrom(r, "OF")[0].target), "L3");
  assert.equal(g.isA(r, "feeling"), true, "a statement made with FEELS is a feeling");
  assert.equal(g.contextsFrom(r, "LINK").length, 0, "there is no LINK: a statement is asked for by what it is");
  assert.equal(nm(g.contextsFrom(r, "TO")[0].target), "L5");
  const found = m(g, [["r:feeling", "OF", "a:Player"], ["r:feeling", "TO", "b:Player"]]);
  assert.equal(found.length, 1);
  assert.equal(found[0].r, r);
  assert.equal(m(g, [["r:Relationship", "TO", "L7"]]).length, 0);
});

test("the same statement by two authors is two relationships, and each client gives a statement the same id", () => {
  const ann = world("ann"), bob = world("bob");
  const a = ann.addContext("FEELS", "L3", "L5", "content"), b = bob.addContext("FEELS", "L3", "L5", "content");
  assert.notEqual(ann.relationshipOf(a), bob.relationshipOf(b));
  const again = world("ann");
  assert.equal(again.relationshipOf(again.addContext("FEELS", "L3", "L5", "content")), ann.relationshipOf(a));
});

test("a triple can be said of a triple, and an implication over relationships rests on the triple itself", () => {
  const g = world("ann");
  addImplication(g, "DoubtRaised",
    [["k:Keeper", "DOUBTS", "r:feeling"], ["r:feeling", "OF", "a:Player"]],
    [["MINT", "d:Doubt"], ["d:Doubt", "DOUBT_OF", "a:Player"], ["d:Doubt", "RAISED_BY", "k:Keeper"]], LIB);
  const t = g.addContext("FEELS", "L3", "L5", "content");
  fireToQuiescence(g);
  assert.equal(m(g, [["d:Doubt", "DOUBT_OF", "a:Player"]]).length, 0, "nothing is doubted yet");
  g.addContext("DOUBTS", "Opus", g.relationshipOf(t), "content");
  fireToQuiescence(g);
  const d = m(g, [["d:Doubt", "DOUBT_OF", "a:Player"], ["d:Doubt", "RAISED_BY", "k:Keeper"]]);
  assert.equal(d.length, 1);
  assert.equal(nm(d[0].a), "L3");
  const made = g.contexts.find(c => nm(c.name) === "DOUBT_OF");
  const premises = g.firings.find(f => f.id === made.firing)?.premises ?? [];
  assert.ok(premises.includes(t.key()), "the doubt rests on the feeling that was doubted, as a stored triple");
  fireToQuiescence(g);
  assert.equal(m(g, [["d:Doubt", "DOUBT_OF", "a:Player"]]).length, 1, "and is raised once");
});

test("the doubt is raised whichever is said first, the triple or the triple about it", () => {
  const g = world("ann");
  addImplication(g, "DoubtRaised",
    [["k:Keeper", "DOUBTS", "r:Relationship"], ["r:Relationship", "TO", "b:Player"]],
    [["MINT", "d:Doubt"], ["d:Doubt", "DOUBT_OF", "b:Player"]], LIB);
  const other = world("ann");
  const id = other.relationshipOf(other.addContext("FEELS", "L3", "L5", "content"));
  g.addContext("DOUBTS", "Opus", id, "content");
  fireToQuiescence(g);
  assert.equal(m(g, [["d:Doubt", "DOUBT_OF", "b:Player"]]).length, 0, "the relationship is not here yet");
  g.addContext("FEELS", "L3", "L5", "content");
  fireToQuiescence(g);
  assert.equal(m(g, [["d:Doubt", "DOUBT_OF", "b:Player"]]).length, 1);
});

test("a triple about a relationship crosses to another client and means the same there", async () => {
  const global = memoryGlobal();
  const ann = world("ann"), bob = world("bob");
  const t = ann.addContext("FEELS", "L3", "L5", "content");
  ann.addContext("DOUBTS", "Opus", ann.relationshipOf(t), "content");
  await settleAndPush(ann, global); await pullInto(bob, global);
  const found = m(bob, [["k:Keeper", "DOUBTS", "r:Relationship"], ["r:Relationship", "OF", "a:Player"], ["r:Relationship", "TO", "b:Player"]]);
  assert.equal(found.length, 1);
  assert.deepEqual([nm(found[0].a), nm(found[0].b)], ["L3", "L5"]);
});

test("a relationship is a link, a link is a concept: each is the one before with something more said", () => {
  const g = world("ann");
  const r = g.relationshipOf(g.addContext("FEELS", "L3", "L5", "content"));
  assert.ok(g.isA("Relationship", "Link") && g.isA("Link", "Concept") && g.isA("Relationship", "Concept"));
  assert.ok(g.isA(r, "Relationship") && g.isA(r, "Link") && g.isA(r, "Concept"), "so every triple is a link, and a concept");
  assert.ok(!g.isA(r, "Player") && !g.isA("L3", "Link"));
  assert.ok(g.isA("FEELS", "Link") && !g.isA("FEELS", "Relationship"), "a link on its own has no ends named");
  assert.equal(m(g, [["k:Keeper", "DOUBTS", "x:Link"]]).length, 0);
  g.addContext("DOUBTS", "Opus", r, "content");
  assert.equal(m(g, [["k:Keeper", "DOUBTS", "x:Link"]]).length, 1, "a pattern that asks for a link is met by a triple");
});

test("a statement is its own assertion: said twice by one author it is one statement, and what it was said for is said of the statement", async () => {
  const g = world("ann");
  g.addConcept("TOLD", ["Link"], "rule", LIB); g.addConcept("Day", ["Concept"], "rule", LIB); g.addConcept("Mon", ["Day"], "content", LIB); g.addConcept("Tue", ["Day"], "content", LIB);
  const first = g.addContext("FEELS", "L3", "L5", "content");
  assert.equal(g.addContext("FEELS", "L3", "L5", "content"), null, "said again, it is the same statement");
  assert.equal(g.contexts.filter(c => nm(c.name) === "FEELS").length, 1);
  assert.equal(typeof g.say, "undefined", "there is no separate record of an act of saying");
  const r = g.relationshipOf(first);
  const { assertionOf, coin } = await import("../engine/formalism.mjs");
  assert.equal(assertionOf(g, first).of, "ann", "the statement is the assertion, and its author is the statement's author");
  const other = g.addContext("DOUBTS", "Opus", r, "content");
  assert.equal(assertionOf(g, other), null, "a statement made with a word nobody has said is a verb has no product");
  g.addContext("TOLD", r, "Mon", "content"); g.addContext("TOLD", r, "Tue", "content");
  const told = m(g, [["r:feeling", "TOLD", "d:Day"]]);
  assert.deepEqual(told.map(b => nm(b.d)).sort(), ["Mon", "Tue"]);
});
