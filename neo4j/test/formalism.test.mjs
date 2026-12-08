// The formalism of 29 November 2026: fifty-six lines, read by a grammar, published by the engine in every graph,
// and answered from the graph.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStandardLibrary, addImplication, settle, cid, ENGINE_AUTHOR } from "../engine/neosalt.mjs";
import * as F from "../engine/formalism.mjs";

const BRANDON = "brandon@example.com", OPUS = "opus@example.com";
const fresh = (who = BRANDON, opts) => buildStandardLibrary(who, opts);
const names = (ids) => ids.map(i => i.split("#")[0]).sort();

test("the formalism is fifty-six lines: forty-six in the core, ten in the assertion package", () => {
  assert.equal(F.SPEC.length, 56);
  assert.equal(F.SPEC.filter(l => l.part === "core").length, 46);
  assert.equal(F.SPEC.filter(l => l.part === "assertion").length, 10);
  assert.equal(F.SPEC[0].text, "is is is");
  assert.equal(F.SPEC[32].text, "pattern specifies scope");
  assert.equal(F.SPEC[42].text, "author is concept");
  assert.equal(F.SPEC[51].text, "assert implies assertion");
  assert.equal(F.SPEC[52].text, "supersedes specifies is", "supersession is numbered last, so no earlier line moved");
  assert.equal(F.SPEC[55].text, "supersedes implies supersession");
  assert.deepEqual(F.PACKAGES.map(p => p.lines.length), [7, 2, 5, 10, 2, 6, 10, 10, 4]);
});

test("the grammar reads every line one way: 47 plain, 8 naming an end, 1 pair", () => {
  const shapes = { plain: 0, end: 0, pair: 0 }, verbs = {};
  for (const l of F.SPEC) { const s = F.parseStatement(l.text); shapes[s.shape]++; verbs[s.verb] = (verbs[s.verb] || 0) + 1; }
  assert.deepEqual(shapes, { plain: 47, end: 8, pair: 1 });
  assert.deepEqual(verbs, { "is": 28, "specifies": 17, "implies": 9, "isn't": 2 });
  assert.deepEqual(F.parseStatement("is is is"), { shape: "plain", subject: "is", verb: "is", object: "is" });
  assert.deepEqual(F.parseStatement("relation is of concept"), { shape: "end", subject: "relation", verb: "is", end: "of", object: "concept" });
  assert.deepEqual(F.parseStatement("bond is concept concept"), { shape: "pair", subject: "bond", verb: "is", object: "concept", second: "concept" });
  assert.equal(F.parseStatement("of is bond").shape, "plain", "three words: of is a name here");
  for (const l of F.SPEC.filter(l => F.parseStatement(l.text).shape === "end")) assert.equal(F.parseStatement(l.text).verb, "is", l.text);
});

test("the grammar's names and verbs are open, and it has no fifth word", () => {
  assert.deepEqual(F.parseStatement("trip includes refund"), { shape: "plain", subject: "trip", verb: "includes", object: "refund" });
  assert.equal(F.parseStatement("claim1 claim_under bereavement_fare").verb, "claim_under");
  assert.throws(() => F.parseStatement("implication of implies implication to"), /three or four words/);
  assert.throws(() => F.parseStatement("refund isn't"), /three or four words/);
});

test("every line is read, held by the engine, and printed back as it was", () => {
  const g = fresh();
  assert.deepEqual(F.missingLines(g), []);
  for (const line of F.SPEC) assert.equal(F.heldLine(g, line), line.text, `line ${line.n}`);
});

test("a line uses only the formalism's own words, and every word is used", () => {
  const used = new Set(F.SPEC.flatMap(l => l.text.split(" ")));
  for (const w of used) assert.ok(w in F.WORDS, w);
  for (const w of Object.keys(F.WORDS)) assert.ok(used.has(w), w);
  assert.equal(used.size, 26);
  for (const gone of ["misses", "absence", "excludes", "exclusion", "nonexistence"]) assert.equal(used.has(gone), false, gone);
});

test("the core alone never mentions an author", () => {
  const g = fresh(BRANDON, { assertion: false });
  assert.deepEqual(F.missingLines(g, { assertion: false }), []);
  assert.equal(g.formalism.published.length, 46);
  for (const w of ["author", "assert"]) assert.equal(g.concepts.has(cid(w, ENGINE_AUTHOR)), false, w);
  for (const l of F.SPEC.filter(l => l.part === "core")) assert.ok(!/\b(author|assert|assertion)\b/.test(l.text), l.text);
});

