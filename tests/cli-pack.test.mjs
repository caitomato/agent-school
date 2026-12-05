import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { root } from "../scripts/catalog.mjs";
import { bootFiles, readJson, sha256 } from "../publish/loader/scripts/runtime.mjs";
import { newStudent } from "../publish/loader/scripts/state.mjs";

test("npm tarball installs an independent CLI and preserves progress on loader updates", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "c2ai-cli-pack-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const npm = process.env.npm_execpath;
  assert(npm, "Run with npm run test:cli");
  const env = { ...process.env, C2AI_SCHOOL_HOME: join(dir, "school-data") };
  const packed = execFileSync(process.execPath, [npm, "pack", "./cli", "--json", "--pack-destination", dir], { cwd: root, encoding: "utf8" });
  const [{ filename }] = JSON.parse(packed);
  const tar = join(dir, filename);
  await writeFile(join(dir, "package.json"), '{"private":true}');
  execFileSync(process.execPath, [npm, "install", "--offline", "--ignore-scripts", tar], { cwd: dir, stdio: "pipe" });
  const run = (...args) => spawnSync(process.execPath, [npm, "exec", "--offline", "--", "c2ai-school", ...args], { cwd: dir, env, encoding: "utf8" });
  const ok = (...args) => {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const scope = ["--project", "--codex"];
  assert(ok("install", ...scope).installed.includes(".agents"));
  assert(ok("install", "--project", "--claude").installed.includes(".claude"));
  assert.equal(ok("status", ...scope).installedLoaderVersion, "2.0.0");
  assert.equal(ok("doctor", ...scope, "--offline").bundledLoader, true);

  const manifest = await readJson(join(root, "manifest.json"));
  const cache = join(env.C2AI_SCHOOL_HOME, "cache");
  await mkdir(join(cache, "versions"), { recursive: true });
  await mkdir(join(cache, "objects"));
  await writeFile(join(cache, "active.json"), JSON.stringify({ current: manifest.content_id }));
  await writeFile(join(cache, "versions", manifest.content_id + ".json"), JSON.stringify(manifest));
  for (const path of bootFiles) {
    const bytes = await readFile(join(root, path));
    await writeFile(join(cache, "objects", sha256(bytes)), bytes);
  }
  const student = { ...newStudent("default", "1.0.2"), current_course: "pi-agent", current_lesson: "pi-agent--runtime-reading", current_step: "check" };
  const students = join(env.C2AI_SCHOOL_HOME, "students");
  await mkdir(students);
  await writeFile(join(students, "default.json"), JSON.stringify(student));

  assert.equal(ok("courses", "--offline").length, 6);
  assert.equal(ok("update", "--offline").version, manifest.version);
  assert.equal(ok("progress").current_step, "check");
  for (const args of [["update", "--loader", ...scope], ["reset"], ["uninstall", ...scope]]) {
    assert.match(run(...args).stderr, /--yes to confirm/);
  }
  assert(ok("update", "--loader", ...scope, "--yes").backup);
  assert.deepEqual(ok("progress").completed_lessons, []);
  assert(ok("uninstall", ...scope, "--yes").backup);
  assert.equal(ok("status", ...scope).installed, false);
  assert(ok("reset", "--yes").backup);
  assert.equal(ok("progress"), null);
});
