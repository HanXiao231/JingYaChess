const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  open: () => ipcRenderer.invoke("open"),
  save: (name, ext, text) => ipcRenderer.invoke("save", name, ext, text),
  copy: (text) => ipcRenderer.invoke("copy", text),
});
