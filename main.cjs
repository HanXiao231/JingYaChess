const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  screen,
  clipboard,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const root = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
const data = path.join(root, "本地数据");
try {
  fs.mkdirSync(data, { recursive: true });
  fs.accessSync(data, fs.constants.W_OK);
  app.setPath("userData", data);
} catch {}
app.commandLine.appendSwitch("disable-background-networking");
app.commandLine.appendSwitch("disable-component-update");
let win;
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
    (_, cb) => cb({ cancel: true }),
  );
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1320, width),
    height: Math.min(900, height),
    minWidth: 850,
    minHeight: 560,
    titleBarStyle: "hidden",
    titleBarOverlay: { height: 52, color: "#1d2025", symbolColor: "#cad0d5" },
    backgroundColor: "#16191d",
    icon: path.join(__dirname, "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-prevent-unload", (e) => {
    const i = dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ["返回继续", "放弃修改并退出"],
      cancelId: 0,
      message: "当前棋谱或摆棋尚未保存。确定退出吗？",
    });
    if (i === 1) e.preventDefault();
  });
  ipcMain.handle("copy", (_, text) => clipboard.writeText(String(text)));
  ipcMain.handle("open", async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "棋谱与局面", extensions: ["pgn", "fen", "txt"] }],
    });
    if (r.canceled) return null;
    const file = r.filePaths[0];
    if (fs.statSync(file).size > 2 * 1024 * 1024)
      throw Error("请打开 2 MB 以内的单盘棋谱");
    const bytes = fs.readFileSync(file);
    let text = bytes.toString("utf8");
    if (text.includes("\ufffd"))
      text = new TextDecoder("gb18030").decode(bytes);
    return { text, ext: path.extname(file).toLowerCase() };
  });
  ipcMain.handle("save", async (_, name, ext, text) => {
    if (!["pgn", "fen"].includes(ext) || typeof text !== "string") return false;
    const r = await dialog.showSaveDialog(win, {
      defaultPath:
        name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 70) + "." + ext,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (r.canceled) return false;
    if (!r.filePath.toLowerCase().endsWith("." + ext))
      throw Error("请保留文件扩展名 ." + ext);
    fs.writeFileSync(r.filePath, text, "utf8");
    return true;
  });
  win.loadFile(path.join(__dirname, "index.html"));
});
app.on("window-all-closed", () => app.quit());
