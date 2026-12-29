const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  vault: (op, value) => ipcRenderer.invoke("vault", op, value),
  recovery: (text) => ipcRenderer.sendSync("recovery", text),
  open: () => ipcRenderer.invoke("open"),
  save: (name, ext, text, copyOnly = false) =>
    ipcRenderer.invoke("save", name, ext, text, copyOnly),
  fullscreen: (value) => ipcRenderer.invoke("fullscreen", value),
  picture: (url, copy) => ipcRenderer.invoke("picture", url, copy),
  copy: (text) => ipcRenderer.invoke("copy", text),
});
