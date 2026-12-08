// A runner: walks a player around the edge of a square, at a steady rate.
// No DOM and no network in here. It is given a way to move and a way to ask
// where the player is, so the same code drives a page or a headless client.

import { WIDTH, HEIGHT } from "./room.mjs";

// The cells on the edge of a size-by-size square, clockwise from its top-left.
export function loopCells(ox, oy, size) {
  const n = size - 1, cells = [];
  for (let i = 0; i < n; i++) cells.push([ox + i, oy]);
  for (let i = 0; i < n; i++) cells.push([ox + n, oy + i]);
  for (let i = 0; i < n; i++) cells.push([ox + n - i, oy + n]);
  for (let i = 0; i < n; i++) cells.push([ox, oy + n - i]);
  return cells;
}

// Starts walking. `player` is { move(dx, dy), me() }. Returns { stop(), done }.
// The square's top-left is where the player stands, pulled in from the walls
// if it would not fit. Steps are scheduled against the clock, not against the
// previous step, so a slow tick is made up and the rate holds.
export function startRunner(player, { size = 3, rate = 4, seconds = 60, onTick = null } = {}) {
  if (size < 2 || size > Math.min(WIDTH, HEIGHT)) throw new Error(`size must be 2 to ${Math.min(WIDTH, HEIGHT)}`);
  if (!(rate > 0 && rate <= 20)) throw new Error("rate must be above 0 and at most 20 steps a second");
  const start = player.me();
  if (!start) throw new Error("the player is not in the room yet");
  const ox = Math.min(start.x, WIDTH - size), oy = Math.min(start.y, HEIGHT - size);
  const cells = loopCells(ox, oy, size);

  const interval = 1000 / rate, t0 = Date.now();
  let steps = 0, next = 0, stopped = false, timer = null, finish;
  const done = new Promise(r => { finish = r; });

  // One step toward a cell, along x first. Returns false once standing on it.
  const stepToward = ([tx, ty]) => {
    const p = player.me();
    const dx = Math.sign(tx - p.x), dy = dx ? 0 : Math.sign(ty - p.y);
    if (!dx && !dy) return false;
    player.move(dx, dy);
    return true;
  };
  const end = () => { stopped = true; clearTimeout(timer); finish({ steps, seconds: (Date.now() - t0) / 1000 }); };

  const tick = () => {
    if (stopped) return;
    const elapsed = Date.now() - t0;
    if (seconds && elapsed >= seconds * 1000) return end();
    // Walk to the loop's first cell, then go round. `next` is the cell being headed for.
    if (!stepToward(cells[next])) { next = (next + 1) % cells.length; stepToward(cells[next]); }
    steps++;
    if (onTick) onTick({ steps, elapsed, at: player.me() });
    timer = setTimeout(tick, Math.max(0, t0 + steps * interval - Date.now()));
  };
  timer = setTimeout(tick, 0);
  return { stop: end, done, cells };
}
