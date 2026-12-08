// Blow away the world and boot the players.
//
//   node scripts/reset.mjs                  the shared world (the room's)
//   node scripts/reset.mjs --world deid     another app's world: deid, desk, airline
//   node scripts/reset.mjs --everything     every node and relationship in the database: every world, and the corpus
//                                           graphs the retrievers read (re-ingest them after). Constraints and indexes stay.
//
// Deletes that world's records from the global graph (its triples, its firings, and any concept left joined to
// nothing), starts a new epoch for it, and for the shared world publishes the room again. Other worlds and the corpus
// graphs the retrievers read are not touched. Every connected player is booted:
// their client is told the world was reset, stops, and must rejoin, which
// starts them from nothing. Chunks kept from the old world are refused.
//
// If the game server is running, it does the work, so its own copy of the
// graph is reset with it. If it is not, this talks to Aura directly, and
// players are booted when they next reach a server.
//
// There is no undo.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATE_FILE = process.env.NEOSALT_SERVER_FILE || path.join(ROOT, ".neosalt-server.json");

async function viaServer() {
  if (!existsSync(STATE_FILE)) return null;
  let info;
  try { info = JSON.parse(readFileSync(STATE_FILE, "utf8")); } catch { return null; }
  try {
    const res = await fetch(`${info.url}/api/reset`, { method: "POST", headers: { "X-Neosalt-Token": info.token } });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body;
  } catch (e) {
    if (e.cause && e.cause.code === "ECONNREFUSED") return null;   // a file left by a server that has gone
    throw e;
  }
}

const wi = process.argv.indexOf("--world"), world = wi > 0 ? process.argv[wi + 1] : "shared";
if (process.argv.includes("--everything")) {
  const { connect, loadEnv } = await import("../server/aura.mjs");
  loadEnv(path.join(ROOT, ".env"));
  const db = connect(); let removed = 0;
  for (;;) { const out = await db.run("MATCH (n) WITH n LIMIT 5000 DETACH DELETE n RETURN count(*) AS n"); removed += Number(out[0].n); if (!Number(out[0].n)) break; }
  console.log(`Aura emptied: ${removed} nodes removed, with every relationship. Constraints and indexes are kept.`);
  process.exit(0);
}
const done = world === "shared" ? await viaServer() : null;
if (done) {
  console.log(`world reset through the game server: ${done.removed} triples removed.`);
  console.log(`new epoch ${done.epoch}; the room is published again (T ${done.head}). Connected players have been booted.`);
} else {
  const { connect, loadEnv } = await import("../server/aura.mjs");
  const { auraGlobal } = await import("../server/push.mjs");
  loadEnv(path.join(ROOT, ".env"));
  const out = await auraGlobal(connect(), { world }).reset();
  console.log(`${world === "shared" ? "no game server running, so " : ""}the ${world} world was reset in Aura directly: ${out.removed} records removed. Other worlds were not touched.`);
  if (world === "shared") console.log(`new epoch ${out.epoch}. Start the server to publish the room; players are booted when they reach it.`);
}
