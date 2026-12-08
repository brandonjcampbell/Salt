// One player's session in the desktop app: a Relate chunk, the salt engine on
// it, and sync with the game server. No Electron in here, so it can be tested
// and reused; electron/main.mjs puts a window on it.
//
// The chunk is the player's own copy of the world. The session opens it, pulls
// what is above its T, and from then on keeps it saved. If the server cannot
// be reached, a player who has been here before still sees the room as their
// chunk has it and can move; those moves are saved, and go up when the server
// is back.

import { RoomClient, httpGlobal, WIDTH, HEIGHT } from "../game/room.mjs";
import { unpushed } from "../engine/sync.mjs";
import { openChunk } from "../engine/relate-store.mjs";

export function openSession({ player, server = "http://localhost:8787", storePath, relate,
                              global = null, tickMs = 300, onState = () => {}, onEpoch = () => {} }) {
  const chunk = openChunk({ path: storePath, author: player, relate });
  // The chunk remembers which life of the global graph it was cloned from,
  // and the client says so on every call.
  if (!global) global = httpGlobal(server, { epoch: chunk.extra.epoch || null });
  const opened = { restored: chunk.restored, T: chunk.graph.asOf, triples: chunk.graph.contexts.length };
  const saves = { n: 0, ms: 0 };
  const client = new RoomClient(player, global, {
    graph: chunk.graph,
    onChange: () => { const t = Date.now(); chunk.save(); saves.n++; saves.ms += Date.now() - t; },
  });

  let where = "", online = false, error = "", pulledOnStart = null, entered = false, dead = false, timer = null;
  let booted = false;
  const emit = () => { try { onState(state()); } catch { /* a closed window must not stop the session */ } };

  function state() {
    const g = client.graph, waiting = unpushed(g).length;
    const extra = [
      ["Chunk", storePath],
      ["Chunk holds", `${g.contexts.length} triples`],
      ["Opened", opened.restored ? `${opened.triples} triples, as of T ${opened.T}` : "new"],
      ["Pulled on start", pulledOnStart === null ? "not yet" : `${pulledOnStart} triples`],
      ["Saved", saves.n ? `${saves.n} times, ${(saves.ms / saves.n).toFixed(1)} ms each` : "not yet"],
      ["Server", online ? "connected" : "not reachable"],
    ];
    if (waiting) extra.push(["Waiting to push", `${waiting} triples`]);
    return {
      me: player, width: WIDTH, height: HEIGHT, where: where || (online ? "" : "this chunk only"), T: g.asOf,
      positions: [...client.positions()], inbox: client.inbox(), outbox: client.outbox(),
      lastPush: client.lastPush, error, extra, online, booted,
    };
  }

  async function tick() {
    if (dead) return;
    try {
      const added = await client.sync();
      if (pulledOnStart === null) pulledOnStart = added;
      if (!entered) { client.spawn(); await client.flush(); entered = true; }
      if (!where && global.where) where = await global.where();
      if (!chunk.extra.epoch && global.epoch && global.epoch()) {
        chunk.extra.epoch = global.epoch();
        chunk.save();
        onEpoch(chunk.extra.epoch);
      }
      online = true; error = "";
    } catch (e) {
      online = false;
      if (e.reset) {
        // Booted. The world this chunk came from is gone.
        booted = true; dead = true; clearInterval(timer);
        error = e.message;
      } else if (/was reset/.test(e.message)) {
        // Nothing this chunk holds can be trusted against the new graph.
        error = `${e.message} Delete ${storePath} to do that.`;
        dead = true; clearInterval(timer);
      } else {
        error = client.me()
          ? "The game server is not reachable. You are on your own chunk; moves are saved and will be sent when it is back."
          : "The game server is not reachable, and this player has not been in the room before. Start it with: node server/game.mjs";
      }
    }
    emit();
  }

  // Move one cell. True if the player moved. The step is in the chunk at
  // once; the push follows, or waits for the server.
  function move(dx, dy) {
    if (dead || ![-1, 0, 1].includes(dx) || ![-1, 0, 1].includes(dy) || (dx !== 0) === (dy !== 0)) return false;
    if (!client.move(dx, dy)) return false;
    emit();
    client.flush().then(() => { emit(); }, (e) => {
      online = false;
      if (e.reset) { booted = true; dead = true; clearInterval(timer); error = e.message; }
      emit();
    });
    return true;
  }

  async function start() {
    await tick();
    if (!dead) { timer = setInterval(tick, tickMs); if (timer.unref) timer.unref(); }   // the window keeps the app alive, not this
    return state();
  }
  // Stops syncing and writes anything not yet saved.
  async function stop() {
    dead = true; clearInterval(timer);
    await client.queue;
    if (!booted) chunk.save();
  }

  return { start, stop, state, move, tick, client, chunk };
}
