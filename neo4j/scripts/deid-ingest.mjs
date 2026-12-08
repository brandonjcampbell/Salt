// Puts the HIPAA corpus into Aura: sections, paragraphs (with embeddings and the CFR hierarchy), guidance, chunks,
// cross-references, citations — and the world facts (census, roster, registry) attached to the paragraphs they bear on.
//   node scripts/deid-ingest.mjs      (reads .env for NEO4J_HTTP / NEO4J_PASSWORD; needs @huggingface/transformers)
import { loadEnv, connect } from "../server/aura.mjs";
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
if (arg("corpus")) process.env.HIPAA_CORPUS = arg("corpus");
const { ingest } = await import("../demo/deid/arms.mjs");
loadEnv();
await ingest(connect(), { log: (m) => console.log("  " + m) });
console.log("\nReady. Run the comparison or the review page with --aura.");
process.exit(0);
