// The room as a desktop app. One window is one player.
//
//   npm install --save-dev electron
//   npm run play -- --player brandon
//
//   --player   who you are                          (required)
//   --server   the game server                      (default: http://localhost:8787)
//   --store    where this player's chunk is kept    (default: under ./chunks, one
//              file for each life of the world; a chunk from a world that has
//              been reset is removed)
//
// The main process holds the player's working chunk in Relate and runs the
// salt engine on it. The window draws what it is told and sends moves back.
// The game server is still the only thing that talks to Aura.

import { app, BrowserWindow, ipcMain, protocol } from "electron";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { openSession } from "./session.mjs";

// Say what is happening at each stage, so a start that stalls shows where.
const t0 = Date.now();
const stage = (what) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${what}`);
process.on("uncaughtException", (e) => { console.error("failed:", e.stack || e.message); process.exit(1); });
process.on("unhandledRejection", (e) => { console.error("failed:", (e && e.stack) || e); process.exit(1); });
stage(`Electron ${process.versions.electron}, Node ${process.versions.node}`);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};

const player = arg("player", null);
if (!player || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,23}$/.test(player)) {
  console.error("say who you are: npm run play -- --player yourname");
  process.exit(1);
}
const server = arg("server", "http://localhost:8787").replace(/\/$/, "");
const explicitStore = arg("store", null);
const chunkDir = path.join(ROOT, "chunks");
const pointerFile = path.join(chunkDir, `${player}.json`);
mkdirSync(chunkDir, { recursive: true });

// Which chunk file is this player's, for the world as it is now. A small file
// beside the chunks says which epoch the player's chunk came from, so that a
// chunk from a world that has been reset can be removed before it is opened.
// (Relate keeps a store open until the process ends, so it cannot be swapped
// later.) With the server out of reach, the chunk the player last used stands.
const readPointer = () => { try { return JSON.parse(readFileSync(pointerFile, "utf8")); } catch { return null; } };
const writePointer = (p) => writeFileSync(pointerFile, JSON.stringify(p));
async function pickChunk() {
  let pointer = readPointer(), serverEpoch = null;
  try {
    const res = await fetch(`${server}/api/head`, { signal: AbortSignal.timeout(1500) });
    serverEpoch = (await res.json()).epoch || null;
  } catch { /* offline: carry on with what we have */ }
  if (pointer && pointer.epoch && serverEpoch && pointer.epoch !== serverEpoch) {
    stage(`the world was reset since ${player} last played: removing the old chunk ${pointer.file}`);
    try { rmSync(path.join(chunkDir, pointer.file), { recursive: true, force: true }); } catch { /* a stray file is harmless */ }
    pointer = null;
  }
  if (!pointer) {
    pointer = { epoch: serverEpoch, file: `${player}-${(serverEpoch || `offline${Date.now().toString(36)}`).slice(0, 12)}.rl` };
    writePointer(pointer);
  }
  return path.join(chunkDir, pointer.file);
}

// Each player gets their own profile directory, so several windows on one
// machine do not fight over one.
app.setPath("userData", path.join(app.getPath("userData"), "players", player));

// The page and its modules are served from this folder under their own
// scheme, so the app opens with no server running.
protocol.registerSchemesAsPrivileged([
  { scheme: "neosalt", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

let relate;
try { relate = createRequire(import.meta.url)("@relate/relate"); }
catch (e) { console.error(`Relate could not be loaded (${e.message.split("\n")[0]}). Run: npm install`); process.exit(1); }

stage("Relate loaded");

// Not a top-level await. Electron holds back its ready event until this
// module has finished loading, so awaiting ready here would wait for itself.
app.whenReady().then(main).catch((e) => { console.error("failed:", e.stack || e.message); process.exit(1); });

async function main() {
stage("Electron ready");

protocol.handle("neosalt", async (request) => {
  const file = path.resolve(ROOT, decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, ""));
  const inGame = file.startsWith(path.join(ROOT, "game") + path.sep);
  if (!inGame || !TYPES[path.extname(file)]) return new Response("not found", { status: 404 });
  try { return new Response(await readFile(file), { headers: { "Content-Type": TYPES[path.extname(file)] } }); }
  catch { return new Response("not found", { status: 404 }); }
});

const storePath = explicitStore ? path.resolve(explicitStore) : await pickChunk();
let win = null;
const session = openSession({
  player, server, storePath, relate,
  onState: (state) => { if (win && !win.isDestroyed()) win.webContents.send("neosalt:state", state); },
  onEpoch: (epoch) => { if (!explicitStore) writePointer({ epoch, file: path.basename(storePath) }); },
});
stage(`${player}: chunk ${storePath}` + (session.chunk.restored
  ? `, ${session.chunk.graph.contexts.length} triples as of T ${session.chunk.graph.asOf}` : ", new"));

ipcMain.handle("neosalt:state", () => session.state());
ipcMain.handle("neosalt:move", (_event, dx, dy) => session.move(Number(dx), Number(dy)));
// Booted, and wants back in. The old chunk cannot be let go of in this
// process, so start a new one; it will see the new epoch and begin from nothing.
ipcMain.handle("neosalt:rejoin", () => { app.relaunch(); app.exit(0); });

// The window first, then the network: the room appears from the chunk at
// once and fills in as the sync comes back.
win = new BrowserWindow({
  width: 1120, height: 760, backgroundColor: "#0e1418", title: `NeoSalt room: ${player}`,
  webPreferences: { preload: path.join(HERE, "preload.cjs"), contextIsolation: true, nodeIntegration: false },
});
win.setMenuBarVisibility(false);
win.webContents.on("did-fail-load", (_e, code, desc, url) => console.error(`page failed to load: ${desc} (${code}) ${url}`));
win.webContents.on("console-message", (...args) => {
  // Page errors belong in this terminal too. The event's shape differs by Electron version.
  const d = args[0] && typeof args[0] === "object" && "message" in args[0] ? args[0] : { level: args[1], message: args[2] };
  if (d.level === "error" || d.level === 3) console.error(`page error: ${d.message}`);
});
await win.loadURL("neosalt://app/game/index.html");
stage("window open");
const first = await session.start();
stage(first.online ? `synced with ${server}, T ${first.T}` : `not synced: ${first.error}`);

let closing = false;
app.on("window-all-closed", async () => {
  if (closing) return;
  closing = true;
  try { await session.stop(); } finally { app.quit(); }
});
}
