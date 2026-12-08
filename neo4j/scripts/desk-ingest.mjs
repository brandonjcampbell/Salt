// Puts the support desk into Aura: the policy desk's bundle through salt, and the help centre as documents and chunks
// with a vector index, each chunk linked to the fare it is about. Safe to run again.
//
//   node scripts/desk-ingest.mjs            (reads .env)        --size 50 adds fifty further fares and their pages
//
// For vector search:  npm install @huggingface/transformers   (the model, about 90 MB, downloads on first use)
import { loadEnv, connect } from "../server/aura.mjs";
import { auraGlobal } from "../server/push.mjs";
import { ingest, embedder } from "../demo/desk/graphrag.mjs";
loadEnv();
const i = process.argv.indexOf("--size"), size = i < 0 ? 0 : Number(process.argv[i + 1]);
const db = connect();
// (the desk's bundle goes to the desk's world in the record, beside what the desk app records there)
const out = await ingest(db, auraGlobal(db, { world: "desk" }), { size, log: (m) => console.log("  " + m) });
console.log(out.embedded ? "\nReady: vector search over the help centre, joined to the policy graph." : `\nReady, with full-text search only. For vector search run:  npm install @huggingface/transformers   then this again.\n(${embedder.why})`);
process.exit(0);
