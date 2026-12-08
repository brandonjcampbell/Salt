// The only way the page reaches the main process: four calls, nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("neosalt", {
  state: () => ipcRenderer.invoke("neosalt:state"),
  move: (dx, dy) => ipcRenderer.invoke("neosalt:move", dx, dy),
  rejoin: () => ipcRenderer.invoke("neosalt:rejoin"),
  onState: (fn) => { ipcRenderer.on("neosalt:state", (_event, state) => fn(state)); },
});
