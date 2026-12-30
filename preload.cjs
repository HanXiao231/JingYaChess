// Expose individual desktop operations through the context bridge without sharing ipcRenderer.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  bank:(op,args={})=>ipcRenderer.invoke("bank",op,args),
  bankDrop:file=>require('electron').webUtils.getPathForFile(file),
  onBank:fn=>ipcRenderer.on("bank-open",()=>fn()),
  care: (op,args={})=>ipcRenderer.invoke("care",op,args),
  language: (en) => ipcRenderer.send("language", en),
  saveSheet: (doc) => ipcRenderer.invoke("save-sheet",doc),
  moveTactics: () => ipcRenderer.invoke("tactics-folder"),
  puzzleAnalysis: (job) => ipcRenderer.invoke("puzzle-analysis", job),
  tactics: (query) => ipcRenderer.invoke("tactics", query),
  engine: (action, job) => ipcRenderer.invoke("engine", action, job),
  onEngine: (fn) => ipcRenderer.on("engine-info", (_, e) => fn(e)),
  pageText: (data)=>ipcRenderer.invoke('page-text',data),
  scanModel: () => ipcRenderer.invoke("scan-model"),
  scanSource: (kind) => ipcRenderer.invoke("scan-source", kind),
  appearance: (mode) => ipcRenderer.invoke("appearance", mode),
  vault: (op, value) => ipcRenderer.invoke("vault", op, value),
  recovery: (text) => ipcRenderer.sendSync("recovery", text),
  open: () => ipcRenderer.invoke("open"),
  save: (name, ext, text, copyOnly = false) =>
    ipcRenderer.invoke("save", name, ext, text, copyOnly),
  fullscreen: (value) => ipcRenderer.invoke("fullscreen", value),
  picture: (url, copy) => ipcRenderer.invoke("picture", url, copy),
  copy: (text) => ipcRenderer.invoke("copy", text),
});
