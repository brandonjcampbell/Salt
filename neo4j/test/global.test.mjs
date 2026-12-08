import { test } from "node:test";
import assert from "node:assert/strict";
import { ruleNamed, buildStandardLibrary, addImplication, matchBody, resolveBody, cid, Graph } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto } from "../engine/sync.mjs";
import { addForkDetection, addEarlierWins, runGlobal } from "../engine/global.mjs";

const ANN = "ann@example.com", BOB = "bob@example.com", CAT = "cat@example.com";
const LIB = "lib@example.com", GLOBAL = "global";

function client(author) {
  const g = buildStandardLibrary(author);
  g.addConcept("Position", ["Concept"], "rule", LIB);
  g.addConcept("UPDATES", ["Link"], "rule", LIB);
  g.addConcept("p1", ["Position"], "content", LIB);
  return g;
}
function globalRunner({ policy = true } = {}) {
  const g = client(GLOBAL);
  addForkDetection(g, { node: "Position", link: "UPDATES" });
  if (policy) addEarlierWins(g, { node: "Position", link: "UPDATES" });
  return g;
}
const p1 = cid("p1", LIB);
async function move(g, global, name, onto = p1) {
  g.addConcept(name, ["Position"], "content");
  g.addContext("UPDATES", name, onto);
  await settleAndPush(g, global);
  return cid(name, g.author);
}
const match = (g, body) => matchBody(g, resolveBody(g, body, LIB));

// --- the slots ---------------------------------------------------------------

test("an author slot gives one row per author and binds who", () => {
  const g = client(ANN);
  g.addConcept("a", ["Position"], "content", LIB);
  g.addContext("UPDATES", "a", p1, "content", ANN);
  g.addContext("UPDATES", "a", p1, "content", BOB);
  assert.equal(match(g, [["x:Position", "UPDATES", "h:Position"]]).length, 1);
  const rows = match(g, [["x:Position", "UPDATES", "h:Position", { by: "?who" }]]);
  assert.deepEqual(rows.map(r => r["?who"]).sort(), [ANN, BOB]);
});

test("a literal author matches only that author's triple", () => {
  const g = client(ANN);
  g.addConcept("a", ["Position"], "content", LIB);
  g.addContext("UPDATES", "a", p1, "content", BOB);
  assert.equal(match(g, [["x:Position", "UPDATES", "h:Position", { by: BOB }]]).length, 1);
  assert.equal(match(g, [["x:Position", "UPDATES", "h:Position", { by: ANN }]]).length, 0);
});

test("NEQ on two author slots finds assertions by different authors", () => {
  const g = client(ANN);
  g.addConcept("a", ["Position"], "content", LIB);
  g.addConcept("b", ["Position"], "content", LIB);
  g.addContext("UPDATES", "a", p1, "content", ANN);
  g.addContext("UPDATES", "b", p1, "content", ANN);
  const body = [["x:Position", "UPDATES", "h:Position", { by: "?u" }],
                ["y:Position", "UPDATES", "h:Position", { by: "?v" }], ["NEQ", "?u", "?v"]];
  assert.equal(match(g, body).length, 0, "one author, two moves: not a cross-author match");
  g.addContext("UPDATES", "b", p1, "content", BOB);
  assert.ok(match(g, body).length > 0);
});

test("a NOT with an author slot is about that author only", () => {
  const g = client(ANN);
  g.addConcept("a", ["Position"], "content", LIB);
  g.addContext("UPDATES", "a", p1, "content", BOB);
  const mine = [["h:Position", "IS", "Position"], ["NOT", "x:Position", "UPDATES", "h:Position", { by: ANN }]];
  const anyone = [["h:Position", "IS", "Position"], ["NOT", "x:Position", "UPDATES", "h:Position"]];
  assert.ok(match(g, mine).some(r => r.h === p1), "ann has not moved from p1");
  assert.ok(!match(g, anyone).some(r => r.h === p1), "someone has");
});

test("a seq slot binds the global position, and LT orders two triples", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  const a = await move(ann, global, "a"), b = await move(ann, global, "b");
  const rows = match(ann, [["x:Position", "UPDATES", "h:Position", { seq: "sx" }],
                           ["y:Position", "UPDATES", "h:Position", { seq: "sy" }], ["LT", "sx", "sy"]]);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].x, rows[0].y], [a, b]);
});

test("a triple the global graph has not numbered does not match a seq slot", () => {
  const g = client(ANN);
  g.addConcept("a", ["Position"], "content");
  g.addContext("UPDATES", "a", p1);
  assert.equal(match(g, [["x:Position", "UPDATES", "h:Position", { seq: "s" }]]).length, 0);
  assert.equal(match(g, [["x:Position", "UPDATES", "h:Position"]]).length, 1);
});

test("an author cannot start with ?", () => {
  assert.throws(() => new Graph("?who"), /invalid author/);
});

// --- forks -------------------------------------------------------------------

test("the global detects a fork and names its branches", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB), g = globalRunner({ policy: false });
  const a = await move(ann, global, "next"), b = await move(bob, global, "next");
  const r = await runGlobal(g, global);
  assert.equal(r.settled, true);

  await pullInto(ann, global);
  const forks = ann.contextsTo(p1, "FORKS");
  assert.equal(forks.length, 1, "one Fork for the contested head");
  assert.equal(forks[0].author, GLOBAL);
  const branches = ann.contextsFrom(forks[0].subject, "HAS").map(c => c.target).sort();
  assert.deepEqual(branches, [a, b].sort());
});

