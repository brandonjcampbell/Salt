// Smoke test: the Safe Harbor physics against a handful of observations, in one graph.
import { fireToQuiescence, parseCid } from "../../engine/neosalt.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { bundle, WORLD, AUTHOR, CLAUSES } from "./deid.physics.mjs";

const { g, stats } = loadBundle(bundle(), AUTHOR);
console.log("loaded", stats);
for (const [who, w] of Object.entries(WORLD)) {
  for (const c of w.concepts) g.addConcept(c.name, c.types, "content", who);
  for (const [s, p, t] of w.triples) g.addContext(p, s, t, "content", who);
}
// content and the reader's observations
const R = "reader";
g.addConcept("Draft1", ["Content"], "content", R); g.addContext("DATED", "Draft1", 2026, "content", R);
const obs = [
  ["o1", "Name",       [["NAMES", "Okafor"]]],          // attending physician: provider -> nothing should fire
  ["o2", "Name",       [["NAMES", "Ramirez"]]],         // the patient -> Clause_A
  ["o3", "Name",       []],                              // a name the roster doesn't know -> Clause_A
  ["o4", "ZipPrefix",  [["MENTIONS_PREFIX", "P036"]]],  // 13,153 -> Clause_B_Zip
  ["o5", "ZipPrefix",  [["MENTIONS_PREFIX", "P841"]]],  // 639,653 -> nothing
  ["o6", "ZipPrefix",  [["MENTIONS_PREFIX", "P203"]]],  // 772 -> Clause_B_Zip (the smallest on HHS's list)
  ["o7", "Age",        [["AGE_VALUE", 93]]],             // -> Clause_C_Age
  ["o8", "Age",        [["AGE_VALUE", 89]]],             // -> nothing (boundary)
  ["o9", "BirthYear",  [["YEAR_VALUE", 1931]]],          // 2026-1931 = 95 -> Clause_C_Age (Cypher profile only)
  ["o10","BirthYear",  [["YEAR_VALUE", 1960]]],          // 66 -> nothing
  ["o11","Code",       [["CODE_IS", "RID_7731"]]],       // registered -> nothing
  ["o12","Code",       [["CODE_IS", "STUDY_44A"]]],      // not registered -> Clause_R_Code
  ["o13","Phone",      []],                              // -> Clause_D
  ["o14","Initials",   []],                              // -> Clause_A_Derivative
  ["o15","DateElement",[]],                              // -> Clause_C
  ["o16","Code",       [["CODE_IS", "RID_1957R"]]],      // registered but derived from a birth year -> Clause_c1
  ["o17","ReidentificationKey", []],                     // the text gives away how codes were made -> Clause_c2
];
for (const [name, type, more] of obs) {
  g.addConcept(name, ["Observation"], "content", R);
  g.addContext("OBSERVED_IN", name, "Draft1", "content", R);
  g.addContext("OF_TYPE", name, type, "content", R);
  for (const [p, t] of more) g.addContext(p, name, t, "content", R);
}
// a human says they have actual knowledge about Draft1
// and an expert determination about another piece of content: not a violation, a status
g.addConcept("Ivy", ["Person"], "content", "roster"); g.addContext("HOLDS", "Ivy", "Expert", "content", "roster");
g.addConcept("Dataset2", ["Content"], "content", R); g.addConcept("Analysis2", ["Analysis"], "content", "Ivy");
g.addContext("DETERMINED_BY", "Dataset2", "Ivy", "content", "Ivy"); g.addContext("DOCUMENTED_IN", "Dataset2", "Analysis2", "content", "Ivy");
g.addConcept("K1", ["Knowledge"], "content", "privacy.officer"); g.addContext("ABOUT", "K1", "Draft1", "content", "privacy.officer");

const before = g.contexts.length;
fireToQuiescence(g);
const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);
const fired = g.contexts.slice(before);
const viol = fired.filter(c => bare(c.name) === "VIOLATES").map(c => {
  const v = c.subject;
  const from = g.contexts.find(x => x.subject === v && ["FROM", "GROUNDED_ON"].includes(bare(x.name)));
  return `${bare(from?.target)} -> ${bare(c.target)}  [${CLAUSES[bare(c.target)]?.cfr}]`;
});
console.log(`${fired.length} statements followed; ${viol.length} violations:`); for (const v of viol.sort()) console.log("  " + v);
const expect = { o2: "Clause_A", o3: "Clause_A", o4: "Clause_B_Zip", o6: "Clause_B_Zip", o7: "Clause_C_Age", o12: "Clause_R_Code", o13: "Clause_D", o14: "Clause_A_Derivative", o15: "Clause_C", o16: "Clause_c1", o17: "Clause_c2", K1: "Clause_ii" };
const got = Object.fromEntries(viol.map(v => v.split(" -> ").map(s => s.split("  ")[0])));
let ok = true;
for (const o of [...obs.map(x => x[0]), "K1"]) { const e = expect[o] ?? null, r = got[o] ?? null; if (e !== r) { ok = false; console.log(`  MISMATCH ${o}: expected ${e}, got ${r}`); } }
const expert = fired.some(c => bare(c.subject) === "Dataset2" && bare(c.target) === "ExpertDetermined");
if (!expert) { ok = false; console.log("  MISMATCH Dataset2: expected ExpertDetermined"); } else console.log("  Dataset2 -> ExpertDetermined  [164.514(b)(1)]");
console.log(ok ? "all expectations met" : "expectations NOT met");
