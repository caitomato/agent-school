
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, cp, readFile, writeFile, rm, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { zipSync, strToU8 } from "fflate";
import { openArchive } from "../scripts/extract-content.mjs";
import { htmlToNotes } from "../scripts/html-to-notes.mjs";
import { makeManifest } from "../scripts/build-manifest.mjs";
import { root } from "../scripts/catalog.mjs";
import { createCache, downloadRepository, isContentPath, readJson, releaseIdentity, validateManifest } from "../publish/loader/scripts/runtime.mjs";
import { applyRelease, createStateStore, newStudent } from "../publish/loader/scripts/state.mjs";

async function temp(t) {
  const path = await mkdtemp(join(tmpdir(), "c2ai-test-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}
function commandScript(script, args, { cwd = root, input, home } = {}) {
  const result = spawnSync(process.execPath, [join(root, script), ...args], {
    cwd, input, encoding: "utf8", env: { ...process.env, ...(home && { C2AI_SCHOOL_HOME: home }) },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}
const run = (args, options) => commandScript("scripts/sync.mjs", args, options);
const readResult = (...args) => JSON.parse(run(...args));

test("entry can be discovered, initial lesson is personalized, then a new process resumes", async (t) => {
  const home = await temp(t);
  const options = { home };
  const start = readResult(["start", "--local", "."], options);
  assert.equal(start.student, null);
  assert.match(await readFile(join(root, "README.md"), "utf8"), /\(school\.md\)/);
  assert.match(start.entry, /references\/onboarding\.md/);
  const onboarding = run(["get", "references/onboarding.md", "--local", "."], options);
  assert.match(onboarding, /1\. .*编程基础/);
  assert.match(onboarding, /2\. .*主要目标/);
  assert.match(onboarding, /3\. .*读源码/);
  const args = ["onboard", "--local", ".", "--goal", "学习源码"];
  const zero = readResult([...args, "--experience", "zero", "--format", "visual"], options);
  const experienced = readResult([...args, "--experience", "developer", "--format", "source"], options);
  assert.equal(zero.selected_route, "beginner");
  assert.equal(zero.current_lesson, "ai-app-dev--foundations");
  assert.equal(experienced.current_lesson, "pi-agent--runtime-reading");
  assert.equal(experienced.skill_profile.architecture.level, "unassessed");
  const lesson = run(["get", experienced.current_lesson, "--local", "."], options);
  assert.match(lesson, /追踪一次模型请求/);
  assert.doesNotMatch(lesson, /验证工作区隔离/);
  const saved = readResult(["state", "save", "-", "--expect", "new"], { ...options, input: JSON.stringify({ ...experienced, current_step: "practice" }) });
  const resumed = readResult(["start", "--local", "."], options);
  assert.deepEqual(resumed.student, saved);
  assert.equal(resumed.student.current_step, "practice");
  assert.equal(readResult(["next", "agent-loop", "--local", "."], options).id, "llm-api");
});

test("Codex and Claude Code package independently in clean project scopes", async (t) => {
  const cwd = await temp(t);
  for (const [client, folder] of [["codex", ".agents"], ["claude", ".claude"]]) {
    const destination = join(cwd, folder, "skills", "c2ai-agent-school");
    assert.equal(commandScript("scripts/install.mjs", [client, "--project"], { cwd }).trim(), destination);
    await assert.rejects(readFile(join(destination, "SKILL.md")), { code: "ENOENT" });
    commandScript("scripts/install.mjs", [client, "--project", "--apply"], { cwd });
    assert.match(await readFile(join(destination, "SKILL.md"), "utf8"), /^---\s+name: c2ai-agent-school/);
    assert.deepEqual((await readdir(join(destination, "scripts"))).sort(), ["plan.mjs", "runtime.mjs", "school.mjs", "state.mjs"]);
    const result = spawnSync(process.execPath, [join(destination, "scripts/school.mjs"), "start", "--local", root], { cwd, encoding: "utf8", env: { ...process.env, C2AI_SCHOOL_HOME: cwd } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /"student": null/);
    const duplicate = spawnSync(process.execPath, [join(root, "scripts/install.mjs"), client, "--project", "--apply"], { cwd, encoding: "utf8" });
    assert.match(duplicate.stderr, /already exists/);
  }
});

test("schema 0 migrates with a backup, and stale state writes are rejected", async (t) => {
  const home = await temp(t);
  const folder = join(home, "students");
  await mkdir(folder);
  await writeFile(join(folder, "default.json"), JSON.stringify({ schema_version: 0, student_id: "default", completed: ["old-lesson"] }));
  const store = createStateStore({ home });
  const version1 = await store.load();
  assert.deepEqual(version1.completed_lessons, ["old-lesson"]);
  assert.equal((await readdir(join(folder, "backups"))).length, 1);
  assert.equal((await store.save({ ...version1, current_step: "check" }, 0)).revision, 1);
  await assert.rejects(store.save(version1, 0), /State changed/);
});

test("ZIP names and release paths are constrained and HTML is read as static content", async () => {
  assert.throws(() => openArchive(zipSync({ "../outside.md": strToU8("x") })), /Unsafe/);
  assert.throws(() => openArchive(zipSync({ "source/ONE.md": strToU8("x"), "source/one.md": strToU8("y") })), /duplicate/);
  assert.equal(isContentPath("courses/../../outside.md"), false);
  assert.equal(isContentPath("courses/NUL.md"), false);
  assert.equal(isContentPath("courses/lesson%2f..md"), false);
  assert.equal(isContentPath("scripts/start.mjs"), false);
  const manifest = await readJson(join(root, "manifest.json"));
  manifest.files[0].path = "courses/../.env";
  manifest.content_id = releaseIdentity(manifest);
  assert.throws(() => validateManifest(manifest), /Invalid manifest file/);
  const notes = htmlToNotes("<body><h1>中文</h1><script>throw 1</script><div class='mermaid'>graph LR; A--&gt;B</div><pre><code>const x = \`hi\`;</code></pre><table><tr><th>Type</th></tr><tr><td>A|B</td></tr></table></body>");
  assert.match(notes, /# 中文/);
  assert.match(notes, /mermaid[\s\S]*A-->B/);
  assert.match(notes, /const x/);
  assert.match(notes, /A\\\|B/);
  assert.doesNotMatch(notes, /throw 1/);
});

test("an unavailable Raw host falls back to the same GitHub repo, tag and bytes", async () => {
  const requests = [];
  const body = "# School entry";
  const fetcher = async (url, options) => {
    requests.push({ url, options });
    if (url.hostname === "raw.githubusercontent.com") throw new Error("Connection reset");
    return new Response(body);
  };
  const url = new URL("https://raw.githubusercontent.com/caitomato/agent-school/v1.0.2/school.md");
  assert.equal((await downloadRepository(url, 400, fetcher)).toString(), body);
  assert.equal(requests[1].url.href, "https://api.github.com/repos/caitomato/agent-school/contents/school.md?ref=v1.0.2");
  assert.equal(requests[1].options.headers.Accept, "application/vnd.github.raw+json");
  await assert.rejects(downloadRepository(new URL("https://raw.githubusercontent.com/example/repo/main/school.md"), 400, fetcher), /Connection reset/);
  assert.equal(requests.length, 3);
});

test("release changes appear lazily, corruption and outage keep a verified cache, existing progress migrates", async (t) => {
  const home = await temp(t);
  const repo = await temp(t);
  const old = await readJson(join(root, "manifest.json"));
  const [major, minor, patch] = old.version.split(".").map(Number);
  const nextVersion = [major, minor, patch + 1].join(".");
  for (const name of ["courses", "references", "labs", "school.md", "CHANGELOG.md", "release.json"]) {
    await cp(join(root, name), join(repo, name), { recursive: true });
  }
  const courseId = "new-course";
  const lessonId = "new-course--new-lesson";
  const index = "courses/" + courseId + "/course.json";
  const lesson = "courses/" + courseId + "/lessons/" + lessonId + ".md";
  await mkdir(join(repo, "courses", courseId, "lessons"), { recursive: true });
  await writeFile(join(repo, index), JSON.stringify({ id: courseId, title: "New course", description: "New topic", lessons: [{ id: lessonId, path: lesson, title: "New lesson", prerequisites: [] }] }));
  await writeFile(join(repo, "courses", courseId, "sources.json"), JSON.stringify({ author: "test", license: "MIT", provenance: "original", publish: true }));
  await writeFile(join(repo, lesson), "New chapter body\n");
  const oldLesson = "pi-agent--runtime-reading";
  const oldIndex = "courses/pi-agent/course.json";
  const oldCourse = await readJson(join(repo, oldIndex));
  oldCourse.lessons = [];
  await writeFile(join(repo, oldIndex), JSON.stringify(oldCourse));
  await writeFile(join(repo, "release.json"), JSON.stringify({
    version: nextVersion, minimum_loader_version: "1.0.0", published_at: "2026-12-05T00:00:00.000Z", migrations: { [oldLesson]: lessonId },
  }));
  const next = await makeManifest(repo);
  let publish = old;
  let corrupt = false;
  let offline = false;
  const requests = [];
  const server = createServer(async (request, response) => {
    const path = request.url;
    requests.push(path);
    if (offline) { response.writeHead(503).end(); return; }
    if (path === "/") { response.end(await readFile(join(root, "README.md"))); return; }
    if (path === "/main/manifest.json") { response.end(JSON.stringify(publish)); return; }
    const [, ref, ...parts] = path.split("/");
    const current = ref === next.revision ? next : old;
    const name = parts.join("/");
    if (!current.files.some((row) => row.path === name)) { response.writeHead(404).end(); return; }
    if (corrupt && name === lesson) { response.end("bad"); return; }
    try { response.end(await readFile(join(ref === next.revision ? repo : root, name))); }
    catch { response.writeHead(404).end(); }
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const readme = await (await fetch(base)).text();
  const discovered = /\[教务入口\]\(([^)]+)\)/.exec(readme)?.[1];
  assert.equal(discovered, "school.md");
  const entry = await (await fetch(new URL(old.revision + "/" + discovered, base))).text();
  assert.match(entry, /references\/onboarding\.md/);
  const cache = createCache({ home, base });
  const store = createStateStore({ home });
  const student = await store.save({ ...newStudent(), current_course: "pi-agent", current_lesson: oldLesson,
    current_step: "verify", in_progress_lessons: [oldLesson], completed_lessons: ["ai-app-dev--foundations"] }, null);
  const initial = await cache.refresh({ course: student.current_course, lesson: oldLesson });
  assert.equal(initial.manifest.version, old.version);
  assert.equal(requests.filter((path) => path.includes("/lessons/")).length, 1);
  await cache.get(old, oldLesson, { offline: true });
  publish = next;
  corrupt = true;
  assert.equal((await cache.refresh({ course: student.current_course, lesson: oldLesson })).mode, "fallback");
  assert.equal((await cache.active()).current.content_id, old.content_id);
  corrupt = false;
  const upgraded = await cache.refresh({ course: student.current_course, lesson: oldLesson });
  assert.equal(upgraded.mode, "updated");
  assert(upgraded.manifest.courses.some(({ id }) => id === courseId));
  const indexSummary = JSON.parse(await cache.get(next, "references/curriculum.json", { offline: true }));
  assert.equal(indexSummary.courses.find(({ id }) => id === courseId).lessonCount, 1);
  assert(!indexSummary.courses.some(({ lessons }) => lessons));
  assert.equal((await cache.active()).previous.content_id, old.content_id);
  assert.equal((await cache.get(next, lessonId, { offline: true })).toString(), "New chapter body\n");
  assert.equal((await cache.get(next, index, { offline: true })).length > 0, true);
  assert.deepEqual(await store.load(), student);
  const migrated = applyRelease(student, next);
  assert.equal(migrated.current_lesson, lessonId);
  assert.equal(migrated.current_course, courseId);
  assert.equal(migrated.current_step, "verify");
  assert.deepEqual(migrated.completed_lessons, student.completed_lessons);
  await store.save(migrated, student.revision);
  offline = true;
  assert.equal((await cache.refresh()).mode, "fallback");
  assert.equal((await cache.refresh({ offline: true })).manifest.content_id, next.content_id);
  assert.equal((await cache.get(old, oldLesson, { offline: true })).length > 0, true);
  assert.equal((await store.load()).current_lesson, lessonId);
});
