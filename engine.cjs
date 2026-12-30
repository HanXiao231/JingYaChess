// Manage the local Stockfish process and bound its resource use to the host hardware.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const threads = Math.max(1, Math.min(os.availableParallelism() - 1, 16));
const ram = Math.round(os.totalmem() / 2 ** 30);
const hash = Math.min(2048, Math.max(32, ram * 64));
const clamp = (n, min, max) =>
  Math.min(max, Math.max(min, Math.floor(+n || min)));
function parse(line) {
  const score = /\bscore (cp|mate) (-?\d+)/.exec(line);
  const pv = /\bpv ((?:[a-h][1-8][a-h][1-8][qrbn]?\s*)+)/.exec(line);
  if (!score || !pv || /upperbound|lowerbound/.test(line)) return;
  return {
    depth: Number(/\bdepth (\d+)/.exec(line)?.[1] || 0),
    rank: Number(/multipv (\d+)/.exec(line)?.[1] || 1),
    kind: score[1],
    value: +score[2],
    pv: pv[1].trim().split(/\s+/).slice(0, 32),
  };
}
class Engine {
  constructor(file, emit) {
    this.file = file;
    this.emit = emit;
    this.state = "off";
  }
  send(cmd) {
    this.proc?.stdin.write(cmd + "\n");
  }
  wait(state, ms = 12000) {
    clearTimeout(this.timer);
    this.state = state;
    this.timer = setTimeout(
      () => this.fail("引擎响应超时，请降低分析设置或检查引擎"),
      ms,
    );
  }
  fail(message) {
    const job = this.pending || this.active;
    this.stop();
    if (job) this.emit({ id: job.id, error: message });
  }
  stop() {
    clearTimeout(this.timer);
    const p = this.proc;
    this.proc = this.pending = this.active = null;
    this.state = "off";
    this.config = null;
    if (p && !p.killed) p.kill();
  }
  start() {
    if (!fs.existsSync(this.file))
      return this.fail("未找到本地引擎。请还原 engine 文件夹或选择 UCI 引擎。");
    const p = (this.proc = spawn(this.file, [], {
      windowsHide: true,
      cwd: path.dirname(this.file),
      stdio: ["pipe", "pipe", "ignore"],
    }));
    const error = () => {
      if (p === this.proc) this.fail("引擎意外退出，请检查版本和可用内存");
    };
    p.on("error", error);
    p.stdin.on("error", error);
    p.on("exit", error);
    createInterface({ input: p.stdout }).on("line", (line) => {
      if (this.proc === p) this.line(line.trim());
    });
    this.wait("init");
    this.send("uci");
  }
  request(job) {
    if (
      !job ||
      !Number.isSafeInteger(job.id) ||
      typeof job.position !== "string" ||
      job.position.length > 20000 ||
      !/^[prnbqkPRNBQK1-8/]+ [wb] (?:[KQkq]+|-) (?:[a-h][36]|-) \d+ \d+(?: moves(?: [a-h][1-8][a-h][1-8][qrbn]?)+)?$/.test(
        job.position,
      )
    )
      throw Error("无效的分析局面");
    const limit=module.exports.limits?.()||{threads,hash};
    this.pending = {
      id: job.id,
      position: job.position,
      threads: clamp(job.threads, 1, Math.min(threads,limit.threads)),
      hash: clamp(job.hash, 16, Math.min(hash,limit.hash)),
      restrict: Array.isArray(job.restrict)&&job.restrict.length===2&&job.restrict.every(u=>typeof u==="string"&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u))?job.restrict.join(" "):"",
      multi: clamp(job.multi, 1, 8),
      depth: clamp(job.depth, 1, 40),
      ms: clamp(job.ms, 100, 120000),
    };
    if (!this.proc) this.start();
    else if (this.state === "search") {
      this.wait("stopping", 4000);
      this.send("stop");
    } else if (this.state === "idle") this.run();
  }
  run() {
    const j = this.pending;
    if (!j) return;
    const config = [j.threads, j.hash, j.multi].join();
    if (config !== this.config) {
      this.config = config;
      for (const [key, v] of Object.entries({
        Threads: j.threads,
        Hash: j.hash,
        MultiPV: j.multi,
      }))
        this.send("setoption name " + key + " value " + v);
      this.wait("sync");
      this.send("isready");
      return;
    }
    this.active = j;
    this.pending = null;
    this.wait("search", j.ms + 6000);
    this.send("position fen " + j.position);
    this.send("go depth " + j.depth + " movetime " + j.ms + (j.restrict?" searchmoves "+j.restrict:""));
  }
  line(line) {
    if (line.startsWith("id name ")) this.name = line.slice(8, 90);
    if (
      (line === "uciok" && this.state === "init") ||
      (line === "readyok" && this.state === "sync")
    ) {
      clearTimeout(this.timer);
      this.state = "idle";
      this.run();
      return;
    }
    const job = this.active;
    if (!job) return;
    if (line.startsWith("info ") && this.state === "search") {
      const info = parse(line);
      if (info) this.emit({ id: job.id, name: this.name, info });
    }
    if (line.startsWith("bestmove ")) {
      if (this.state === "search") this.emit({ id: job.id, done: true });
      this.active = null;
      this.state = "idle";
      clearTimeout(this.timer);
      this.run();
    }
  }
}
function attach(win, app, ipc, dialog) {
  const builtIn = path.join(
    path.dirname(process.execPath),
    "engine",
    "stockfish-windows-x86-64-universal.exe",
  );
  const engine = new Engine(builtIn, (event) => {
    if (!win.isDestroyed()) win.webContents.send("engine-info", event);
  });
  module.exports.halt=()=>engine.stop();
  ipc.handle("engine", async (_, action, job) => {
    if (action === "start") return engine.request(job);
    if (action === "stop") return engine.stop();
    if (action === "choose") {
      const file = await dialog.showOpenDialog(win, {
        title: "仅选择你信任的本地 UCI 可执行程序",
        filters: [{ name: "UCI", extensions: ["exe"] }],
      });
      if (!file.canceled) {
        const answer = await dialog.showMessageBox(win, {
          message: "将以当前用户权限运行此程序，确认来源可信？",
          detail: file.filePaths[0],
          buttons: ["取消", "使用此引擎"],
          defaultId: 0,
          cancelId: 0,
        });
        if (answer.response === 1) {
          engine.stop();
          engine.file = file.filePaths[0];
        }
      }
    }
    if (action === "default") {
      engine.stop();
      engine.file = builtIn;
    }
    return {
      threads,
      ram,
      hash,
      filename: path.basename(engine.file),
      available: fs.existsSync(engine.file),
    };
  });
  for (const evt of ["render-process-gone", "did-start-loading", "destroyed"])
    win.webContents.on(evt, () => engine.stop());
  app.on("before-quit", () => engine.stop());
}
module.exports = { attach, Engine, parse };