test("a verb is is, isn't, or a word that narrows is; assert is not one, and an author may coin one", () => {
  const g = fresh();
  for (const v of F.FORMS) assert.equal(F.isVerb(g, v), true, v);
  assert.equal(F.isVerb(g, "assert"), false);
  assert.equal(F.isVerb(g, "inclusion"), false);
  g.addConcept("claim_under"); g.addConcept("claiming");
  assert.equal(F.isVerb(g, "claim_under"), false);
  g.addContext("specifies", "claim_under", "is");
  g.addContext("implies", "claim_under", "claiming");
  assert.equal(F.isVerb(g, "claim_under"), true);
  assert.deepEqual(names(F.productKinds(g, "claim_under")), ["assertion", "claiming", "existence"]);
});

test("specifies carries through: implies, includes, observes and instantiates are asserts, through is", () => {
  const g = fresh();
  for (const v of F.FORMS) assert.ok(F.narrows(g, v, "assert"), v);
  assert.ok(F.narrows(g, "instantiates", "specifies") && F.narrows(g, "instantiates", "is"));
  assert.equal(F.narrows(g, "isn't", "is"), false);
  assert.equal(F.narrows(g, "is", "is"), false);
});

test("the nouns mirror the verbs, up to assertion", () => {
  const g = fresh();
  for (const n of ["implication", "inclusion", "specification", "instantiation"]) assert.ok(F.narrows(g, n, "existence"), n);
  for (const n of ["existence", "distinction", "inclusion"]) assert.ok(F.narrows(g, n, "assertion"), n);
  assert.ok(F.narrows(g, "pattern", "scope") && F.narrows(g, "observation", "scope"));
  assert.ok(F.narrows(g, "instantiation", "specification"));
  assert.equal(F.narrows(g, "distinction", "existence"), false);
});

test("each verb's product is read from the lines", () => {
  const g = fresh();
  assert.deepEqual(names(F.productKinds(g, "is")), ["assertion", "existence"]);
  assert.deepEqual(names(F.productKinds(g, "isn't")), ["assertion", "distinction"]);
  assert.deepEqual(names(F.productKinds(g, "implies")), ["assertion", "existence", "implication"]);
  assert.deepEqual(names(F.productKinds(g, "specifies")), ["assertion", "existence", "specification"]);
  assert.deepEqual(names(F.productKinds(g, "includes")), ["assertion", "existence", "inclusion"]);
  assert.deepEqual(names(F.productKinds(g, "observes")), ["assertion", "existence", "observation", "scope"]);
  assert.deepEqual(names(F.productKinds(g, "instantiates")), ["assertion", "existence", "instantiation", "specification"]);
});

test("without the package a statement is an existence and is not an assertion", () => {
  const g = fresh(BRANDON, { assertion: false });
  assert.deepEqual(names(F.productKinds(g, "is")), ["existence"]);
  assert.deepEqual(names(F.productKinds(g, "includes")), ["existence", "inclusion"]);
  g.addConcept("Trip"); g.addConcept("Refund");
  const c = F.include(g, "Trip", "Refund");
  assert.equal(F.assertionOf(g, c), null);
  assert.equal(g.isA(g.relationshipOf(c), "existence"), true);
});

test("one statement leaves one product, and the product is the statement", () => {
  const g = fresh();
  g.addConcept("Trip"); g.addConcept("Refund");
  const before = g.concepts.size;
  const c = F.include(g, "Trip", "Refund");
  assert.equal(g.concepts.size, before, "nothing is minted for the product");
  const r = g.relationshipOf(c);
  for (const k of ["relation", "inclusion", "existence", "assertion", "bond", "concept"]) assert.equal(g.isA(r, k), true, k);
  for (const k of ["distinction", "implication", "observation", "instantiation"]) assert.equal(g.isA(r, k), false, k);
  assert.equal(F.include(g, "Trip", "Refund"), null, "said twice by one author it is one statement");
});

test("an assertion runs from an author to a concept", () => {
  const g = fresh();
  g.addConcept("Trip"); g.addConcept("Refund");
  const inc = F.include(g, "Trip", "Refund");
  assert.deepEqual(F.assertionOf(g, inc), { of: BRANDON, to: cid("Refund", BRANDON), statement: g.relationshipOf(inc) });
  const is = g.addContext("is", "Refund", "Trip");
  assert.equal(F.assertionOf(g, is).to, cid("Refund", BRANDON));
});

