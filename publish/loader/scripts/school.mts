import type { LearningGraph, Manifest } from "../../../packages/core/contracts.mts";
import type { Snapshot } from "./runtime.mts";
interface Config { sync?: "online" | "offline"; default_student?: string }

import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createCache, dataDir, json, readJson, validateManifest, findFile, sha256, identifier, errno } from "./runtime.mts";
import { applyRelease, createStateStore, validateState } from "./state.mts";
import { chooseNext, onboard } from "./plan.mts";

function args(items: string[]) {
  const options: Record<string, string | undefined> = {};
  let offline = false;
  const positionals = [];
  const flags = new Set(["offline"]);
  const values = new Set(["local", "student", "expect", "version", "import-root", "experience", "goal", "format"]);
  while (items.length) {
    const item = items.shift();
    if (!item) continue;
    if (!item.startsWith("--")) {
      positionals.push(item);
      continue;
    }
    const key = item.slice(2);
    if (flags.has(key)) offline = true;
    else if (values.has(key) && items[0] && !items[0].startsWith("--")) options[key] = items.shift();
    else throw new Error("Invalid option: " + item);
  }
  return { options, positionals, offline };
}
export async function runSchool(argv: string[] = process.argv.slice(2)) {
  const [command, ...arguments_] = argv;
  const { options, positionals, offline: requestedOffline } = args(arguments_);
  const config: Config = await readJson<Config>(join(dataDir(), "config.json")).catch((error) => {
    if (!errno(error, "ENOENT")) throw error;
    return {};
  });
  if (config?.sync !== undefined && !["online", "offline"].includes(config.sync)) throw new Error("Invalid sync preference");
  const studentId = options.student ?? config?.default_student ?? "default";
  const offline = requestedOffline || config?.sync === "offline";
  const state = createStateStore({ student: studentId });
  const cache = createCache();
  const local = options.local && resolve(options.local);
  const legacyRoot = options["import-root"] && resolve(options["import-root"]);

  async function localImport() {
    if (!legacyRoot) return null;
    const pointer = await readJson<{ sha256: string }>(join(legacyRoot, "current-import.json"));
    if (!/^[a-f0-9]{64}$/.test(pointer.sha256)) throw new Error("Invalid local import");
    const material = join(legacyRoot, "imports", pointer.sha256);
    const directories = await readdir(join(material, "courses"), { withFileTypes: true });
    const indexes = directories.filter((item) => item.isDirectory() && identifier.test(item.name))
      .map(({ name: id }) => ({ id, index: join(material, "courses", id, "course.json") }));
    return { material, indexes };
  }

  async function session(): Promise<Snapshot> {
    if (local) {
      const manifest = validateManifest(await readJson(join(local, "manifest.json")));
      return { manifest, mode: "local" };
    }
    if (options.version) {
      const manifest = await cache.readManifest(options.version);
      return { manifest, mode: "pinned-cache" };
    }
    const student = await state.load();
    return cache.refresh({ offline, course: student?.current_course, lesson: student?.current_lesson });
  }
  async function getFile(manifest: Manifest, path: string) {
    if (legacyRoot && identifier.test(path) && path.includes("--")) {
      const imported = await localImport();
      if (!imported) throw new Error("Missing local import");
      const { material, indexes } = imported;
      const prefix = path.split("--")[0];
      const course = indexes.find(({ id }) => id === prefix);
      if (course) {
        const index = await readJson<{ lessons: { id: string; path: string }[] }>(course.index);
        const lesson = index.lessons.find(({ id }) => id === path);
        if (lesson && ["lessons", "eli5"].some((section) =>
          lesson.path === "courses/" + prefix + "/" + section + "/" + path + ".md")) {
          return readFile(join(material, lesson.path));
        }
      }
    }
    if (!local) return cache.get(manifest, path, { offline });
    const row = findFile(manifest, path);
    const bytes = await readFile(join(local, row.path));
    if (bytes.length !== row.size || sha256(bytes) !== row.sha256) throw new Error("Local file checksum mismatch: " + row.path);
    return bytes;
  }

  switch (command) {
    case "start": {
      const snapshot = await session();
      const student = await state.load();
      let progress = student && applyRelease(student, snapshot.manifest);
      if (student && progress && JSON.stringify(student) !== JSON.stringify(progress)) {
        progress = await state.save(progress, student.revision);
      }
      const entry = await getFile(snapshot.manifest, snapshot.manifest.entry);
      const localCourses = (await localImport())?.indexes;
      process.stdout.write(json({
        mode: snapshot.mode, reason: snapshot.reason, version: snapshot.manifest.version, release: snapshot.manifest.content_id,
        entry: entry.toString("utf8"), curriculum: "references/curriculum.json", student: progress, localCourses,
      }));
      break;
    }
    case "onboard":
    case "next": {
      const { manifest } = await session();
      const graph = JSON.parse((await getFile(manifest, "references/learning-graph.json")).toString("utf8")) as LearningGraph;
      if (command === "onboard") {
        process.stdout.write(json(onboard(graph, {
          experience: options.experience, goal: options.goal, format: options.format,
          studentId, version: manifest.version,
        })));
      } else {
        const student = await state.load();
        if (!student) throw new Error("Create a student state first");
        process.stdout.write(json(chooseNext(graph, applyRelease(student, manifest), positionals[0])));
      }
      break;
    }
    case "get": {
      const [path] = positionals;
      if (!path) throw new Error("Usage: school.mjs get <manifest path or lesson ID>");
      const { manifest } = await session();
      process.stdout.write(await getFile(manifest, path));
      break;
    }
    case "state": {
      const [action, file = "-"] = positionals;
      if (action === "show" || action === "export") {
        const student = await state.load();
        if (action === "show" || file === "-") process.stdout.write(json(student));
        else {
          const { writeFile } = await import("node:fs/promises");
          await writeFile(file, json(student), { flag: "wx", mode: 0o600 });
        }
      } else if (action === "save" || action === "import") {
        if (options.expect === undefined || !/^(new|\d+)$/.test(options.expect)) throw new Error("Supply --expect new or the current revision");
        const { stdin } = await import("node:process");
        const chunks: Buffer[] = [];
        let size = 0;
        if (file === "-") {
          for await (const chunk of stdin) {
            size += chunk.length;
            if (size > 2_000_000) throw new Error("Student state is too large");
            chunks.push(chunk);
          }
        }
        const input = file === "-" ? Buffer.concat(chunks) : await readFile(file);
        if (input.length > 2_000_000) throw new Error("Student state is too large");
        const student = validateState(JSON.parse(input.toString("utf8")));
        const saved = await state.save(student, options.expect === "new" ? null : Number(options.expect));
        process.stdout.write(json(saved));
      } else throw new Error("Use state show, save, export, or import");
      break;
    }
    case "home":
      process.stdout.write(dataDir() + "\n");
      break;
    default:
      throw new Error("Usage: school.mjs start | get <path or id> | onboard | next [node-id] | state <show|save|export|import> | home");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await runSchool();
