
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isContentPath, readJson, identifier } from "../publish/loader/scripts/runtime.mjs";

export const root = resolve(import.meta.dirname, "..");
export async function list(directory, prefix = "") {
  const result = [];
  for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error("Symlink in publication tree: " + entry.name);
    const path = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await list(directory, path));
    else if (entry.isFile()) result.push(path);
  }
  return result.sort();
}
export async function catalog(directory = root) {
  const ids = (await readdir(join(directory, "courses"), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const courses = [];
  for (const id of ids) {
    if (!identifier.test(id)) throw new Error("Invalid course id: " + id);
    const path = "courses/" + id;
    const [course, sources] = await Promise.all([
      readJson(join(directory, path, "course.json")), readJson(join(directory, path, "sources.json")),
    ]);
    if (course.id !== id || !course.title || !course.description || !Array.isArray(course.lessons)) throw new Error("Invalid course: " + id);
    if (sources.publish !== true || !sources.license || !sources.author ||
        !["original", "authorized"].includes(sources.provenance) ||
        (sources.provenance === "authorized" && !(sources.authorization && sources.source))) throw new Error("Course has no publication grant: " + id);
    const upstream = sources.upstream;
    if (upstream && (typeof upstream !== "string" || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(upstream))) {
      throw new Error("Invalid source repository: " + id);
    }
    courses.push({ ...course, index: path + "/course.json", upstream });
  }
  const labs = await readJson(join(directory, "labs/catalog.json"));
  const routes = await readJson(join(directory, "references/routes.json"));
  return { courses, labs, routes };
}
export async function contentPaths(directory) {
  const children = await readdir(directory, { withFileTypes: true });
  const rootFiles = children.filter((entry) => entry.isFile() && isContentPath(entry.name)).map((entry) => entry.name);
  const nested = await Promise.all(["courses", "labs", "references"].map((path) => list(directory, path)));
  const included = [];
  for (const path of nested.flat()) {
    if (isContentPath(path)) included.push(path);
    else if (!/^labs\/[a-z0-9-]+\/[a-z-]+\.mjs$/.test(path)) throw new Error("Unexpected file in publication tree: " + path);
  }
  return [...rootFiles, ...included].sort();
}
export async function readContent(directory, path) {
  return readFile(join(directory, path));
}
