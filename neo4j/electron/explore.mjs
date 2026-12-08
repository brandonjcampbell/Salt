// The salt explorer in a window of its own. Optional: `npm run explore` and a browser do the same.
//
//   npm run explore:app
//   npm run explore:app -- --root ../Salt
//
// It starts the explorer's own small server on a free port and opens a window on it. Nothing else.

import { app, BrowserWindow, shell } from "electron";
import { fileURLToPath } from "node:url";
import { serve, options } from "../scripts/explore.mjs";

const opts = options(process.argv.slice(2));
const server = await serve({ ...opts, port: 0 });
const url = `http://127.0.0.1:${server.address().port}/`;
await app.whenReady();
const win = new BrowserWindow({ width: 1500, height: 950, backgroundColor: "#1e1e1e", title: "salt explorer", icon: fileURLToPath(new URL("../explorer/favicon.png", import.meta.url)), webPreferences: { contextIsolation: true, sandbox: true } });
win.setMenuBarVisibility(false);
win.webContents.setWindowOpenHandler(({ url: u }) => { shell.openExternal(u); return { action: "deny" }; });
await win.loadURL(url);
app.on("window-all-closed", () => { server.close(); app.quit(); });
