// An event answers only for the world it happened in, and for what came of it.
import test from "node:test";
import assert from "node:assert/strict";
import { buildStandardLibrary, addImplication, fireToQuiescence, admissible } from "../engine/neosalt.mjs";
import { memoryGlobal, pullInto, settleAndPush } from "../engine/sync.mjs";

// A door that someone knocks on. Knocking opens a shut door.
function world() {
  const g = buildStandardLibrary("t");
  for (const k of ["Door", "State", "Knock"]) g.addConcept(k);
  g.addContext("IS", "Knock", "Event", "rule");
  addImplication(g, "OpenDoor",
    [["k:Knock", "ON", "d:Door"], ["s:State", "OF_DOOR", "d:Door"], ["s:State", "IS", "Shut"], ["NOT", "n:State", "UPDATES", "s:State"]],
    [["MINT", "s2:State"], ["s2:State", "OF_DOOR", "d:Door"], ["s2:State", "IS", "Open"], ["s2:State", "UPDATES", "s:State"]]);
  g.addConcept("door", ["Door"], "content");
  const state = (name, is, after) => { g.addConcept(name, ["State"], "content"); g.addContext("OF_DOOR", name, "door"); g.addContext("IS", name, is); if (after) g.addContext("UPDATES", name, after); };
  const knock = (name) => { g.addConcept(name, ["Knock"], "content"); g.addContext("ON", name, "door"); };
  const current = () => g.conceptsOfType("State").map(c => c.id).filter(id => g.contextsTo(id, "UPDATES").length === 0)
    .map(id => g.contextsFrom(id, "IS").map(c => c.target.split("#")[0]).find(n => n !== "State"));
  return { g, state, knock, current };
}

test("an event acts on the world as it was", () => {
  const { g, state, knock, current } = world();
  state("s1", "Shut"); knock("k1");
  assert.ok(fireToQuiescence(g).settled);
  assert.deepEqual(current(), ["Open"]);
});

test("an event that found nothing to do does not act on a later world", () => {
  const { g, state, knock, current } = world();
  state("s1", "Open"); knock("k1");            // knocking on an open door: nothing happens
  fireToQuiescence(g);
  state("s2", "Shut", "s1");                   // later, someone shuts it
  fireToQuiescence(g);
  assert.deepEqual(current(), ["Shut"]);       // the old knock does not open it
  knock("k2"); fireToQuiescence(g);            // a new knock does
  assert.deepEqual(current(), ["Open"]);
  assert.equal(g.firings.length, 1);
});

test("without the type declared an event, the old knock answers late", () => {
  const { g, state, knock, current } = world();
  const decl = g.contexts.find(c => c.subject === g.ref("Knock") && c.target === g.ref("Event"));
  g.contexts.splice(g.contexts.indexOf(decl), 1); g._byTarget.get(decl.target).splice(g._byTarget.get(decl.target).indexOf(decl), 1);
  state("s1", "Open"); knock("k1"); fireToQuiescence(g);
  state("s2", "Shut", "s1"); fireToQuiescence(g);
  assert.deepEqual(current(), ["Open"]);
});

test("what an event made is its own; what a later event made is not", () => {
  const { g, state, knock } = world();
  // a second rule, also on the knock, that needs the state the first rule made
  addImplication(g, "Note", [["k:Knock", "ON", "d:Door"], ["s:State", "OF_DOOR", "d:Door"], ["s:State", "IS", "Open"], ["NOT", "k:Knock", "NOTED", "s:State"]], [["k:Knock", "NOTED", "s:State"]]);
  state("s1", "Shut"); knock("k1"); fireToQuiescence(g);
  const noted = () => g.contextsNamed("NOTED").map(c => `${c.subject.split("#")[0]}>${c.target.split("#")[0]}`).sort();
  assert.deepEqual(noted(), ["k1>State1"]);                      // k1 rests on the state k1 itself opened
  state("s3", "Shut", "State1"); knock("k2"); fireToQuiescence(g);
  // k2 notes the open state that was there before it and the one it made
  // itself. k1 does not note what k2 made, though it is just as open.
  assert.deepEqual(noted(), ["k1>State1", "k2>State1", "k2>State2"]);
});

test("whoever answers an event answers for what it knew when it heard", async () => {
  // The global order puts the knock before the shutting. The client that
  // answers learned of the shutting first, so for it the knock came after.
  const global = memoryGlobal(), lib = world();
  await settleAndPush(lib.g, global);
  const a = buildStandardLibrary("a"); a.runs.add("t"); await pullInto(a, global);
  const b = buildStandardLibrary("b"); await pullInto(b, global);
  const T = (n) => `${n}#t`;
  b.addConcept("k1", [T("Knock")], "content"); b.addContext(T("ON"), "k1#b", T("door"));
  a.addConcept("s1", [T("State")], "content"); a.addContext(T("OF_DOOR"), "s1#a", T("door")); a.addContext("IS", "s1#a", T("Shut"));
  await settleAndPush(b, global);              // the knock lands first
  fireToQuiescence(a);                         // a has not heard it yet
  await settleAndPush(a, global);              // the shut door lands second; a now pulls the knock
  const r = fireToQuiescence(a);
  assert.equal(r.fires > 0, true);
  assert.equal(a.firings.length, 1);           // a answers the knock: it knew of the door first
});

test("a rule's label is not a concept, so it may be the same word as one", () => {
  const g = buildStandardLibrary("t");
  g.addConcept("Open");
  const r = addImplication(g, "Open", [["a:Open", "IS", "Open"]], [["a:Open", "SEEN", "a:Open"]]);
  assert.equal(g.isRelationship(r.id), true, "the rule is its implies statement");
  assert.equal(g.isA(g.resolve("Open"), "implication"), false, "and the concept Open is untouched");
});

test("a rule that binds no event is not held to any time", () => {
  const g = buildStandardLibrary("t");
  assert.equal(admissible(g, { x: "a#t" }, ["missing"]), true);
});
