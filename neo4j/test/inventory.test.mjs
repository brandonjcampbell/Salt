// The runner evaluates each verb its own way. These tests hold the engine to that for implies, and keep the
// list of what is and is not yet keyed to a verb honest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStandardLibrary, addImplication, implies, settle, cid, ENGINE_AUTHOR } from "../engine/neosalt.mjs";
import * as F from "../engine/formalism.mjs";
import { VERBS, UNKEYED, PROPOSED_VERBS } from "../engine/inventory.mjs";

const BRANDON = "brandon@example.com", OPUS = "opus@example.com";
const world = () => {
  const g = buildStandardLibrary(BRANDON);
  g.addConcept("Claim"); g.addConcept("Granted"); g.addConcept("Late"); g.addConcept("claim1", ["Claim"]);
  g.addContext("is", "claim1", "Late");
  return g;
};
const OF = [["c:Claim", "is", "Late"]], GEN = [["c:Claim", "is", "Granted"]];

test("a rule is a statement made with implies: one pattern implies another, and the runner realizes it", () => {
  const g = world();
  const of = g.addPattern("late", OF), gen = g.addPattern("granted", GEN);
  settle(g);
  assert.equal(g.holds("is", "claim1", "Granted"), false, "two patterns and no statement between them do nothing");
  const said = implies(g, of.id, gen.id);
  assert.equal(g.isA(g.relationshipOf(said), "implication"), true, "the statement is the implication");
  const r = settle(g);
  assert.equal(r.settled, true);
  assert.equal(g.holds("is", "claim1", "Granted"), true);
  assert.equal(g.firings.at(-1).rule, g.relationshipOf(said), "with no name, the rule is known by its statement");
});

test("a rule is its implies statement: two patterns alone do nothing until one is said to imply the other", () => {
  const g = world();
  const of = g.addPattern("GrantLate_of", OF), gen = g.addPattern("GrantLate_gen", GEN);
  settle(g);
  assert.equal(g.holds("is", "claim1", "Granted"), false, "two patterns, and no statement between them");
  const said = implies(g, of.id, gen.id);
  settle(g);
  assert.equal(g.holds("is", "claim1", "Granted"), true);
  assert.equal(g.firings.at(-1).rule, g.relationshipOf(said), "the rule's id is its statement's");
});

test("addImplication states the rule and names it, and it is realized once", () => {
  const g = world();
  const rule = addImplication(g, "GrantLate", OF, GEN);
  assert.equal(g.contexts.filter(c => c.name === cid("implies", ENGINE_AUTHOR) && c.author === BRANDON).length, 1);
  settle(g);
  assert.equal(g.firings.filter(f => f.rule === rule.id).length, 1);
  assert.equal(settle(g).fires, 0, "settled: nothing is outstanding");
});

test("another author's implies statement changes nothing here until this client runs their rules", () => {
  const g = world();
  const of = g.addPattern("late", OF, OPUS), gen = g.addPattern("granted", GEN, OPUS);
  implies(g, of.id, gen.id, OPUS);
  settle(g);
  assert.equal(g.contexts.some(c => c.name === cid("is", ENGINE_AUTHOR) && c.subject === cid("claim1", BRANDON) && String(c.target).startsWith("Granted")), false);
  g.runs.add(OPUS);
  settle(g);
  assert.equal(g.contexts.some(c => c.name === cid("is", ENGINE_AUTHOR) && c.subject === cid("claim1", BRANDON) && String(c.target).startsWith("Granted")), true);
});

test("a rule another author wrote runs here once this client's own scope includes it", () => {
  const g = world();
  const rule = addImplication(g, "GrantLate", OF, GEN, OPUS);
  const granted = () => g.contexts.some(c => c.subject === cid("claim1", BRANDON) && String(c.target).startsWith("Granted"));
  settle(g);
  assert.equal(granted(), false, "their rule, not included: nothing");
  g.addConcept("TheirDesk", [], "content", OPUS);
  g.addContext("includes", cid("TheirDesk", OPUS), rule.id, "content", OPUS);     // their scope, their inclusion
  g.addConcept("Desk");
  g.addContext("includes", cid("Desk", BRANDON), rule.id, "content", OPUS);       // my scope, but their inclusion
  g.addContext("includes", cid("TheirDesk", OPUS), rule.id, "content", BRANDON);  // my inclusion, but their scope
  settle(g);
  assert.equal(granted(), false, "only a Scoper's inclusion into their own scope counts");
  F.include(g, "Desk", rule.id);                                                  // my scope, my inclusion
  settle(g);
  assert.equal(granted(), true);
  assert.equal(g.runs.has(OPUS), false, "without taking all of that author's rules");
});

