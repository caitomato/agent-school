
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, rename, rm, open } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout } from "node:timers/promises";

export const repository = "https://github.com/caitomato/agent-school";
export const origin = "https://raw.githubusercontent.com/caitomato/agent-school/";
export const loaderVersion = "1.0.1";
export const dataDir = () => process.env.C2AI_SCHOOL_HOME || join(homedir(), ".c2ai-agent-school");
export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const json = (value) => JSON.stringify(value, null, 2) + "\n";
export const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
export const identifier = /^[a-z0-9][a-z0-9-]{0,140}$/;
export const isIdentifier = (value) => typeof value === "string" && identifier.test(value);
const hash = /^[a-f0-9]{64}$/;
const version = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export const bootFiles = [
  "school.md", "references/curriculum.json", "references/teaching-protocol.md",
  "references/onboarding.md", "references/safety-policy.md",
  "references/student-profile.md", "references/state-schema.json",
  "references/assessment-rubric.md", "references/learning-routes.md",
  "references/learning-graph.json",
];
const rootDocs = new Set(["school.md", "README.md", "README.en.md", "install.md", "llms.txt", "CHANGELOG.md", "NOTICE.md", "CONTRIBUTING.md", "CONTRIBUTORS.md", "ACKNOWLEDGEMENTS.md", "LICENSE", "SKILL.md"]);

export function isContentPath(path) {
  if (typeof path !== "string" || path.length > 250 || !/^[A-Za-z0-9][A-Za-z0-9_./-]*$/.test(path)) return false;
  if (path.split("/").some((part) => !part || part.startsWith(".") || part.endsWith(".") ||
      /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part))) return false;
  return rootDocs.has(path) || /^(references|courses|labs)\/[A-Za-z0-9][A-Za-z0-9_./-]*\.(md|json|txt)$/.test(path);
}
export function compareVersions(a, b) {
  if (!version.test(a) || !version.test(b)) throw new Error("Invalid version");
  const right = b.split(".").map(Number);
  return a.split(".").map(Number).reduce((result, part, i) => result || Math.sign(part - right[i]), 0);
}
export async function atomic(path, bytes) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temp, bytes, { flag: "wx", mode: 0o600 });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}
export async function withLock(path, action) {
  await mkdir(dirname(path), { recursive: true });
  let lock;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      lock = await open(path, "wx", 0o600);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await setTimeout(50);
    }
  }
  if (!lock) throw new Error("Busy file lock: " + path);
  try {
    return await action();
  } finally {
    await lock.close();
    await rm(path, { force: true });
  }
}
export function releaseIdentity(manifest) {
  const { content_id: _, ...contents } = manifest;
  return sha256(JSON.stringify(contents));
}
export function validateManifest(m) {
  if (m?.schema_version !== 1 || m.name !== "c2ai-agent-school" || m.repository !== repository ||
      m.entry !== "school.md" || m.changelog !== "CHANGELOG.md" || !version.test(m.version) ||
      !version.test(m.minimum_loader_version) || m.revision !== "v" + m.version ||
      !Number.isFinite(Date.parse(m.published_at)) || !hash.test(m.content_id) || !Array.isArray(m.files) ||
      !Array.isArray(m.courses) || m.files.length > 4000 || !m.migrations || Array.isArray(m.migrations) ||
      typeof m.migrations !== "object") throw new Error("Invalid manifest");
  const paths = new Set();
  const byPath = new Map();
  for (const row of m.files) {
    if (!isContentPath(row?.path) || paths.has(row.path.toLowerCase()) || !hash.test(row.sha256) ||
        !Number.isInteger(row.size) || row.size < 0 || row.size > 4_000_000 ||
        (row.lesson_id !== undefined && !isIdentifier(row.lesson_id))) throw new Error("Invalid manifest file");
    paths.add(row.path.toLowerCase());
    byPath.set(row.path, row);
  }
  const courses = new Set();
  const ids = new Set();
  for (const course of m.courses) {
    if (!isIdentifier(course?.id) || courses.has(course.id) || course.index !== "courses/" + course.id + "/course.json" ||
        !byPath.has(course.index) || !Array.isArray(course.lessons)) throw new Error("Invalid course index");
    courses.add(course.id);
    for (const lesson of course.lessons) {
      if (!isIdentifier(lesson?.id) || ids.has(lesson.id) || typeof lesson.path !== "string" ||
          !lesson.path.startsWith("courses/" + course.id + "/") ||
          byPath.get(lesson.path)?.lesson_id !== lesson.id) throw new Error("Invalid lesson index");
      ids.add(lesson.id);
    }
  }
  for (const [oldId, newId] of Object.entries(m.migrations)) {
    if (!isIdentifier(oldId) || ids.has(oldId) || !ids.has(newId)) throw new Error("Invalid lesson migration");
  }
  if ([m.entry, m.changelog, ...bootFiles].some((path) => !byPath.has(path)) || releaseIdentity(m) !== m.content_id) {
    throw new Error("Release identity mismatch or missing entry");
  }
  return m;
}
export function findFile(m, pathOrId) {
  const row = m.files.find((row) => row.path === pathOrId || row.lesson_id === pathOrId);
  if (!row) throw new Error("File absent from this release: " + pathOrId);
  return row;
}

