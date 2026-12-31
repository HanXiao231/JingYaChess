// Keep the active profile intact. A switch takes effect on the next launch.
const fs = require("node:fs"),
  path = require("node:path"),
  care = require("./care.cjs");
const join = path.join,
  config = (home) => join(home, "jy-profile.json");
const names = [
  "personal.sqlite",
  "library.json",
  "session.json",
  "safety.json",
  "desk.json",
];
function free(dir) {
  const stat = fs.statfsSync(dir);
  return stat.bavail * stat.bsize;
}
function active(home) {
  const cfg = care.read(config(home), {});
  if (
    cfg.pending &&
    (!cfg.current || !fs.existsSync(join(cfg.current, "profile.json")))
  ) {
    care.write(config(home), { current: cfg.previous || home });
    return cfg.previous || home;
  }
  if (cfg.pending) {
    const dest = cfg.current;
    care.write(config(home), { ...cfg, pending: false, starting: process.pid });
    return dest;
  }
  if (cfg.starting) {
    try {
      process.kill(cfg.starting, 0);
      return cfg.current;
    } catch {}
    care.write(config(home), { current: cfg.previous || home });
    return cfg.previous || home;
  }
  if (cfg.current && !fs.existsSync(cfg.current)) {
    if (cfg.previous && fs.existsSync(cfg.previous)) {
      rollback(home);
      return cfg.previous;
    }
    throw Error("Data location unavailable");
  }
  return cfg.current || home;
}
function loaded(home) {
  const cfg = care.read(config(home), {});
  if (cfg.starting) care.write(config(home), { ...cfg, starting: false });
}
function rollback(home) {
  const cfg = care.read(config(home), {});
  if (!cfg.previous || !fs.existsSync(cfg.previous))
    throw Error("无可用回退目录 / No previous profile");
  care.write(config(home), { current: cfg.previous });
}
function library(data) {
  const setting = join(data, "library-path.txt");
  return fs.existsSync(setting)
    ? fs.readFileSync(setting, "utf8").trim()
    : join(path.dirname(data), "棋谱库");
}
function paths(root) {
  const data = join(root, "本地数据");
  return [
    join(data, "Tactics", "personal.sqlite"),
    ...names.slice(1, 4).map((n) => join(root, "棋谱库", n)),
    join(data, "desk.json"),
  ];
}
function snapshot(dir, source, extras, catalog, version, base) {
  const target = fs.mkdtempSync(join(dir, "JY-backup-"));
  const files = {};
  for (const [i, name] of names.entries()) {
    const output = join(target, name);
    if (!i) catalog.copy(output);
    else if (name === "desk.json") care.write(output, extras);
    else {
      const from = join(source, name);
      if (!fs.existsSync(from)) continue;
      fs.copyFileSync(from, output, fs.constants.COPYFILE_EXCL);
      if (care.hash(from) !== care.hash(output)) throw Error("Source changed");
    }
    const hash = care.hash(output);
    if (
      base &&
      fs.existsSync(join(base, name)) &&
      care.hash(join(base, name)) === hash
    ) {
      // Link only identical immutable snapshots, never live databases.
      try {
        fs.linkSync(join(base, name), output + ".link");
        fs.renameSync(output + ".link", output);
      } catch {}
    }
    files[name] = { hash, size: fs.statSync(output).size };
  }
  care.check(join(target, names[0]));
  care.write(join(target, "snapshot.json"), { version, files });
  return target;
}
function inspect(root) {
  const manifest = care.read(join(root, "snapshot.json"));
  const files = manifest ? names.map((n) => join(root, n)) : paths(root);
  if (!manifest && fs.existsSync(join(root, "本地数据", "unclean.flag")))
    throw Error("请先正常关闭源版本 / Close the source installation first");
  const selected = [];
  for (const [i, file] of files.entries()) {
    const name = names[i];
    if (manifest && !Object.hasOwn(manifest.files, name)) continue;
    if (!fs.existsSync(file) && !manifest) continue;
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw Error("Invalid source");
    const hash = care.hash(file);
    if (manifest && hash !== manifest.files[name].hash)
      throw Error("SHA256 mismatch · " + name);
    if (!i) {
      if (fs.existsSync(file + "-wal") && fs.statSync(file + "-wal").size)
        throw Error("Database still active");
      care.check(file);
    } else JSON.parse(fs.readFileSync(file, "utf8"));
    selected.push({ name, file, hash, size: stat.size });
  }
  if (!selected.length) throw Error("未找到可迁移资料 / No compatible data");
  return selected;
}
function prepare(home, dir, selected, backup, verify) {
  const entries = inspect(backup);
  const input = names.map(
    (name) =>
      selected.find((x) => x.name === name) ||
      entries.find((x) => x.name === name),
  );
  if (free(dir) < input.reduce((n, x) => n + (x?.size || 0), 0) + 32 * 1048576)
    throw Error("空间不足 / Low disk space");
  const root = fs.mkdtempSync(join(dir, "JY-data-"));
  const files = paths(root);
  for (const [i, entry] of input.entries()) {
    if (!entry) continue;
    const dest = files[i];
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(entry.file, dest, fs.constants.COPYFILE_EXCL);
    if (care.hash(dest) !== entry.hash)
      throw Error("Source changed · " + entry.name);
  }
  care.check(files[0]);
  verify?.(path.dirname(files[0]));
  care.write(join(root, "profile.json"), { version: 1 });
  const cfg = care.read(config(home), {});
  if (cfg.pending) throw Error("请先重启 / Restart first");
  care.write(config(home), {
    previous: cfg.current || home,
    current: root,
    pending: true,
  });
  return root;
}
function info(home, data) {
  const cfg = care.read(config(home), {});
  let older = [];
  try {
    older = fs
      .readdirSync(path.dirname(home))
      .filter(
        (n) =>
          /^静雅棋境-\d+\.\d+\.\d+$/.test(n) &&
          n !== path.basename(home) &&
          fs.existsSync(join(path.dirname(home), n, "本地数据")),
      );
  } catch {}
  return {
    older,
    free: free(data),
    rollback: !!cfg.previous,
    pending: !!cfg.pending,
    root: path.dirname(data),
  };
}
module.exports = {
  active,
  loaded,
  rollback,
  inspect,
  snapshot,
  prepare,
  library,
  info,
  free,
};

module.exports.libraryEntries=function(dir){
 const entries=[];
 for(const name of names.slice(1,4)){
  const file=join(dir,name);
  if(!fs.existsSync(file))continue;
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.isSymbolicLink())throw Error("Invalid library");
  JSON.parse(fs.readFileSync(file,"utf8"));
  entries.push({name,file,size:stat.size,hash:care.hash(file)});
 }
 if(!entries.some(e=>e.name==="library.json"))throw Error("未找到棋谱库 / Missing library.json");
 return entries;
}
