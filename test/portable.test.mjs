import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { openCatalog } from "../tactics.cjs";
import portable from "../portable.cjs";
import upgrade from "../upgrade.cjs";
import { hash } from "../care.cjs";
const dir = fs.mkdtempSync(path.resolve(".build/profile-"));
const version = JSON.parse(fs.readFileSync("package.json")).version;
test("Copy into separate profile, verify, rollback, interrupt and reject changed snapshots", () => {
  const cat = openCatalog(
    dir,
    path.resolve(
      "release/静雅棋境-" + version + "/resources/app/starter.sqlite",
    ),
  );
  try {
    fs.writeFileSync(path.join(dir, "library.json"), '{"books":[]}');
    const snapshot = portable.snapshot(
      dir,
      dir,
      { prefs: { language: "en" } },
      cat,
      version,
    );
    const next = portable.snapshot(
      dir,
      dir,
      { prefs: { language: "en" } },
      cat,
      version,
      snapshot,
    );
    const selected = portable.inspect(next);
    const root = portable.prepare(dir, dir, selected, snapshot);
    assert.equal(portable.active(dir), root);
    portable.loaded(dir);
    assert.equal(portable.active(dir), root);
    portable.rollback(dir);
    assert.equal(portable.active(dir), dir);
    const src = path.join(next, "desk.json");
    fs.appendFileSync(src, " ");
    assert.throws(() => portable.inspect(next));
    fs.writeFileSync(
      path.join(dir, "jy-profile.json"),
      JSON.stringify({ starting: 99999999, current: root, previous: dir }),
    );
    assert.equal(portable.active(dir), dir);
  } finally {
    cat.close();
  }
});
test("Version ordering, archive containment, integrity and side-by-side staging", async () => {
  assert.ok(upgrade.newer("1.10.0", "1.9.9"));
  assert.ok(!upgrade.newer("1.6.0", "1.7.0"));
  for (const p of ["../old", "x/../../z", "C:/a", "a\\b", "a/NUL"])
    assert.throws(() => upgrade.safe(p));
  const file = path.join(dir, "fake.zip"),
    prefix = "静雅棋境-1.8.0/";
  fs.writeFileSync(
    file,
    zipSync({
      [prefix + "resources/app/package.json"]: strToU8(
        JSON.stringify({ name: "jingya-chess", version: "1.8.0" }),
      ),
      [prefix + "resources/app/main.cjs"]: strToU8(""),
      [prefix + "静雅棋境.exe"]: strToU8("fixture"),
    }),
  );
  const args = { file, dir, current: "1.7.0", sha: hash(file) };
  assert.throws(() => upgrade.extract({ ...args, sha: "wrong" }));
  const out = await upgrade.install(args);
  assert.equal(
    fs.readFileSync(path.join(out, "静雅棋境.exe"), "utf8"),
    "fixture",
  );
  await assert.rejects(upgrade.install(args));
});

test("Resume a partial package and reject an incorrect digest", async (t) => {
  const name = "JingYaChess-1.9.0-Windows-x64.zip",
    file = path.join(dir, name);
  fs.writeFileSync(file + ".partial", "abc");
  const complete = path.join(dir, "reference");
  fs.writeFileSync(complete, "abcdef");
  const item = { version: "1.9.0", name, size: 6, sha: hash(complete) };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.Range, "bytes=3-");
    return new Response("def", { status: 206 });
  });
  assert.equal(await upgrade.download(item, dir), file);
  assert.equal(hash(file), item.sha);
  fs.writeFileSync(file + ".other.partial", "abc");
  await assert.rejects(
    upgrade.download({ ...item, name: name + ".other", sha: "invalid" }, dir),
    /SHA256/,
  );
  assert.ok(!fs.existsSync(file + ".other"));
});
