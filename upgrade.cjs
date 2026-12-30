const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { unzipSync } = require("fflate");
const {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} = require("node:worker_threads");
const { pipeline } = require("node:stream/promises");
const repo = "HanXiao231/JingYaChess";
function newer(a, b) {
  const parts = (v) => {
    if (!/^\d+\.\d+\.\d+$/.test(v)) throw Error("Invalid version");
    return v.split(".").map(Number);
  };
  const x = parts(a),
    y = parts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
function safe(name) {
  if (
    name.includes("\\") ||
    name.startsWith("/") ||
    name.includes(":") ||
    name
      .split("/")
      .some(
        (p) =>
          /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p),
      )
  )
    throw Error("Invalid ZIP path");
  return name;
}
function extract({ file, dir, sha, current }) {
  if (fs.statSync(file).size > 600 * 1048576) throw Error("Package too large");
  const bytes = fs.readFileSync(file);
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== sha)
    throw Error("SHA256 mismatch");
  let total = 0,
    count = 0;
  const entries = unzipSync(bytes, {
    filter(entry) {
      safe(entry.name);
      total += entry.originalSize;
      if (++count > 5000 || total > 1536 * 1048576)
        throw Error("Package too large");
      return !entry.name.endsWith("/");
    },
  });
  const pkg = Object.keys(entries).find((x) =>
    x.endsWith("/resources/app/package.json"),
  );
  if (!pkg) throw Error("Missing app");
  const { name, version } = JSON.parse(Buffer.from(entries[pkg]).toString());
  const prefix = "静雅棋境-" + version + "/";
  if (
    name !== "jingya-chess" ||
    !newer(version, current) ||
    !entries[prefix + "静雅棋境.exe"] ||
    !entries[prefix + "resources/app/main.cjs"]
  )
    throw Error("需要更高版本的完整包 / Newer full package required");
  const target = path.join(dir, prefix.slice(0, -1));
  if (fs.existsSync(target)) throw Error("目标已存在 / Destination exists");
  const stat = fs.statfsSync(dir);
  if (stat.bavail * stat.bsize < total + 67108864)
    throw Error("Low disk space");
  const stage = fs.mkdtempSync(path.join(dir, "JY-install-"));
  for (const [key, value] of Object.entries(entries)) {
    if (
      !key.startsWith(prefix) ||
      /\/(?:本地数据|棋谱库|jy-profile.json)(?:\/|$)/.test(key)
    )
      throw Error("Unexpected content");
    const dest = path.join(stage, key.slice(prefix.length));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, value, { flag: "wx" });
  }
  fs.renameSync(stage, target);
  return target;
}
if (!isMainThread && workerData?.job === "install") {
  try {
    parentPort.postMessage({ target: extract(workerData) });
  } catch (e) {
    parentPort.postMessage({ error: e.message });
  }
}
function install(args) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: { ...args, job: "install" },
    });
    worker.once("message", (r) =>
      r.error ? reject(Error(r.error)) : resolve(r.target),
    );
    worker.once("error", reject);
    worker.once("exit", () => reject(Error("Installer stopped")));
  });
}
async function check(preview, current) {
  const r = await fetch(
    "https://api.github.com/repos/" +
      repo +
      "/releases" +
      (preview ? "?per_page=20" : "/latest"),
    { signal: AbortSignal.timeout(20000) },
  );
  if (!r.ok) throw Error("GitHub " + r.status);
  const data = await r.json();
  for (const item of preview ? data : [data]) {
    const version = item.tag_name.replace(/^v/, "");
    if (
      item.draft ||
      !/^\d+\.\d+\.\d+$/.test(version) ||
      !newer(version, current)
    )
      continue;
    const asset = item.assets.find(
      (a) => a.name === "JingYaChess-" + version + "-Windows-x64.zip",
    );
    if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) continue;
    return {
      version,
      size: asset.size,
      sha: asset.digest.slice(7),
      name: asset.name,
      notes: item.body.slice(0, 2400),
    };
  }
  return null;
}
async function download(item, dir, signal) {
  const target = path.join(dir, item.name),
    temp = target + ".partial";
  if (fs.existsSync(target)) throw Error("文件已存在 / File exists");
  const stat = fs.existsSync(temp) ? fs.lstatSync(temp) : null;
  if (stat && (!stat.isFile() || stat.nlink !== 1))
    throw Error("Invalid destination");
  const size = stat?.size || 0;
  if (size < item.size) {
    const url =
      "https://github.com/" +
      repo +
      "/releases/download/v" +
      item.version +
      "/" +
      item.name;
    const r = await fetch(url, {
      headers: size ? { Range: "bytes=" + size + "-" } : {},
      signal,
    });
    if (!r.ok || (size && r.status !== 206))
      throw Error("Cannot resume · HTTP " + r.status);
    await pipeline(
      r.body,
      fs.createWriteStream(temp, { flags: size ? "a" : "wx" }),
      { signal },
    );
  }
  const h = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(temp)) h.update(chunk);
  if (h.digest("hex") !== item.sha) {
    fs.renameSync(temp, temp + ".invalid-" + Date.now());
    throw Error("SHA256 mismatch");
  }
  fs.renameSync(temp, target);
  return target;
}
module.exports = { newer, safe, check, download, install, extract };
