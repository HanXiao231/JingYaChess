const { Worker } = require("node:worker_threads");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const filter = [{ name: "JingYaChess · 题库", extensions: ["jybank"] }];
function run(args) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve("./bank.cjs"), {
      workerData: { ...args, bank: true },
    });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(Error("Bank worker ended")));
  });
}
function associate() {
  const reg = path.join(process.env.SystemRoot, "System32", "reg.exe");
  const put = (name, value) =>
    execFileSync(
      reg,
      [
        "add",
        "HKCU\\Software\\Classes\\" + name,
        "/ve",
        "/t",
        "REG_SZ",
        "/d",
        value,
        "/f",
      ],
      { windowsHide: true },
    );
  put(
    "JingYaChess.Bank\\shell\\open\\command",
    '"' + process.execPath + '" "%1"',
  );
  put("JingYaChess.Bank", "JingYaChess Puzzle Bank");
  put(".jybank", "JingYaChess.Bank");
}
module.exports = (ipc, app, state, stop) => {
  const { dialog, BrowserWindow } = require("electron");
  const arg = (argv) =>
    argv.find((a) => path.isAbsolute(a) && /\.jybank$/i.test(a));
  let incoming = arg(process.argv),
    preview,
    busy = false;
  app.on("second-instance", (_, argv) => {
    const file = arg(argv);
    if (file) {
      incoming = file;
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible())
        ?.webContents.send("bank-open");
    }
  });
  ipc.handle("bank", async (_, op, q) => {
    if (op === "pending") return !!incoming;
    if (op === "associate") return associate();
    if (op === "discard") {
      preview = null;
      return;
    }
    const { catalog, dir, file, care, importing } = state();
    if (!catalog) throw Error("Open Tactics first");
    const db = catalog.banks;
    if (op === "list") return db.list();
    if (op === "impact")
      return db.impact(
        q.id,
        q.courses,
        (catalog.workspace()?.sets || []).flatMap((s) => s.ids),
      );
    if (busy || importing) throw Error("请等待导入完成 / Import in progress");
    busy = true;
    try {
      if (op === "courseRows")
        return db.courseRows(q.ids, require("./puzzle-core.cjs"));
      if (op === "sampleRefs") {
        const core = require("./puzzle-core.cjs"),
          { clean, key } = require("./bank.cjs");
        if (!Array.isArray(q.items) || q.items.length > 100)
          throw Error("Invalid course size");
        return Object.fromEntries(
          q.items.map((raw, i) => {
            const item = clean(raw, core);
            return [i + 1, { item, digest: key(item) }];
          }),
        );
      }
      if (op === "matchCourse") {
        const core = require("./puzzle-core.cjs");
        const match = db.matchCourse(q.entries, core);
        if (!q.install || !match.missing.length)
          return { mapped: match.mapped, missing: match.missing.length };
        const { pack, unpack } = require("./bank.cjs");
        const meta = {
          name: "课程 / Course · " + String(q.name).slice(0, 65),
          id: randomUUID(),
          author: "",
          version: 1,
        };
        const bundle = unpack(
          pack(
            meta,
            match.missing.map((x) => x.item),
          ),
          core,
        );
        stop();
        care.backup(catalog, "import");
        db.change("install", meta.id, bundle, core);
        const after = db.matchCourse(q.entries, core);
        if (after.missing.length)
          throw Error("无法匹配课程题目 / Unresolved course");
        return { mapped: after.mapped, missing: 0 };
      }
      if (op === "preview") {
        preview = null;
        let source = q.path;
        if (q.incoming) {
          source = incoming;
          incoming = null;
        }
        if (!source) {
          const res = await dialog.showOpenDialog({
            filters: filter,
            properties: ["openFile"],
          });
          if (res.canceled) return;
          source = res.filePaths[0];
        }
        if (
          !path.isAbsolute(source) ||
          !source.toLowerCase().endsWith(".jybank")
        )
          throw Error("请选择 .jybank / Choose .jybank");
        const parsed = await run({ file: source });
        const token = randomUUID();
        preview = { ...parsed, dir, token };
        return {
          ...parsed.info,
          token,
          repair: db.repair(parsed),
          personal: db.personalMatches(
            parsed.items,
            require("./puzzle-core.cjs"),
          ),
        };
      }
      if (op === "export" || op === "previewExport") {
        const prev = db.list().find((x) => x.id === q.update);
        const meta = {
          name:
            prev?.name ||
            String(q.name || "")
              .trim()
              .slice(0, 96),
          id: prev?.id || randomUUID(),
          author: prev?.author ?? String(q.author || "").slice(0, 96),
          version: (prev?.version || 0) + 1,
          license: "",
        };
        if (!meta.name) throw Error("请输入名称 / Enter a name");
        if (op === "previewExport") {
          const { category, side, number, filter: where, ids, banks } = q.query;
          return await run({
            dir,
            base: file,
            meta,
            query: { category, side, number, filter: where, ids, banks },
            include: q.include,
            previewOnly: true,
          });
        }
        const res = await dialog.showSaveDialog({
          defaultPath: meta.name.replace(/[\\/:*?"<>|]/g, "-") + ".jybank",
          filters: filter,
        });
        if (res.canceled) return;
        if (!res.filePath.toLowerCase().endsWith(".jybank"))
          throw Error("Use .jybank");
        const { category, side, number, filter: where, ids, banks } = q.query;
        const query = { category, side, number, filter: where, ids, banks };
        return await run({
          dir,
          base: file,
          file: res.filePath,
          meta,
          query,
          include: q.include,
        });
      }
      if (op === "install" || op === "remove" || op === "toggle") {
        if (
          op === "install" &&
          (!preview || preview.dir !== dir || q.token !== preview.token)
        )
          throw Error("请重新预览 / Preview again");
        const id = op === "install" ? preview.info.id : q.id;
        if (
          op === "install" &&
          db.list().some((x) => x.id === id && x.digest === preview.info.digest)
        ) {
          if (q.repair && db.repair(preview)) {
            stop();
            care.backup(catalog, "batch");
            const repaired = db.repair(preview, true);
            preview = null;
            return { repaired };
          }
          preview = null;
          return { duplicate: true };
        }
        stop();
        if (op !== "toggle")
          care.backup(catalog, op === "install" ? "import" : "batch");
        const result = db.change(
          op,
          id,
          preview,
          require("./puzzle-core.cjs"),
          q.separate === true,
        );
        if (op === "install") preview = null;
        return result;
      }
      throw Error("Unknown bank action");
    } finally {
      busy = false;
    }
  });
};
