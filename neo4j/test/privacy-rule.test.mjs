// The HIPAA Privacy Rule (45 CFR 164 Subpart E) as salt: every rule cites the regulation, every rule has worked cases,
// and every case settles through the engine to what it says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bundle, cases } from "../demo/privacy/privacy.physics.mjs";
import { runCase, loaded } from "../demo/privacy/check.mjs";

const b = bundle(), cs = cases();

test("every rule cites the regulation, says what it does, and has a worked case", () => {
  const names = new Set(b.implications.map(i => i.name));
  assert.equal(names.size, b.implications.length);
  for (const i of b.implications) {
    assert.ok(i.cites.length && i.cites.every(c => /^164\.5\d\d/.test(c)), `${i.name} cites ${i.cites}`);
    assert.ok(i.plain && i.plain.length > 20, `${i.name} says what it does`);
  }
  const tested = new Set(cs.map(c => c.rule));
  assert.deepEqual([...names].filter(n => !tested.has(n)), [], "rules without a case");
  assert.deepEqual(cs.filter(c => !names.has(c.rule)).map(c => c.rule), [], "cases for rules that do not exist");
});

test("the bundle loads into the engine under the regulation's author", () => {
  const g = loaded(b);
  assert.ok(b.implications.length > 500, `${b.implications.length} rules`);
  assert.ok(g.resolve("S164_506_c_1"), "provisions are concepts");
});

test("every worked case settles to what it says, and nothing it says must not follow does", () => {
  const bad = [];
  for (const c of cs) { const r = runCase(b, c); if (!r.ok) bad.push(`${c.rule}${c.title ? ` (${c.title})` : ""}: missing ${JSON.stringify(r.missing)} unwanted ${JSON.stringify(r.unwanted)}${r.settled ? "" : " unsettled"}`); }
  assert.deepEqual(bad, []);
});

test("a disclosure is read from the record: permitted, prohibited, needing", () => {
  // a hospital sells a patient list to a marketer: the sale needs an authorization; nothing permits it
  const sale = runCase(b, { says: [["hosp", "IS", "CoveredHealthCareProvider"], ["acme", "IS", "ThirdParty"], ["d1", "IS", "Disclosure"], ["d1", "BY", "hosp"], ["d1", "TO", "acme"], ["d1", "OF", "PHI"], ["d1", "WITH", "Remuneration"], ["d1", "FOR", "Marketing"]] });
  const g = sale.graph, has = (p, t) => g.holds(p, "d1", t);
  assert.ok(has("FOR", "Sale") && has("NEEDS", "AuthorizationRequirement") && has("NEEDS", "RemunerationStatement"));
  assert.ok(has("ACT_STATUS", "MustBeAccounted") && has("SUBJECT_TO", "MinimumNecessary"));
  assert.ok(!g.contextsFrom(g.resolve("d1"), "PERMITTED_UNDER").length, "no permission");
});