test("no fork where there is only one successor", async () => {
  const global = memoryGlobal(), ann = client(ANN), g = globalRunner();
  await move(ann, global, "next");
  const r = await runGlobal(g, global);
  assert.equal(r.fires, 0);
  assert.equal(g.conceptsOfType("Fork").length, 0);
  assert.equal(g.contextsNamed("FORKS").length, 0);
});

test("earlier wins: every branch but the first to land is superseded", async () => {
  const global = memoryGlobal(), g = globalRunner();
  const ann = client(ANN), bob = client(BOB), cat = client(CAT);
  const a = await move(ann, global, "next");
  const b = await move(bob, global, "next");
  const c = await move(cat, global, "next");
  await runGlobal(g, global);

  await pullInto(ann, global);
  assert.equal(ann.holds("IS", a, "Superseded"), false, "the first to land stands");
  assert.equal(ann.holds("IS", b, "Superseded"), true);
  assert.equal(ann.holds("IS", c, "Superseded"), true);
  assert.deepEqual(ann.authorsOf("IS", b, "Superseded"), [GLOBAL]);
  assert.equal(ann.conceptsOfType("Fork").length, 1, "three branches are still one fork");
});

test("the verdict carries its reason: which two triples were compared", async () => {
  const global = memoryGlobal(), g = globalRunner(), ann = client(ANN), bob = client(BOB);
  const a = await move(ann, global, "next"), b = await move(bob, global, "next");
  await runGlobal(g, global);
  await pullInto(ann, global);
  const verdict = ann.contextsFrom(b, "IS").find(c => c.target === cid("Superseded", GLOBAL));
  const firing = await global.firing(verdict.firing);
  assert.equal(firing.rule, ruleNamed(ann, "EarlierWins", GLOBAL));
  const because = (await global.premises(firing.id)).filter(t => t.pred === cid("UPDATES", LIB));
  assert.deepEqual(because.map(t => [t.subject, t.author]), [[a, ANN], [b, BOB]]);
  assert.ok(because[0].seq < because[1].seq);
});

test("a new global session does not repeat the work", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  await move(ann, global, "next"); await move(bob, global, "next");
  await runGlobal(globalRunner(), global);
  const before = await global.head();
  const again = await runGlobal(globalRunner(), global);
  assert.equal(again.pushed, 0);
  assert.equal(await global.head(), before);
});

test("a later fork on another head gets its own Fork", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB);
  const a = await move(ann, global, "next"); await move(bob, global, "next");
  await runGlobal(globalRunner(), global);
  await pullInto(ann, global); await pullInto(bob, global);
  await move(ann, global, "a2", a); await move(bob, global, "b2", a);
  const g = globalRunner();
  await runGlobal(g, global);
  assert.equal(g.conceptsOfType("Fork").length, 2);
  assert.equal(g.contextsTo(a, "FORKS").length, 1);
});

test("symmetric matches fire a NOT-guarded rule once", async () => {
  // (a, b) and (b, a) both match DetectFork before either fires.
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB), g = globalRunner({ policy: false });
  await move(ann, global, "next"); await move(bob, global, "next");
  await pullInto(g, global);
  const detect = g.patterns.get(g.relationship(ruleNamed(g, "DetectFork", GLOBAL)).subject);
  assert.equal(matchBody(g, detect.body).length, 2, "two rows before firing");
  await runGlobal(g, global);
  assert.equal(g.conceptsOfType("Fork").length, 1, "one Fork after");
});

test("the global's rules are declared in the graph under its name", async () => {
  const global = memoryGlobal(), ann = client(ANN);
  await runGlobal(globalRunner(), global);
  await pullInto(ann, global);
  assert.equal(ann.relationship(ruleNamed(ann, "EarlierWins", GLOBAL)).author, GLOBAL);
  // The rule's body came with it, but ann has not opted in to the global's
  // rules, so she does not run them.
  const of = ann.relationship(ruleNamed(ann, "EarlierWins", GLOBAL)).subject;
  assert.equal(ann.patterns.get(of).label, "EarlierWins_of");
  assert.equal(ann.runs.has(GLOBAL), false);
});

test("a minted concept's type triple carries the firing that minted it", async () => {
  const global = memoryGlobal(), ann = client(ANN), bob = client(BOB), g = globalRunner({ policy: false });
  await move(ann, global, "next"); await move(bob, global, "next");
  await runGlobal(g, global);
  const fork = g.conceptsOfType("Fork")[0];
  const typed = g.contextsFrom(fork.id, "IS").find(c => c.target === cid("Fork", GLOBAL));
  const forks = g.contextsFrom(fork.id, "FORKS")[0];
  assert.ok(typed.firing, "the IS triple has a firing");
  assert.equal(typed.firing, forks.firing, "the same one that produced the FORKS triple");
  assert.equal((await global.firing(typed.firing)).rule, ruleNamed(g, "DetectFork", GLOBAL));
});
