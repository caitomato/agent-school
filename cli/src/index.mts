#!/usr/bin/env node
import { access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import type { Curriculum } from "../../packages/core/contracts.mts";
import { createCache, dataDir, downloadRepository, errno, errorMessage, json, loaderVersion, origin, readJson, validateManifest } from "../../publish/loader/scripts/runtime.mts";
import { applyRelease, createStateStore } from "../../publish/loader/scripts/state.mts";
import { type Client, installed, installedVersion, skillPath, uninstall, writeSkill } from "./install.mts";

const help = "c2ai-school [install|update|status|doctor|courses|progress|reset|uninstall] [--codex|--claude] [--project] [--offline] [--student ID] [--yes]\nupdate --loader replaces the installed Skill with the bundled loader.";
async function run() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    codex: { type: "boolean" }, claude: { type: "boolean" }, project: { type: "boolean" },
    offline: { type: "boolean" }, yes: { type: "boolean", short: "y" },
    loader: { type: "boolean" }, student: { type: "string" }, help: { type: "boolean", short: "h" },
  } });
  const [command = "install"] = positionals;
  if (values.help) { console.log(help); return; }
  if (positionals.length > 1 || values.codex && values.claude || values.loader && command !== "update") throw new Error(help);
  const client: Client = values.claude || (!values.codex && process.env.CLAUDE_CODE_ENTRYPOINT) ? "claude" : "codex";
  const path = skillPath(client, values.project ?? false);
  const source = resolve(import.meta.dirname, "../../publish/loader");
  const confirm = async (message: string) => {
    if (values.yes) return;
    if (!process.stdin.isTTY) throw new Error(message + " Use --yes to confirm in a noninteractive shell.");
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (!/^(y|yes)$/i.test((await prompt.question(message + " [y/N] ")).trim())) throw new Error("Cancelled");
    } finally { prompt.close(); }
  };
  if (command === "install" || command === "update" && values.loader) {
    const exists = await installed(path);
    if (exists && command === "install") throw new Error("Skill folder already exists. Use update --loader.");
    if (exists) await confirm("Replace Skill at " + path + "?");
    const backup = await writeSkill(path, client, source, exists);
    console.log(json({ installed: path, backup, loaderVersion }));
    return;
  }
  if (command === "uninstall") {
    if (await installed(path)) await confirm("Uninstall Skill at " + path + "?");
    console.log(json({ uninstalled: path, backup: await uninstall(path) }));
    return;
  }
  const config = await readJson<{ default_student?: string; sync?: "online" | "offline" }>(join(dataDir(), "config.json")).catch((error: unknown) => {
    if (!errno(error, "ENOENT")) throw error;
    return { default_student: undefined, sync: undefined };
  });
  const offline = values.offline || config.sync === "offline";
  const state = createStateStore({ student: values.student ?? config.default_student });
  const cache = createCache();
  switch (command) {
    case "progress": console.log(json(await state.load())); return;
    case "reset": {
      await confirm("Move the selected student record to backups?");
      console.log(json({ backup: await state.reset() }));
      return;
    }
    case "status": {
      const active = await cache.active();
      const version = await installedVersion(path);
      console.log(json({ bundledLoaderVersion: loaderVersion, installedLoaderVersion: version, installed: version !== null, path, data: dataDir(), version: active.current?.version ?? null }));
      return;
    }
    case "doctor": {
      const checks = { node: process.version, skill: await installed(path), bundledLoader: false, repository: offline ? "skipped" : "unavailable" };
      try { await access(join(source, "scripts/school.mjs")); checks.bundledLoader = true; } catch { /* reported below */ }
      if (!offline) {
        try {
          const bytes = await downloadRepository(new URL("main/manifest.json", origin), 2_000_000);
          checks.repository = validateManifest(JSON.parse(bytes.toString("utf8"))).version;
        } catch (error) { checks.repository = errorMessage(error); }
      }
      console.log(json(checks));
      return;
    }
    case "courses":
    case "update": {
      const student = await state.load();
      const snapshot = await cache.refresh({ offline, course: student?.current_course, lesson: student?.current_lesson });
      if (command === "update") {
        const next = student && applyRelease(student, snapshot.manifest);
        if (student && next && JSON.stringify(student) !== JSON.stringify(next)) await state.save(next, student.revision);
        console.log(json({ version: snapshot.manifest.version, mode: snapshot.mode, reason: snapshot.reason }));
      } else {
        const bytes = await cache.get(snapshot.manifest, "references/curriculum.json", { offline: true });
        const curriculum = JSON.parse(bytes.toString("utf8")) as Curriculum;
        console.log(json(curriculum.courses));
      }
      return;
    }
    default: throw new Error(help);
  }
}

await run().catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exitCode = 1;
});