async function fetchBytes(url, max, fetcher, headers) {
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store", headers });
  if (!response.ok || !response.body) throw new Error("Download failed: " + response.status + " " + url.pathname);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw new Error("Download exceeds expected size");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}
export async function downloadRepository(url, max, fetcher = fetch) {
  try {
    return await fetchBytes(url, max, fetcher);
  } catch (rawError) {
    if (!url.href.startsWith(origin)) throw rawError;
    const [, , , ref, ...pieces] = url.pathname.split("/");
    const path = pieces.join("/");
    if (!/^(main|v\d+\.\d+\.\d+)$/.test(ref) || !(isContentPath(path) || path === "manifest.json")) throw rawError;
    const api = new URL("https://api.github.com/repos/caitomato/agent-school/contents/" + path);
    api.searchParams.set("ref", ref);
    return fetchBytes(api, max, fetcher, { Accept: "application/vnd.github.raw+json" });
  }
}
function verify(row, bytes) {
  if (bytes.length !== row.size || sha256(bytes) !== row.sha256) throw new Error("Hash or size mismatch: " + row.path);
  return bytes;
}

export function createCache({ home = dataDir(), base = origin, download = downloadRepository } = {}) {
  const cache = join(home, "cache");
  const pointer = join(cache, "active.json");
  const manifestPath = (id) => join(cache, "versions", id + ".json");
  const objectPath = (row) => join(cache, "objects", row.sha256);
  const readManifest = async (id) => {
    if (!hash.test(id)) throw new Error("Invalid cached release identity");
    const m = validateManifest(await readJson(manifestPath(id)));
    if (m.content_id !== id) throw new Error("Cached manifest mismatch");
    return m;
  };
  const get = async (m, pathOrId, { offline = false } = {}) => {
    const row = findFile(m, pathOrId);
    try {
      return verify(row, await readFile(objectPath(row)));
    } catch (error) {
      if (offline) throw error;
    }
    const bytes = verify(row, await download(new URL(m.revision + "/" + row.path, base), row.size));
    await atomic(objectPath(row), bytes);
    return bytes;
  };
  async function active() {
    const ids = await readJson(pointer).catch(() => ({}));
    const manifests = [];
    for (const id of [ids.current, ids.previous].filter(Boolean)) {
      try {
        const m = await readManifest(id);
        await Promise.all(bootFiles.map((path) => get(m, path, { offline: true })));
        manifests.push(m);
      } catch {
        // A previous verified release can cover a damaged active release.
      }
    }
    return { current: manifests[0], previous: manifests[1] };
  }
  async function refresh({ offline = false, course = null, lesson = null } = {}) {
    const { current } = await active();
    if (offline) {
      if (!current) throw new Error("No verified cached release");
      return { manifest: current, mode: "offline" };
    }
    try {
      const remote = validateManifest(JSON.parse(await download(new URL("main/manifest.json", base), 2_000_000)));
      if (compareVersions(remote.minimum_loader_version, loaderVersion) > 0) throw new Error("This release needs a newer loader");
      if (current) {
        const order = compareVersions(remote.version, current.version);
        if (order < 0 || (order === 0 && remote.content_id !== current.content_id)) throw new Error("Unexpected release rollback or rewrite");
        if (order === 0) return { manifest: current, mode: "current" };
      }
      const files = new Set(bootFiles);
      const nextId = Object.hasOwn(remote.migrations, lesson) ? remote.migrations[lesson] : lesson;
      const selected = remote.courses.find((item) => item.lessons.some(({ id }) => id === nextId))
        ?? remote.courses.find(({ id }) => id === course);
      if (selected) files.add(selected.index);
      const changedLesson = remote.files.find((row) => row.lesson_id && row.lesson_id === nextId);
      if (changedLesson) files.add(changedLesson.path);
      if (!changedLesson && nextId) {
        const lab = remote.files.find((row) => row.path === "labs/" + nextId + "/README.md");
        if (lab) files.add(lab.path);
      }
      await Promise.all([...files].map((path) => get(remote, path)));
      await atomic(manifestPath(remote.content_id), json(remote));
      return await withLock(pointer + ".lock", async () => {
        const latest = await active();
        if (latest.current && compareVersions(latest.current.version, remote.version) >= 0) {
          return { manifest: latest.current, mode: "current" };
        }
        await atomic(pointer, json({ current: remote.content_id, previous: latest.current?.content_id ?? null }));
        return { manifest: remote, mode: "updated" };
      });
    } catch (error) {
      if (!current) throw error;
      return { manifest: current, mode: "fallback", reason: error.message };
    }
  }
  return { refresh, get, active, readManifest };
}
