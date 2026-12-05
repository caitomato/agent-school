
import { join, resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { atomic, json, readJson, repository, releaseIdentity, sha256, validateManifest } from "../publish/loader/scripts/runtime.mjs";
import { root, catalog, contentPaths, readContent } from "./catalog.mjs";

export async function makeManifest(directory = root, { check = false } = {}) {
  const config = await readJson(join(directory, "release.json"));
  const graph = await catalog(directory);
  const graphPath = "references/curriculum.json";
  const routeGraph = "references/learning-graph.json";
  const generated = new Map([
    [graphPath, Buffer.from(json({
      courses: graph.courses.map(({ id, title, description, index, lessons }) => ({ id, title, description, index, lessonCount: lessons.length })),
      labs: graph.labs, routes: graph.routes,
    }))],
    [routeGraph, Buffer.from(json({
      courses: graph.courses.map(({ id, lessons }) => ({
        id, lessons: lessons.map(({ id, title, path, prerequisites }) => ({ id, title, path, prerequisites })),
      })),
      labs: graph.labs, routes: graph.routes,
    }))],
  ]);
  const paths = new Set([...await contentPaths(directory), ...generated.keys()]);
  const rows = new Map(graph.courses.flatMap(({ lessons }) => lessons.map(({ id, path }) => [path, id])));
  const files = await Promise.all([...paths].sort().map(async (path) => {
    const content = generated.get(path) ?? await readContent(directory, path);
    return { path, sha256: sha256(content), size: content.length, ...(rows.has(path) && { lesson_id: rows.get(path) }) };
  }));
  const manifest = {
    schema_version: 1, name: "c2ai-agent-school", repository,
    version: config.version, revision: "v" + config.version, published_at: config.published_at,
    entry: "school.md", changelog: "CHANGELOG.md", minimum_loader_version: config.minimum_loader_version,
    courses: graph.courses.map(({ id, index, lessons }) => ({ id, index, lessons: lessons.map(({ id, path }) => ({ id, path })) })),
    migrations: config.migrations, files,
  };
  manifest.content_id = releaseIdentity(manifest);
  validateManifest(manifest);
  const artifacts = [["manifest.json", Buffer.from(json(manifest))], ...generated];
  for (const [path, bytes] of artifacts) {
    const destination = join(directory, path);
    if (check) {
      if (!bytes.equals(await readFile(destination))) throw new Error(path + " is outdated. Run npm run manifest.");
    } else await atomic(destination, bytes);
  }
  return manifest;
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const { version, files } = await makeManifest(root, { check: process.argv.includes("--check") });
  console.log("Release " + version + ", " + files.length + " verified entries");
}
