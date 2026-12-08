import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryGlobal } from "../engine/sync.mjs";
import { publish, reviewer, cypherRules } from "../demo/review/review.mjs";

async function room() {
  const global = memoryGlobal();
  await publish(global);
  const ann = await reviewer("ann", global), bob = await reviewer("bob", global), cara = await reviewer("cara", global);
  return { global, ann, bob, cara };
}

test("a vouch and a doubt over one statement open one dispute, about the decision the statement is of", async () => {
  const { ann, bob, cara } = await room();
  const r = ann.state("Datastore", "Postgres"); await ann.sync();
  await cara.sync(); cara.vouch(r); await cara.sync();
  assert.equal(cara.disputes().length, 0, "a vouch alone disputes nothing");
  await bob.sync();
  const d = bob.doubt(r, "we have no one on call who knows it");
  await bob.sync();
  const [x] = bob.disputes();
  assert.equal(x.over, r); assert.equal(x.by, "bob", "it was bob's chunk that worked it out");
  assert.match(bob.words(d), /^bob: bob DOUBTS \[ann: Datastore CHOOSES Postgres\]$/);
  assert.deepEqual(bob.because(d), ["we have no one on call who knows it"]);
  const why = await bob.why("DISPUTE_OVER", x.dispute);
  assert.equal(why.implication, "OpenDispute");
  assert.ok(why.restedOn.includes("ann: Datastore CHOOSES Postgres"), "the dispute rests on the statement itself");
  assert.ok(why.restedOn.some(w => w.startsWith("cara: cara VOUCHES")) && why.restedOn.some(w => w.startsWith("bob: bob DOUBTS")));
  // the others pull it, and do not open a second
  for (const p of [ann, cara]) { await p.sync(); assert.equal(p.disputes().length, 1); }
  assert.equal(ann.ask("OpenDisputes").length, 1);
  assert.equal(ann.bare(ann.ask("OpenDisputes")[0].d), "Datastore");
});

test("whoever concedes settles it: the doubter upholds the statement, the voucher overturns it", async () => {
  for (const [who, outcome, stands] of [["bob", "UPHOLDS", 1], ["cara", "OVERTURNS", 0]]) {
    const { ann, bob, cara } = await room();
    const r = ann.state("Datastore", "Postgres"); await ann.sync();
    await cara.sync(); cara.vouch(r); await cara.sync();
    await bob.sync(); bob.doubt(r); await bob.sync();
    const p = { bob, cara }[who];
    await p.sync(); p.concede(p.disputes()[0].dispute); await p.sync();
    await ann.sync();
    assert.equal(ann.ask("OpenDisputes").length, 0, who);
    const why = await ann.why(outcome, ann.disputes()[0].dispute);
    assert.equal(why.firedBy, who);
    assert.equal(why.implication, outcome === "UPHOLDS" ? "Uphold" : "Overturn", "read from the global graph: ann did not fire it");
    assert.ok(why.restedOn.some(w => w.includes("CONCEDES")));
    assert.equal(ann.ask("Standing").length, stands, "what the record holds");
    assert.equal(ann.ask("Stated").length, 1, "what was said stays said");
  }
});

test("the record moves on with whoever is there: ann alone works out what bob and cara said while away", async () => {
  const { ann, bob, cara } = await room();
  const r = ann.state("Datastore", "Postgres"); await ann.sync();
  // bob and cara say their piece and leave; neither works anything out
  await cara.post(); cara.vouch(r); await cara.post();
  await bob.post(); bob.doubt(r); await bob.post();
  assert.equal(bob.disputes().length, 0);
  await ann.sync();
  const [x] = ann.disputes();
  assert.equal(x.by, "ann", "the dispute is ann's work, over what three people said");
  await bob.post();
  assert.equal(bob.disputes().length, 1, "and bob has it the next time he looks");
});

test("the implications translate to Cypher over relationships", () => {
  const rules = cypherRules();
  assert.equal(rules.length, 3);
  assert.match(rules[0].match, /\(r:Relationship\)-\[r\d:SALT_OF\]->\(d\)/);
  assert.match(rules[0].match, /-\[r\d:VOUCHES\]->\(r:Relationship\)/);
});