test("with the record kept, the runner is an author: it leaves an observation and says what it instantiates", () => {
  const g = world();
  const rule = addImplication(g, "GrantLate", OF, GEN);
  g.records = true;
  settle(g);
  const firing = g.firings.find(f => f.rule === rule.id), runner = `${BRANDON}.runner`, o = firing.observation;
  assert.equal(F.scoper(o), runner, "the observation is the runner's");
  assert.equal(g.isA(o, "observation"), true);
  const late = g.contexts.find(c => c.subject === cid("claim1", BRANDON) && String(c.target).startsWith("Late"));
  const isClaim = g.contexts.find(c => c.subject === cid("claim1", BRANDON) && String(c.target).startsWith("Claim"));
  assert.deepEqual(F.members(g, o).own, [g.relationshipOf(late), g.relationshipOf(isClaim)],
    "it includes every statement needed to show the pattern applies: what was matched, and what makes claim1 a Claim");
  const said = g.contexts.find(c => c.name === cid("instantiates", ENGINE_AUTHOR) && c.subject === o);
  assert.equal(said.target, [...g.patterns.values()].find(p => p.label === "GrantLate_of").id, "of the rule's first pattern");
  assert.equal(g.isA(g.relationshipOf(said), "instantiation"), true);
  assert.equal(F.assertionOf(g, said).of, runner, "observing is asserting, and the runner is the one who did");
  assert.equal(settle(g).fires, 0, "and the record itself calls for nothing more");
});

test("the record is off unless asked for", () => {
  const g = world();
  addImplication(g, "GrantLate", OF, GEN);
  settle(g);
  assert.equal(g.firings[0].observation, undefined);
  assert.equal([...g.concepts.keys()].some(k => k.startsWith("Observation_")), false);
});

test("supersedes is a verb like the others (lines 53 to 56), and a superseded rule is not realized", () => {
  const g = world();
  assert.equal(F.isVerb(g, "supersedes"), true);
  assert.deepEqual(F.productKinds(g, "supersedes").map(i => i.split("#")[0]).sort(), ["assertion", "existence", "supersession"]);
  assert.equal(cid("SUPERSEDES", ENGINE_AUTHOR), cid("supersedes", ENGINE_AUTHOR), "the old word is still understood");
  const old = addImplication(g, "GrantLate", OF, GEN);
  const said = g.addContext("supersedes", g.addConcept("GrantLateV2", ["Implication"], "rule").id, old.id, "rule");
  assert.equal(g.isA(g.relationshipOf(said), "supersession"), true);
  settle(g);
  assert.equal(g.holds("is", "claim1", "Granted"), false, "the superseded rule is not realized, though its implies statement stands");
  assert.deepEqual(PROPOSED_VERBS, [], "nothing is proposed now");
  assert.deepEqual(F.SPEC.filter(l => l.package === "Supersession").map(l => l.n), [53, 54, 55, 56]);
  const core = buildStandardLibrary(BRANDON, { assertion: false });
  assert.equal(core.concepts.has(cid("supersession", ENGINE_AUTHOR)), true, "it is core: published without the assertion package");
  assert.deepEqual(F.missingLines(core, { assertion: false }), []);
});

test("the inventory covers every verb of the formalism and says plainly which are keyed", () => {
  assert.deepEqual(VERBS.map(v => v.verb).sort(), [...F.FORMS].sort());
  const keyed = (k) => VERBS.filter(v => v.keyed === k).map(v => v.verb).sort();
  assert.deepEqual(keyed("yes"), ["implies", "is", "isn't", "specifies", "supersedes"]);
  assert.deepEqual(keyed("partly"), ["includes", "instantiates", "observes"]);
  assert.deepEqual(keyed("no"), []);
  for (const v of VERBS.filter(v => v.keyed !== "yes")) assert.ok(v.note, `${v.verb} says what is missing`);
  assert.ok(UNKEYED.length === 10 && UNKEYED.every(u => u.what && u.where && u.question));
  assert.equal(UNKEYED.some(u => u.what === "NOT"), false, "NOT is part of observing");
  assert.deepEqual(UNKEYED.filter(u => u.decided).map(u => u.what), ["Placeholders", "Arithmetic and comparison", "Numbers and text", "Time", "HAS and PLACED", "Minting", "Subject and target typing", "A rule's name", "Layers"]);
});
