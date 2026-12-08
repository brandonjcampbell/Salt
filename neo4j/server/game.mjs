// The room game's server.
//
//   node server/game.mjs            state in Aura (reads .env)
//   node server/game.mjs --memory   state in memory, for trying it offline
//
// It serves the page, and it is the only thing that talks to Aura, so the
// database password never reaches a browser. It keeps the global graph's
// triples in memory in seq order and tops them up from Aura a few times a
// second, so any number of players costs Aura one query per tick.
//
// Listens on 127.0.0.1 only. There is no sign-in: a player is whoever the
// page says it is. That is fine on one machine and wrong anywhere else.

import http from "node:http";
import { randomBytes } from "node:crypto";
import { writeFileSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { memoryGlobal } from "../engine/sync.mjs";
import { publishRoom } from "../game/room.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 8787);
const TICK_MS = 250;
const AUTHOR_RE = /^[A-Za-z0-9][A-Za-z0-9_.@-]{0,39}$/;
// Where this server says how to reach it, for scripts/reset.mjs. The token
// in it is what lets a caller wipe the world: a web page cannot read a file.
const STATE_FILE = process.env.NEOSALT_SERVER_FILE || path.join(ROOT, ".neosalt-server.json");
const RESET_TOKEN = randomBytes(24).toString("hex");

let global, where;
if (process.argv.includes("--memory")) {
  global = memoryGlobal(); where = "memory";
} else {
  const { connect, loadEnv } = await import("./aura.mjs");
  const { auraGlobal } = await import("./push.mjs");
  loadEnv(path.join(ROOT, ".env"));
  global = auraGlobal(connect()); where = "Aura";
}

// The log: every triple in the global graph, in seq order.
let log = [];
// Which life of the graph this is. A client says which one it is in on every
// call; one that is still in an old life is told so and gets nothing else.
let epoch = null;
let refreshing = null;
function refresh() {
  if (!refreshing) {
    const during = epoch;
    refreshing = (async () => {
      const cursor = log.length ? log[log.length - 1].seq : 0;
      const rows = await global.pull(cursor);
      if (epoch === during) for (const row of rows) log.push(row);   // not if the world was reset meanwhile
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}
// Wipe the world and start a new one: everything in the global graph goes,
// the room is published again, and every connected player is booted, because
// from now on their epoch is the wrong one.
let resetting = null;
function resetWorld() {
  if (!resetting) {
    resetting = (async () => {
      if (refreshing) await refreshing.catch(() => {});
      const out = await global.reset();
      log = [];
      epoch = out.epoch;
      const seeded = await publishRoom(global);
      await refresh();
      console.log(`world reset: ${out.removed} removed; new epoch ${epoch}; room published (${seeded.pushed} triples)`);
      return { epoch, removed: out.removed, head: log.length ? log[log.length - 1].seq : 0 };
    })().finally(() => { resetting = null; });
  }
  return resetting;
}
// Rows above a cursor. The log is in seq order with no gaps, so this is a slice.
function above(cursor) {
  let lo = 0, hi = log.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (log[mid].seq > cursor) hi = mid; else lo = mid + 1; }
  return log.slice(lo);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
                ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
async function serveFile(res, urlPath) {
  const rel = urlPath === "/" ? "game/index.html" : urlPath.replace(/^\/+/, "");
  const file = path.resolve(ROOT, rel);
  const allowed = ["engine", "game"].some(d => file.startsWith(path.join(ROOT, d) + path.sep));
  if (!allowed || !TYPES[path.extname(file)]) return send(res, 404, { error: "not found" });
  try {
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-store" });
    res.end(data);
  } catch { send(res, 404, { error: "not found" }); }
}
function send(res, status, body) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (epoch) headers["X-Neosalt-Epoch"] = epoch;
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 1e6) { reject(new Error("body too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(new Error("body is not JSON")); } });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname === "/api/reset" && req.method === "POST") {
      if (req.headers["x-neosalt-token"] !== RESET_TOKEN) return send(res, 403, { error: "not allowed" });
      return send(res, 200, await resetWorld());
    }
    if (url.pathname.startsWith("/api/")) {
      if (resetting) await resetting.catch(() => {});
      const theirs = req.headers["x-neosalt-epoch"];
      if (theirs && theirs !== epoch) return send(res, 409, { reset: true, epoch, error: "the world was reset" });
      if (!theirs && req.method === "POST") return send(res, 400, { error: "pull before you push" });
    }
    if (url.pathname === "/api/pull" && req.method === "GET") {
      return send(res, 200, above(Number(url.searchParams.get("cursor")) || 0));
    }
    if (url.pathname === "/api/head" && req.method === "GET") {
      return send(res, 200, { head: log.length ? log[log.length - 1].seq : 0, where, epoch });
    }
    if (url.pathname === "/api/push" && req.method === "POST") {
      const { author, triples = [], firings = [], patterns = [] } = await readBody(req);
      if (typeof author !== "string" || !AUTHOR_RE.test(author)) return send(res, 400, { error: "bad player name" });
      const out = await global.push(author, triples, firings, patterns);
      await refresh();   // so the pusher's next pull includes what it just sent
      return send(res, 200, out);
    }
    if (req.method === "GET") return serveFile(res, url.pathname);
    send(res, 405, { error: "method not allowed" });
  } catch (e) {
    send(res, 400, { error: e.message });
  }
});

console.log(`state: ${where}`);
epoch = await global.epoch();
const seeded = await publishRoom(global);
await refresh();
console.log(`room published (${seeded.pushed} new triples); the graph holds ${log.length}`);
const timer = setInterval(() => refresh().catch(e => console.error("refresh failed:", e.message)), TICK_MS);
server.listen(PORT, "127.0.0.1", () => {
  writeFileSync(STATE_FILE, JSON.stringify({ url: `http://127.0.0.1:${PORT}`, token: RESET_TOKEN, pid: process.pid }), { mode: 0o600 });
  console.log(`\nopen  http://localhost:${PORT}/?player=yourname`);
  console.log(`wipe  node scripts/reset.mjs\n`);
});
const shutdown = () => {
  clearInterval(timer);
  try { rmSync(STATE_FILE, { force: true }); } catch { /* nothing to tidy */ }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
