import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { memoryGlobal } from "../engine/sync.mjs";
import { RoomClient, httpGlobal, publishRoom, WorldReset, WIDTH } from "../game/room.mjs";
import { openSession } from "../electron/session.mjs";
import { fakeRelate as relate } from "./fake-relate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let port = 8900 + Math.floor(Math.random() * 500);

// The real game server, in memory mode, as its own process.
async function startServer() {
  const p = ++port, file = path.join(tmpdir(), `neosalt-server-${process.pid}-${p}.json`);
  const child = spawn(process.execPath, [path.join(ROOT, "server/game.mjs"), "--memory"],
    { env: { ...process.env, PORT: String(p), NEOSALT_SERVER_FILE: file }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", d => { out += d; }); child.stderr.on("data", d => { out += d; });
  for (let i = 0; i < 100 && !out.includes("open  http"); i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(out.includes("open  http"), `server did not start:\n${out}`);
  const base = `http://127.0.0.1:${p}`;
  const reset = (token = JSON.parse(readFileSync(file, "utf8")).token) =>
    fetch(`${base}/api/reset`, { method: "POST", headers: { "X-Neosalt-Token": token } });
  return { base, file, reset, output: () => out, stop: () => new Promise(r => { child.once("exit", r); child.kill("SIGTERM"); }) };
}
async function join(base, name, opts) {
  const c = new RoomClient(name, httpGlobal(base, opts));
  await c.sync(); c.spawn(); await c.flush();
  return c;
}

test("reset wipes the world, publishes the room again, and starts a new epoch", async () => {
  const s = await startServer();
  try {
    const ann = await join(s.base, "ann");
    ann.move(ann.me().x + 1 < WIDTH ? 1 : -1, 0); await ann.flush();
    const before = await fetch(`${s.base}/api/head`).then(r => r.json());
    const res = await s.reset();
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.ok(body.removed >= before.head);
    assert.notEqual(body.epoch, before.epoch);
    const after = await fetch(`${s.base}/api/head`).then(r => r.json());
    assert.equal(after.epoch, body.epoch);
    assert.ok(after.head > 0 && after.head < before.head, "only the room is there, numbered from 1 again");
    const rows = await fetch(`${s.base}/api/pull?cursor=0`).then(r => r.json());
    assert.equal(rows[0].seq, 1);
    assert.ok(rows.every(r => r.author === "room"), "no player's triples survive");
  } finally { await s.stop(); }
});

test("a connected player is booted: nothing more comes down, and nothing they send goes in", async () => {
  const s = await startServer();
  try {
    const ann = await join(s.base, "ann");
    await s.reset();
    await assert.rejects(ann.sync(), (e) => e instanceof WorldReset && e.reset === true);
    ann.move(ann.me().x + 1 < WIDTH ? 1 : -1, 0);
    await assert.rejects(ann.flush(), WorldReset);
    const rows = await fetch(`${s.base}/api/pull?cursor=0`).then(r => r.json());
    assert.ok(rows.every(r => r.author === "room"), "the booted player's move did not reach the new world");
  } finally { await s.stop(); }
});

test("after a reset a player can join again and starts from nothing", async () => {
  const s = await startServer();
  try {
    const old = await join(s.base, "ann");
    old.move(old.me().x + 1 < WIDTH ? 1 : -1, 0); await old.flush();
    await s.reset();
    const again = await join(s.base, "ann");
    assert.ok(again.me(), "back in the room");
    assert.equal(again.graph.contexts.filter(c => c.author === "ann" && c.name === "AT#room").length, 1, "with one step, not her old ones");
    const bob = await join(s.base, "bob");
    await again.sync();
    assert.ok(again.positions().get("bob"), "and the new world works as before");
  } finally { await s.stop(); }
});

test("a chunk kept from the old world is refused by the new one", async () => {
  const s = await startServer();
  try {
    const before = (await fetch(`${s.base}/api/head`).then(r => r.json())).epoch;
    await s.reset();
    // A client that comes back saying which world its chunk is from.
    const stale = new RoomClient("ann", httpGlobal(s.base, { epoch: before }));
    await assert.rejects(stale.sync(), WorldReset);
  } finally { await s.stop(); }
});

test("only the holder of the server's token can reset", async () => {
  const s = await startServer();
  try {
    assert.equal((await s.reset("guess")).status, 403);
    assert.equal((await fetch(`${s.base}/api/reset`, { method: "POST" })).status, 403);
    const ann = await join(s.base, "ann");
    await ann.sync();                                  // still in the same world
    assert.ok(existsSync(s.file));
  } finally { await s.stop(); }
});

test("a push from a client that never pulled is refused", async () => {
  const s = await startServer();
  try {
    const res = await fetch(`${s.base}/api/push`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author: "ann", triples: [] }) });
    assert.equal(res.status, 400);
  } finally { await s.stop(); }
});

