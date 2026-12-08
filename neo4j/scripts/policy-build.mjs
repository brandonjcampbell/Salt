// Writes the fare rules (about a hundred pages) to demo/policy/policy.md from the specification in demo/policy/spec.mjs.
// The document is never edited by hand: change the specification and run this again.   npm run policy:build
import { writeFileSync } from "node:fs";
import { DOCUMENT, CLAUSES } from "../demo/policy/model.mjs";
const to = new URL("../demo/policy/policy.md", import.meta.url);
writeFileSync(to, DOCUMENT);
const words = DOCUMENT.split(/\s+/).length;
console.log(`wrote ${to.pathname}: ${CLAUSES.length} clauses, ${words} words, about ${Math.round(words / 500)} pages`);