test("a bare concept is a whole with nothing in it yet, and its Scoper decides what goes in", () => {
  const g = fresh();
  g.addConcept("Trip"); g.addConcept("Refund"); g.addConcept("Upgrade");
  const trip = cid("Trip", BRANDON);
  assert.deepEqual(F.members(g, "Trip").own, [], "not a set of one: it does not hold itself");
  F.include(g, "Trip", "Refund");
  assert.deepEqual(F.members(g, "Trip").own, [cid("Refund", BRANDON)]);
  assert.equal(F.members(g, "Trip").scoper, BRANDON);
  // another author's assertion changes nothing beyond their own scope
  g.addContext("includes", trip, cid("Upgrade", BRANDON), "content", OPUS);
  const m = F.members(g, "Trip");
  assert.deepEqual(m.own, [cid("Refund", BRANDON)]);
  assert.deepEqual(m.claimed, [{ concept: cid("Upgrade", BRANDON), by: OPUS }]);
});

test("nonexistence has no line and no concept, and nothing negative is left but distinction", () => {
  const g = fresh();
  assert.equal(F.SPEC.some(l => /nonexist|absen|exclu|misses/.test(l.text)), false);
  assert.equal([...g.concepts.keys()].some(k => /nonexist|absence|exclusion/i.test(k)), false);
  assert.equal("miss" in F || "exclude" in F || "absences" in F, false);
});

test("a pattern can ask for a statement by what it is: every inclusion in a booking stocks it", () => {
  const g = fresh();
  g.addConcept("Booking"); g.addConcept("Item"); g.addConcept("Stocked");
  g.addConcept("Trip", ["Booking"]); g.addConcept("Cruise", ["Booking"]); g.addConcept("Refund", ["Item"]);
  addImplication(g, "WhatHoldsSomethingIsStocked", [["r:inclusion", "OF", "s:Booking"]], [["s:Booking", "IS", "Stocked"]]);
  F.include(g, "Trip", "Refund");                 // an inclusion
  g.addContext("is", "Cruise", "Item");           // an existence, which is not an inclusion
  settle(g);
  assert.equal(g.holds("is", "Trip", "Stocked"), true);
  assert.equal(g.holds("is", "Cruise", "Stocked"), false);
});

test("a distinction runs one way and has to be asserted", () => {
  const g = fresh();
  g.addConcept("Refund"); g.addConcept("Credit");
  assert.equal(F.isDistinct(g, "Refund", "Credit"), false);
  const c = F.distinguish(g, "Refund", "Credit");
  assert.equal(F.isDistinct(g, "Refund", "Credit"), true);
  assert.equal(F.isDistinct(g, "Credit", "Refund"), false);
  assert.equal(g.isA(g.relationshipOf(c), "distinction"), true);
  assert.equal(g.isA(g.relationshipOf(c), "existence"), false);
  // the spec does the same for its own two verbs, in lines 3 and 4
  assert.ok(F.isDistinct(g, "isn't", "is") && F.isDistinct(g, "is", "isn't"));
});

test("the engine's Pattern is the formalism's pattern: a narrower scope", () => {
  const g = fresh();
  assert.equal(cid("Pattern", ENGINE_AUTHOR), cid("pattern", ENGINE_AUTHOR));
  assert.ok(F.narrows(g, "pattern", "scope"));
});

test("concept is scope and scope is concept, and the engine still settles", () => {
  const g = fresh();
  g.addConcept("Refund", ["Concept"]);
  assert.equal(g.isA("Refund", "scope"), true);
  assert.equal(g.isA("scope", "concept"), true);
  assert.equal(g.isA("concept", "scope"), true);
  settle(g);
});

test("every graph holds the formalism, and the library as it was can still be asked for", () => {
  assert.deepEqual(F.missingLines(buildStandardLibrary(BRANDON)), []);
  const g = buildStandardLibrary(BRANDON, { formalism: false });
  assert.equal(g.kindsOf, undefined);
  assert.equal(g.concepts.has(cid("scope", ENGINE_AUTHOR)), false);
  assert.equal(F.missingLines(g).length > 0, true);
});