test("the reset script goes through a running server", async () => {
  const s = await startServer();
  try {
    await join(s.base, "ann");
    const child = spawn(process.execPath, [path.join(ROOT, "scripts/reset.mjs")],
      { env: { ...process.env, NEOSALT_SERVER_FILE: s.file }, stdio: ["ignore", "pipe", "pipe"] });
    let out = ""; child.stdout.on("data", d => { out += d; }); child.stderr.on("data", d => { out += d; });
    const code = await new Promise(r => child.once("exit", r));
    assert.equal(code, 0, out);
    assert.match(out, /world reset through the game server/);
    assert.match(out, /players have been booted/);
    assert.match(s.output(), /world reset: \d+ removed/);
  } finally { await s.stop(); }
});

// --- the desktop session ------------------------------------------------------

let n = 0;
const fresh = () => `mem://reset-${++n}`;
// A global that can be reset under its clients, as the server's can.
function resettable(inner) {
  let epoch = "one";
  const g = { resetWorld: async () => { await inner.reset(); await publishRoom(inner); epoch = "two"; } };
  const guard = (mine) => { if (mine.epoch !== epoch) throw new WorldReset(epoch); };
  g.connect = (startEpoch = null) => {
    const me = { epoch: startEpoch };
    const call = (fn) => async (...a) => { if (me.epoch === null) me.epoch = epoch; guard(me); return fn(...a); };
    return { push: call(inner.push), pull: call(inner.pull), head: call(inner.head),
             where: call(async () => "memory"), firing: inner.firing, premises: inner.premises, epoch: () => me.epoch };
  };
  return g;
}

test("a desktop session is booted by a reset, stops, and does not save over anything", async () => {
  const inner = memoryGlobal(); await publishRoom(inner);
  const world = resettable(inner), storePath = fresh(), epochs = [];
  const s = openSession({ player: "ann", storePath, relate, global: world.connect(), tickMs: 1e9, onEpoch: (e) => epochs.push(e) });
  const first = await s.start();
  assert.equal(first.booted, false);
  assert.deepEqual(epochs, ["one"], "the chunk now knows which world it is from");
  assert.equal(s.chunk.extra.epoch, "one");

  await world.resetWorld();
  await s.tick();
  const state = s.state();
  assert.equal(state.booted, true);
  assert.match(state.error, /world was reset/i);
  assert.equal(s.move(1, 0), false, "a booted player cannot move");
  const saved = relate._peek(storePath).triples.size;
  await s.stop();
  assert.equal(relate._peek(storePath).triples.size, saved);
});

test("a move made just as the world is reset boots the session too", async () => {
  const inner = memoryGlobal(); await publishRoom(inner);
  const world = resettable(inner);
  const s = openSession({ player: "ann", storePath: fresh(), relate, global: world.connect(), tickMs: 1e9 });
  await s.start();
  await world.resetWorld();
  const p = new Map(s.state().positions).get("ann");
  assert.equal(s.move(p.x + 1 < WIDTH ? 1 : -1, 0), true);
  await s.client.queue;
  assert.equal(s.state().booted, true);
  assert.equal((await inner.pull(0)).every(r => r.author === "room"), true, "and the move never reached the new world");
  await s.stop();
});

test("a stored chunk says which world it came from, and is refused in the next", async () => {
  const inner = memoryGlobal(); await publishRoom(inner);
  const world = resettable(inner), storePath = fresh();
  const a = openSession({ player: "ann", storePath, relate, global: world.connect(), tickMs: 1e9 });
  await a.start(); await a.stop();
  assert.equal(JSON.parse(relate._peek(storePath).meta).extra.epoch, "one");

  await world.resetWorld();
  const b = openSession({ player: "ann", storePath, relate, global: world.connect("one"), tickMs: 1e9 });
  const state = await b.start();
  assert.equal(state.booted, true);
  await b.stop();
});
