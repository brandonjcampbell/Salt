// The physics against the gold observations of every draft: what a perfect reader would yield.
import { fireToQuiescence, parseCid } from "../../engine/neosalt.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { bundle, WORLD, AUTHOR, CLAUSES } from "./deid.physics.mjs";
import { drafts, goldObservations, assertObservations } from "./reader.mjs";

const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);
let pass = 0, fail = 0;
for (const d of drafts()) {
  const { g } = loadBundle(bundle(), AUTHOR);
  for (const [who, w] of Object.entries(WORLD)) { for (const c of w.concepts) g.addConcept(c.name, c.types, "content", who); for (const [s, p, t] of w.triples) g.addContext(p, s, t, "content", who); }
  const obs = goldObservations(d);
  assertObservations(g, d, obs);
  const before = g.contexts.length; fireToQuiescence(g);
  const got = {};
  for (const c of g.contexts.slice(before)) if (bare(c.name) === "VIOLATES") { const f = g.contexts.find(x => x.subject === c.subject && bare(x.name) === "FROM"); if (f) got[bare(f.target)] = bare(c.target); }
  console.log(`\n${d.id}: ${Object.keys(got).length} violations`);
  d.gold.observations.forEach((o, i) => {
    const id = `${d.id}_g${i + 1}`, exp = o.violation ?? null, r = got[id] ?? null;
    const cypherOnly = /Cypher profile only/.test(o.why ?? ""), ok = exp === r || (cypherOnly && r === null);
    ok ? pass++ : fail++;
    console.log(`  ${ok ? "ok  " : "FAIL"} ${o.type.padEnd(20)} ${String(o.value).padEnd(32)} ${r ?? "—"}${exp !== r ? `  (expected ${exp ?? "—"})` : ""}${o.why ? `   # ${o.why}` : ""}`);
  });
}
console.log(`\n${pass} as expected, ${fail} not`);
