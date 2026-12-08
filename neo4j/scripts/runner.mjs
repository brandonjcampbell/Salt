// A headless player that walks a square loop in the room.
//
//   node scripts/runner.mjs
//   node scripts/runner.mjs --player runner --size 3 --rate 4 --seconds 60
//
//   --player   name to play as                (default: runner)
//   --size     side of the square, in cells   (default: 3)
//   --rate     steps a second                 (default: 4)
//   --seconds  how long to run; 0 for until Ctrl+C   (default: 60)
//   --server   the game server                (default: http://localhost:8787)
//   --store    keep the runner's chunk in Relate at this path, e.g. ./runner.rl
//              (needs: npm install @relate/relate). Without it the chunk is
//              in memory and every run starts by pulling the whole graph.
//
// The game server must be running. Every step is three triples in the global
// graph, so 4 steps a second is 12 triples a second: about 43,000 an hour.
// That is why it stops by itself unless told otherwise.

import { RoomClient, httpGlobal } from "../game/room.mjs";
import { startRunner } from "../game/runner.mjs";
import { unpushed } from "../engine/sync.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const player = arg("player", "runner");
const size = Number(arg("size", 3)), rate = Number(arg("rate", 4)), seconds = Number(arg("seconds", 60));
const server = arg("server", "http://localhost:8787").replace(/\/$/, "");

const storePath = arg("store", null);
const saves = { n: 0, ms: 0 };
let chunk = null;
if (storePath) {
  const { createRequire } = await import("node:module");
  const { openChunk } = await import("../engine/relate-store.mjs");
  let relate;
  try { relate = createRequire(import.meta.url)("@relate/relate"); }
  catch { console.error("--store needs Relate. Install it with: npm install @relate/relate"); process.exit(1); }
  chunk = openChunk({ path: storePath, author: player, relate });
  console.log(chunk.restored
    ? `chunk ${storePath}: ${chunk.graph.contexts.length} triples, as of T ${chunk.graph.asOf}`
    : `chunk ${storePath}: new`);
}
const net = httpGlobal(server, { epoch: chunk ? chunk.extra.epoch || null : null });
const booted = (e) => {
  console.error(`\n${player} was booted: the world was reset.` +
    (storePath ? ` ${storePath} is from the old world; delete it before running again.` : ""));
  process.exit(3);
};
const client = new RoomClient(player, net,
  chunk ? { graph: chunk.graph, onChange: () => { const t = Date.now(); chunk.save(); saves.n++; saves.ms += Date.now() - t; } } : {});
const pulledFrom = client.graph.asOf;
try {
  const added = await client.sync();
  if (chunk) console.log(`pulled ${added} triples above T ${pulledFrom}`);
  if (chunk && !chunk.extra.epoch && net.epoch()) { chunk.extra.epoch = net.epoch(); chunk.save(); }
} catch (e) {
  if (e.reset) booted(e);
  if (/was reset/.test(e.message)) console.error(e.message + (storePath ? ` Delete ${storePath} to do that.` : ""));
  else console.error(`cannot reach the game server at ${server}. Start it with: node server/game.mjs`);
  process.exit(1);
}
client.spawn();
await client.flush();

let failures = 0;
const me = {
  me: () => client.me(),
  move: (dx, dy) => {
    const moved = client.move(dx, dy);
    // Not awaited: pushes queue behind each other, and a slow one carries
    // the steps taken while it was in flight.
    client.flush().catch((e) => { if (e.reset) booted(e); if (++failures <= 3) console.error("push failed:", e.message); });
    return moved;
  },
};

const start = client.me();
console.log(`${player} at ${start.x}, ${start.y}: a ${size}x${size} loop at ${rate} steps a second` +
            (seconds ? ` for ${seconds}s` : " until Ctrl+C"));
let lastReport = 0;
const run = startRunner(me, {
  size, rate, seconds,
  onTick: ({ steps, elapsed, at }) => {
    if (elapsed - lastReport < 1000) return;
    lastReport = elapsed;
    const waiting = unpushed(client.graph).length;
    const push = client.lastPush ? `last push ${client.lastPush.triples} triples in ${client.lastPush.ms} ms` : "no push yet";
    console.log(`${String(Math.round(elapsed / 1000)).padStart(4)}s  step ${steps}  at ${at.x}, ${at.y}  T ${client.graph.asOf}  ` +
                `${waiting} triples waiting  ${push}`);
  },
});
process.on("SIGINT", () => run.stop());

const result = await run.done;
await client.flush().catch(() => {});
await client.sync().catch(() => {});
console.log(`\n${result.steps} steps in ${result.seconds.toFixed(1)}s (${(result.steps / result.seconds).toFixed(2)} a second). ` +
            `${unpushed(client.graph).length ? "Some steps were not pushed." : "All pushed."} T is ${client.graph.asOf}.`);
if (chunk) {
  console.log(`chunk saved ${saves.n} times, ${saves.n ? (saves.ms / saves.n).toFixed(1) : 0} ms each on average. ` +
              `It holds ${client.graph.contexts.length} triples; ${client.outbox().length} hi sent, ${client.inbox().length} received.`);
}
process.exit(failures ? 1 : 0);
