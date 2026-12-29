// Write library data through temporary files so a failed write leaves the previous copy intact.
const { dialog, ipcMain, app } = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const { createInterface } = require("node:readline");
const atomic = (file, text) => {
  const tmp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, text, { encoding: "utf8", flush: true });
  fs.renameSync(tmp, file);
};
module.exports = (win, root,english=()=>false) => {
  const data = app.getPath("userData"),
    setting = path.join(data, "library-path.txt");
  let dir = fs.existsSync(setting)
    ? fs.readFileSync(setting, "utf8")
    : path.join(root, "棋谱库");
  const file = (name) => path.join(dir, name + ".json");
  let stream;
  async function* games(src) {
    const lines = createInterface({
      input: fs.createReadStream(src, { encoding: "utf8" }),
      crlfDelay: Infinity,
    });
    let text = "",
      moves = false,
      comment = false;
    try {
      for await (const line of lines) {
        const header = /^\s*\[\w+\s+"/.test(line);
        if (header && moves && !comment) {
          yield text;
          text = "";
          moves = false;
        }
        if (!header && line.trim() && !line.startsWith("%")) moves = true;
        if (!header)
          for (const ch of line) {
            if (!comment && ch === ";") break;
            if (ch === "{") comment = true;
            if (ch === "}") comment = false;
          }
        text += line + "\n";
        if (text.length > 12582912) throw Error("单盘数据过大");
      }
      if (text.trim()) yield text;
    } finally {
      lines.close();
      lines.input?.destroy();
    }
  }
  async function batch() {
    const rows = [];
    let bytes = 0;
    while (stream && rows.length < 150 && bytes < 2000000) {
      const g = await stream.next();
      if (g.done) {
        stream = null;
        break;
      }
      rows.push(g.value);
      bytes += g.value.length;
    }
    return { rows, more: !!stream };
  }
  ipcMain.handle("vault", async (_, op, value) => {
    if (op === "batch") return batch();
    if (op === "pgn") {
      const r = await dialog.showOpenDialog(win, {
        filters: [{ name: english()?"PGN files":"批量导入 PGN", extensions: ["pgn"] }],
      });
      if (r.canceled) return;
      if (stream) await stream.return();
      stream = games(r.filePaths[0]);
      return batch();
    }
    if (op === "choose") {
      const r = await dialog.showOpenDialog(win, {
        properties: ["openDirectory", "createDirectory"],
      });
      if (r.canceled) return;
      const dest = path.join(r.filePaths[0], "静雅棋境棋谱库");
      fs.mkdirSync(dest, { recursive: true });
      fs.accessSync(dest, fs.constants.W_OK);
      if (
        !fs.existsSync(path.join(dest, "library.json")) &&
        fs.existsSync(file("library"))
      )
        fs.copyFileSync(file("library"), path.join(dest, "library.json"));
      atomic(setting, dest);
      dir = dest;
      return dir;
    }
    if (op === "path") {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    }
    if (op === "backup") {
      const r = await dialog.showSaveDialog(win, {
        defaultPath: "静雅棋境-全库备份.jyb",
        filters: [{ name: english()?"Library backup":"全库备份", extensions: ["jyb"] }],
      });
      if (!r.canceled && r.filePath.toLowerCase().endsWith(".jyb")) {
        atomic(r.filePath, value);
        return true;
      }
      return false;
    }
    if (op === "restore") {
      const r = await dialog.showOpenDialog(win, {
        filters: [{ name: english()?"Library backup":"全库备份", extensions: ["jyb"] }],
      });
      if (!r.canceled) return fs.readFileSync(r.filePaths[0], "utf8");
      return;
    }
    if (!["library", "session", "safety"].includes(op)) throw Error("未知数据");
    if (value === undefined)
      return fs.existsSync(file(op)) ? fs.readFileSync(file(op), "utf8") : null;
    atomic(file(op), value);
  });
  ipcMain.on("recovery", (_, text) => {
    try {
      atomic(file("session"), text);
      _.returnValue = true;
    } catch {
      _.returnValue = false;
    }
  });
};
