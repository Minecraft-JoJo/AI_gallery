const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("launcher", {
  getState: () => ipcRenderer.invoke("launcher:get-state"),
  start: () => ipcRenderer.invoke("launcher:start"),
  stop: () => ipcRenderer.invoke("launcher:stop"),
  open: () => ipcRenderer.invoke("launcher:open"),
  openPics: () => ipcRenderer.invoke("launcher:open-pics"),
  organize: () => ipcRenderer.invoke("launcher:organize"),
  minimize: () => ipcRenderer.send("window:minimize"),
  close: () => ipcRenderer.send("window:close"),
  onState: (cb) => {
    const h = (_e, s) => cb(s);
    ipcRenderer.on("state", h);
    return () => ipcRenderer.removeListener("state", h);
  },
  onLog: (cb) => {
    const h = (_e, l) => cb(l);
    ipcRenderer.on("log", h);
    return () => ipcRenderer.removeListener("log", h);
  },
});
