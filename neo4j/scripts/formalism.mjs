// Prints the formalism as the engine holds it. `npm run formalism`, or `npm run formalism -- --core`.
import { formalismReport } from "./explore.mjs";
import { buildStandardLibrary } from "../engine/neosalt.mjs";
import { missingLines, SPEC } from "../engine/formalism.mjs";

import { VERBS, UNKEYED, PROPOSED_VERBS } from "../engine/inventory.mjs";
const core = process.argv.includes("--core");
if (process.argv.includes("--runner")) {
  console.log("\nHow the runner evaluates each verb");
  for (const v of VERBS) console.log(`\n  ${v.verb}  (keyed to the verb: ${v.keyed})\n    ${v.does}\n    in: ${v.where}${v.note ? "\n    " + v.note : ""}`);
  if (PROPOSED_VERBS.length) console.log("\nProposed, outside the lines");
  for (const v of PROPOSED_VERBS) console.log(`\n  ${v.verb}  (keyed to the verb: ${v.keyed})\n    ${v.does}\n    in: ${v.where}\n    ${v.note}`);
  console.log("\nSpecial treatment with no verb");
  for (const u of UNKEYED) console.log(`\n  ${u.what}\n    in: ${u.where}\n    ${u.question}${u.decided ? "\n    Decided: " + u.decided : ""}${u.found ? "\n    Found, for review: " + u.found : ""}`);
  process.exit(0);
}
const F = formalismReport();
for (const p of F.packages) {
  if (core && p.part !== "core") continue;
  console.log(`\n${p.name}${p.optional ? "  (assertion package)" : ""}`);
  for (const l of p.lines) console.log(`  ${String(l.n).padStart(2)}  ${l.text.padEnd(36)} ${l.shape.padEnd(5)} ${l.said ? "held as" : "NOT HELD"}  ${l.as.join(" ")}`);
}
console.log("\nWhat each verb leaves behind");
for (const p of F.products) console.log(`  ${p.verb.padEnd(10)} ${p.leaves.join(", ")}`);
const missing = missingLines(buildStandardLibrary("check", { assertion: !core }), { assertion: !core });
console.log(`\n${core ? SPEC.filter(l => l.part === "core").length : F.count} lines, ${missing.length} not held${missing.length ? ": " + missing.join(", ") : ""}.`);
