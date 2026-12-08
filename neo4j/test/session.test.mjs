import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryGlobal } from "../engine/sync.mjs";
import { publishRoom, RoomClient, WIDTH } from "../game/room.mjs";
import { openSession } from "../electron/session.mjs";
import { fakeRelate as relate } from "./fake-relate.mjs";

// The desktop session, without Electron and with a stand-in for Relate.

let n = 0;
const fresh = () => `mem://session-${++n}`;
// A global that can be switched off, like a server that has gone away.
function switchable(global) {
  const g = { down: false };
  for (const k of ["push", "pull", "head", "firing", "premises"]) {
    g[k] = async (...args) => { if (g.down) throw new Error("fetch failed"); return global[k](...args); };
  }
  g.where = async () => { if (g.down) throw new Error("fetch failed"); return "memory"; };
  return g;
}
async function room() { const global = memoryGlobal(); await publishRoom(global); return global; }
const open = (player, storePath, global, onState) =>
  openSession({ player, storePath, relate, global, tickMs: 1e9, onState });
const at = (s, who) => { const p = new Map(s.positions).get(who); return p && [p.x, p.y]; };
const row = (s, label) => (s.extra.find(([l]) => l === label) || [])[1];
const settle = async (session) => { await session.client.queue; await session.tick(); };

test("a first session enters the room and keeps its chunk", async () => {
  const global = switchable(await room()), path = fresh();
  const s = open("ann", path, global);
  const state = await s.start();
  assert.equal(state.me, "ann");
  assert.ok(at(state, "ann"), "ann is on a cell");
  assert.equal(state.online, true);
  assert.equal(row(state, "Opened"), "new");
  assert.match(row(state, "Pulled on start"), /^\d+ triples$/);
  assert.match(row(state, "Saved"), /times/);
  assert.equal(state.where, "memory");
  await s.stop();
  assert.ok(relate._peek(path).triples.size > 100, "the room and ann's step are in the chunk");
});

test("the state is plain data that can cross to a window", async () => {
  const global = await room(), s = open("ann", fresh(), global);
  const state = await s.start();
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  await s.stop();
});

test("a move is drawn at once, pushed, and saved", async () => {
  const global = await room(), path = fresh(), seen = [];
  const s = open("ann", path, global, (st) => seen.push(st));
  const before = at(await s.start(), "ann");
  const dx = before[0] + 1 < WIDTH ? 1 : -1;
  seen.length = 0;
  assert.equal(s.move(dx, 0), true);
  assert.deepEqual(at(seen[0], "ann"), [before[0] + dx, before[1]], "the first state after the move already shows it");
  await settle(s);
  const mine = new Map(s.state().positions).get("ann");
  assert.ok(mine.seq > 0);
  await s.stop();
  const stored = [...relate._peek(path).triples.values()].find(t => t.subject === mine.step && t.pred === "AT#room");
  assert.equal(stored.seq, mine.seq, "the chunk has the step with its seq");
});

test("only one-cell moves are accepted", async () => {
  const global = await room(), s = open("ann", fresh(), global);
  await s.start();
  for (const [dx, dy] of [[1, 1], [0, 0], [2, 0], [NaN, 0], ["1", 0]]) assert.equal(s.move(dx, dy), false);
  await s.stop();
});

test("a returning session opens where it left off and pulls only what is new", async () => {
  const global = await room(), path = fresh();
  const a = open("ann", path, global);
  await a.start();
  a.move(at(a.state(), "ann")[0] + 1 < WIDTH ? 1 : -1, 0);
  await settle(a);
  const left = at(a.state(), "ann"), T = a.state().T;
  await a.stop();

  // Someone else plays while ann is away.
  const bob = new RoomClient("bob", global);
  await bob.sync(); bob.spawn(); await bob.flush();

  const asked = [];
  const watched = { ...global, pull: (c) => { asked.push(c); return global.pull(c); } };
  const b = open("ann", path, watched);
  const state = await b.start();
  assert.deepEqual(at(state, "ann"), left);
  assert.match(row(state, "Opened"), new RegExp(`as of T ${T}$`));
  assert.equal(asked[0], T, "asked only for what is above its T");
  assert.equal(row(state, "Pulled on start"), `${(await global.head()) - T} triples`);
  assert.ok(at(state, "bob"), "and sees who arrived meanwhile");
  await b.stop();
});

