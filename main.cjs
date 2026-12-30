// Manage the desktop window and handle native requests from the renderer.
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  screen,
  clipboard,
  nativeImage,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const home =
  process.env.JY_TEST_DIR ||
  (app.isPackaged ? path.dirname(process.execPath) : app.getAppPath());
const portable=require("./portable.cjs")
const lockDir=path.join(home,"本地数据")
fs.mkdirSync(lockDir,{recursive:true})
app.setPath("userData",lockDir)
if(!app.requestSingleInstanceLock()){app.exit(0);return}
const root=portable.active(home)
const data = path.join(root, "本地数据");
try {
  fs.mkdirSync(data, { recursive: true });
  fs.accessSync(data, fs.constants.W_OK);
  app.setPath("userData", data);
} catch (err) {dialog.showErrorBox("Data folder",err.message);app.exit(1);return}
app.commandLine.appendSwitch("disable-background-networking");
app.commandLine.appendSwitch("disable-component-update");
app.on("second-instance",()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
const marker=path.join(data,"unclean.flag");
const interrupted=fs.existsSync(marker);
fs.writeFileSync(marker,String(Date.now()));
app.once("will-quit",()=>fs.rmSync(marker,{force:true}));
require("./tactics.cjs").register(ipcMain,app,data,interrupted,home);
require("./print.cjs")(ipcMain);
let english=false;
ipcMain.on("language",(_,en)=>{english=en===true});
let win;
app.whenReady().then(() => {
  app.setName("静雅棋境");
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
      buttons: english?["Keep editing","Discard and exit"]:["返回继续", "放弃修改并退出"],
      cancelId: 0,
      message: english?"Discard unsaved changes and exit?":"有未手动保存的修改。退出将放弃这些改动，确定退出吗？",
    });
    if (i === 1) e.preventDefault();
  });
  ipcMain.handle("appearance", (_, mode) => {
    const colors = new Map([
      ["dark", ["#1d2025", "#cad0d5"]],
      ["light", ["#f7f9fb", "#263b49"]],
      ["navy", ["#162941", "#deebfd"]],
      ["warm", ["#f8efe1", "#47372b"]],
    ]);
    const pair = colors.get(mode);
    if (pair && !win.isDestroyed())
      win.setTitleBarOverlay({
        height: 52,
        color: pair[0],
        symbolColor: pair[1],
      });
  });
  ipcMain.handle("fullscreen", (_, value) => {
    win.setFullScreen(!!value);
  });
  ipcMain.handle("page-text",async(_,data)=>{
 if(typeof data!=="string"||data.length>16000000||!data.startsWith("data:image/jpeg;base64,"))throw Error("Invalid scan")
 return new Promise((resolve,reject)=>{
 const child=require("node:child_process").execFile(path.join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe"),["-NoProfile","-NonInteractive","-File",path.join(__dirname,"page-text.ps1")],{windowsHide:true,timeout:45000,maxBuffer:2000000,encoding:"utf8"},(err,out)=>{
 if(err)return reject(Error("Windows OCR 不可用 / Windows OCR unavailable"))
 try{resolve(JSON.parse(out))}catch{reject(Error("OCR failed"))}
 })
 child.stdin.on("error",reject)
 child.stdin.end(data.slice(data.indexOf(",")+1))
 })
 })
  ipcMain.handle("scan-model", () => {
    const file = path.join(
      path.dirname(process.execPath),
      "model",
      "board.json",
    );
    if (!fs.existsSync(file) || fs.statSync(file).size > 1500000) return null;
    const board = JSON.parse(fs.readFileSync(file, "utf8"));
    const styles = path.join(path.dirname(file), "styles.json");
    try {
      if (fs.statSync(styles).size < 2000000)
        board.styles = JSON.parse(fs.readFileSync(styles, "utf8"));
    } catch {}
    return board;
  });
  ipcMain.handle("scan-source", async (_, kind) => {
    function png(image) {
      if (!image || image.isEmpty()) throw Error("没有可用图片");
      const { width, height } = image.getSize();
      if (width * height > 40000000) throw Error("图片过大，请先裁剪");
      return image.toPNG();
    }
    if (kind === "clipboard") return png(clipboard.readImage());
    if (kind !== "screen") throw Error("无效的图片来源");
    const display = screen.getDisplayMatching(win.getBounds());
    win.hide();
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const sources = await require("electron").desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: {
          width: Math.round(display.size.width * display.scaleFactor),
          height: Math.round(display.size.height * display.scaleFactor),
        },
      });
      const source =
        sources.find((s) => s.display_id === String(display.id)) ||
        (sources.length === 1 ? sources[0] : null);
      return png(source?.thumbnail);
    } finally {
      if (!win.isDestroyed()) win.show();
    }
  });
  ipcMain.handle("picture", async (_, url, copy) => {
    if (
      typeof url !== "string" ||
      !url.startsWith("data:image/png;base64,") ||
      url.length > 50000000
    )
      throw Error("无效的图片");
    const img = nativeImage.createFromDataURL(url);
    if (img.isEmpty()) throw Error("生成图片失败");
    if (copy) {
      clipboard.writeImage(img);
      return true;
    }
    const out = await dialog.showSaveDialog(win, {
      defaultPath: "静雅棋境-局面图.png",
      filters: [{ name: "PNG", extensions: ["png"] }],
    });
    if (out.canceled) return false;
    if (!out.filePath.toLowerCase().endsWith(".png"))
      throw Error("请保留 .png 扩展名");
    fs.writeFileSync(out.filePath, img.toPNG());
    return true;
  });
  let sourceFile = "";
  ipcMain.handle("copy", (_, text) => clipboard.writeText(String(text)));
  ipcMain.handle("open", async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [
        {
          name: english?"Games and positions":"棋谱与局面",
          extensions: ["pgn", "fen", "crpos", "jyq", "txt"],
        },
      ],
    });
    if (r.canceled) return null;
    const file = r.filePaths[0];
    if (fs.statSync(file).size > 100 * 1024 * 1024)
      throw Error("请打开 100 MB 以内的单盘棋谱");
    const bytes = fs.readFileSync(file);
    let text = bytes.toString("utf8");
    if (text.includes("\ufffd"))
      text = new TextDecoder("gb18030").decode(bytes);
    sourceFile = path.resolve(file).toLowerCase();
    return { text, ext: path.extname(file).toLowerCase() };
  });
  ipcMain.handle("save", async (_, name, ext, text, copyOnly) => {
    if (
      !["pgn", "fen", "crpos", "jyq", "txt"].includes(ext) ||
      typeof text !== "string"
    )
      return false;
    const r = await dialog.showSaveDialog(win, {
      defaultPath:
        name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 70) + "." + ext,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (r.canceled) return false;
    if (!r.filePath.toLowerCase().endsWith("." + ext))
      throw Error("请保留文件扩展名 ." + ext);
    const target = path.resolve(r.filePath).toLowerCase();
    if (copyOnly && (target === sourceFile || fs.existsSync(r.filePath)))
      throw Error("课堂另存请使用新文件名，避免覆盖原谱");
    if (Buffer.byteLength(text) > 100 * 1024 * 1024)
      throw Error("文件超过 100 MB，请减少手写内容后再保存");
    const temp =
      r.filePath + "." + require("node:crypto").randomUUID() + ".tmp";
    try {
      fs.writeFileSync(temp, text, {
        encoding: "utf8",
        flag: "wx",
        flush: true,
      });
      fs.renameSync(temp, r.filePath);
    } catch (e) {
      if (e.code !== "EEXIST")
        try {
          fs.unlinkSync(temp);
        } catch {}
      throw e;
    }
    if (!copyOnly && ext === "pgn") sourceFile = target;
    return true;
  });
  require("./storage.cjs")(win, root,()=>english);
  require("./engine.cjs").attach(win, app, ipcMain, dialog);
  win.loadFile(path.join(__dirname, "index.html"));
});
app.on("window-all-closed", () => app.quit());
