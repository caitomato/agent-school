import type { Catalog, Course, Lab, Route } from "../packages/core/contracts.mts";
interface Source {
  publish: boolean;
  license: string;
  author: string;
  provenance: string;
  authorization?: string;
  source?: string;
  upstream?: string;
}

import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isContentPath, readJson, identifier } from "../publish/loader/scripts/runtime.mts";

export const root = resolve(import.meta.dirname, "..");
const localArtifacts = new Set(["__pycache__", ".pytest_cache", ".venv"]);

export async function list(directory: string, prefix = ""): Promise<string[]> {
  const result = [];
  for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
    if (localArtifacts.has(entry.name)) continue;
    if (entry.isSymbolicLink()) throw new Error("Symlink in publication tree: " + entry.name);
    const path = prefix ? prefix + "/" + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await list(directory, path));
    else if (entry.isFile()) result.push(path);
  }
  return result.sort();
}
export async function catalog(directory = root): Promise<Catalog> {
  const ids = (await readdir(join(directory, "courses"), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const courses = [];
  for (const id of ids) {
    if (!identifier.test(id)) throw new Error("Invalid course id: " + id);
    const path = "courses/" + id;
    const [course, sources] = await Promise.all([
      readJson<Course>(join(directory, path, "course.json")), readJson<Source>(join(directory, path, "sources.json")),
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
  const labs = await readJson<Lab[]>(join(directory, "labs/catalog.json"));
  const routes = await readJson<Route[]>(join(directory, "references/routes.json"));
  return { courses, labs, routes };
}
export async function contentPaths(directory: string) {
  const children = await readdir(directory, { withFileTypes: true });
  const rootFiles = children.filter((entry) => entry.isFile() && isContentPath(entry.name)).map((entry) => entry.name);
  const nested = await Promise.all(["courses", "labs", "references"].map((path) => list(directory, path)));
  const included = [];
  for (const path of nested.flat()) {
    if (isContentPath(path)) included.push(path);
    else if (!/^labs\/(?:[a-z0-9-]+\/[a-z-]+\.mjs|(?:python|typescript)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:py|mts|toml))$/.test(path)) throw new Error("Unexpected file in publication tree: " + path);
  }
  return [...rootFiles, ...included].sort();
}
export async function readContent(directory: string, path: string) {
  return readFile(join(directory, path));
}