test("with the server gone, a returning player still sees the room and can move", async () => {
  const global = switchable(await room()), path = fresh();
  const a = open("ann", path, global);
  await a.start();
  const home = at(a.state(), "ann");
  await a.stop();

  global.down = true;
  const b = open("ann", path, global);
  const state = await b.start();
  assert.equal(state.online, false);
  assert.match(state.error, /not reachable.*own chunk/);
  assert.deepEqual(at(state, "ann"), home, "drawn from the chunk");
  const dx = home[0] + 1 < WIDTH ? 1 : -1;
  assert.equal(b.move(dx, 0), true);
  await b.client.queue;
  assert.deepEqual(at(b.state(), "ann"), [home[0] + dx, home[1]]);
  assert.equal(row(b.state(), "Waiting to push"), "3 triples");
  await b.stop();
});

test("moves made offline survive a restart and go up when the server is back", async () => {
  const inner = await room(), global = switchable(inner), path = fresh();
  const a = open("ann", path, global);
  await a.start();
  const home = at(a.state(), "ann"), dx = home[0] + 1 < WIDTH ? 1 : -1;
  global.down = true;
  a.move(dx, 0);
  await a.client.queue;
  await a.stop();                                   // closed while still offline
  const headBefore = await inner.head();

  const b = open("ann", path, global);              // reopened, still offline
  await b.start();
  assert.deepEqual(at(b.state(), "ann"), [home[0] + dx, home[1]], "the offline move was saved");
  assert.equal(await inner.head(), headBefore, "and has not been pushed");

  global.down = false;                              // the server comes back
  await b.tick();
  assert.equal(b.state().online, true);
  assert.equal(b.state().error, "");
  assert.equal(await inner.head(), headBefore + 3);
  assert.ok(new Map(b.state().positions).get("ann").seq > headBefore);
  assert.equal(row(b.state(), "Waiting to push"), undefined);
  await b.stop();
});

test("a brand-new player cannot start without the server, and says so", async () => {
  const global = switchable(await room());
  global.down = true;
  const s = open("zed", fresh(), global);
  const state = await s.start();
  assert.equal(at(state, "zed"), undefined);
  assert.match(state.error, /has not been in the room before/);
  assert.equal(s.move(1, 0), false);
  global.down = false;
  await s.tick();
  assert.ok(at(s.state(), "zed"), "enters once the server is there");
  await s.stop();
});

test("a chunk from before a reset stops the session with a clear message", async () => {
  const global = await room(), path = fresh();
  const a = open("ann", path, global);
  await a.start();
  await a.stop();
  const b = open("ann", path, memoryGlobal());      // the global graph has started again
  const state = await b.start();
  assert.match(state.error, /was reset.*Delete/);
  assert.equal(b.move(1, 0), false);
  await b.stop();
});

test("two sessions see each other and exchange a hi", async () => {
  const global = await room();
  const a = open("ann", fresh(), global), b = open("bob", fresh(), global);
  await a.start(); await b.start(); await a.tick();
  const target = at(a.state(), "bob");
  for (let guard = 0; guard < 40; guard++) {
    const p = at(a.state(), "ann");
    const dx = Math.sign(target[0] - p[0]), dy = dx ? 0 : Math.sign(target[1] - p[1]);
    if (!dx && !dy) break;
    a.move(dx, dy); await settle(a);
  }
  for (let i = 0; i < 2; i++) { await settle(b); await settle(a); }
  assert.deepEqual(a.state().outbox.map(m => `${m.from}>${m.to}:${m.text}`), ["ann>bob:hi"]);
  assert.deepEqual(a.state().inbox.map(m => `${m.from}>${m.to}:${m.text}`), ["bob>ann:hi"]);
  assert.deepEqual(b.state().inbox.map(m => m.id), a.state().outbox.map(m => m.id));
  await a.stop(); await b.stop();
});
