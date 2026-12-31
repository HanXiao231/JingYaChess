const fs = require("node:fs"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
function paths(argv) {
  return argv
    .slice(1)
    .filter(
      (a) => path.isAbsolute(a) && !/^[/\\]{2}/.test(a) && /\.pgn$/i.test(a),
    );
}
async function read(file) {
  const stat = await fs.promises.stat(file);
  if (!stat.isFile() || stat.size > 100 * 1024 * 1024)
    throw Error("请选择 100 MB 以内的文件 / Select a file up to 100 MiB");
  const bytes = await fs.promises.readFile(file);
  const encoding =
    bytes[0] === 255 && bytes[1] === 254
      ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255
        ? "utf-16be"
        : "utf8";
  let text;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("gb18030", { fatal: true }).decode(bytes);
  }
  return {
    text,
    ext: path.extname(file).toLowerCase(),
    name: path.basename(file),
  };
}
function register(app, ipc, getWindow) {
  const queue = paths(process.argv);
  app.on("second-instance", (_, argv) => {
    queue.push(...paths(argv));
    const win = getWindow();
    if (queue.length && win && !win.isDestroyed())
      win.webContents.send("pgn-ready");
  });
  ipc.handle("pgn-incoming", async () => {
    const file = queue.shift();
    if (!file) return null;
    try {
      return await read(file);
    } catch (e) {
      return { error: e.message, name: path.basename(file) };
    }
  });
  ipc.handle("pgn-associate", async () => {
    if (process.platform !== "win32") throw Error("Windows only");
    const hk = "HKCU\\Software\\",
      cls = hk + "Classes\\",
      id = "JingYaChess.PGN",
      cap = "Software\\JingYaChess\\Capabilities";
    const entries = [
      [cls + id, null, "JingYaChess PGN"],
      [
        cls + id + "\\shell\\open\\command",
        null,
        '"' + process.execPath + '" "%1"',
      ],
      [cls + ".pgn\\OpenWithProgids", id, ""],
      [
        hk + "JingYaChess\\Capabilities",
        "ApplicationName",
        "静雅棋境 · JingYaChess",
      ],
      [
        hk + "JingYaChess\\Capabilities",
        "ApplicationDescription",
        "Offline chess analysis",
      ],
      [hk + "JingYaChess\\Capabilities\\FileAssociations", ".pgn", id],
      [hk + "RegisteredApplications", "JingYaChess", cap],
    ];
    if (process.env.JY_TEST_DIR) return entries;
    const exe = path.join(process.env.SystemRoot, "System32", "reg.exe");
    for (const [key, name, value] of entries)
      execFileSync(
        exe,
        [
          "add",
          key,
          ...(name ? ["/v", name] : ["/ve"]),
          "/t",
          value ? "REG_SZ" : "REG_NONE",
          "/d",
          value,
          "/f",
        ],
        { windowsHide: true },
      );
    await require("electron").shell.openExternal("ms-settings:defaultapps");
    return true;
  });
}
module.exports = { paths, read, register };
