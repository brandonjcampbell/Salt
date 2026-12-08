// The HIPAA Privacy Rule, 45 CFR Part 164 Subpart E, as one salt bundle by "hhs".
// Run as a script it writes privacy.salt.json beside it.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { model, AUTHOR } from "./salt.mjs";
import { vocab } from "./vocab.mjs";
import { SECTIONS } from "./sections.mjs";

export { AUTHOR };
export function build() {
  const m = model(); vocab(m);
  for (const s of SECTIONS) s(m);
  return m;
}
export function bundle() {
  const m = build();
  const b = m.bundle({ name: "privacy", title: "HIPAA Privacy Rule (45 CFR 164 Subpart E)", author: AUTHOR });
  // the header the Salt viewer reads, as the other bundles have it
  return { id: "privacy", category: "demo", dependsOn: 0,
    description: "The HIPAA Privacy Rule, 45 CFR 164 Subpart E (164.500-164.535), as implications by hhs: uses and disclosures, authorizations and attestations, the individual's rights, the administrative duties. Every implication cites the paragraphs it embodies.",
    ...b, name: "HIPAA Privacy Rule (45 CFR 164 Subpart E)" };
}
export function cases() { return build().cases; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const b = bundle();
  writeFileSync(new URL("./privacy.salt.json", import.meta.url), JSON.stringify(b, null, 1));
  console.log(`privacy.salt.json: ${b.implications.length} implications, ${b.seed.concepts.length} seeded concepts, ${b.definitions.length} definitions`);
}
