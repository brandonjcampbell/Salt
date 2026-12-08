// Puts the fare rules into Aura twice over: as chunks with embeddings (for RAG), and as a graph of rules, fares, terms
// and exceptions with an embedding on each rule (for GraphRAG). Safe to run again.
//
//   node scripts/policy-ingest.mjs       (reads .env)
// For vector search:  npm install @huggingface/transformers   (the model, about 90 MB, downloads on first use)
import { loadEnv, connect } from "../server/aura.mjs";
import { ingest } from "../demo/policy/arms.mjs";
import { embedder } from "../demo/desk/graphrag.mjs";
loadEnv();
const out = await ingest(connect(), { log: (m) => console.log("  " + m) });
console.log(out.embedded ? "\nReady: vector search over the chunks and over the rule nodes." : `\nReady, with full-text search only. For vector search run:  npm install @huggingface/transformers   then this again.\n(${embedder.why})`);
process.exit(0);
