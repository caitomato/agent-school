
import { randomUUID } from "node:crypto";
import { copyFile, lstat, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { errno, withLock } from "../../publish/loader/scripts/runtime.mts";

export type Client = "codex" | "claude";
export function skillPath(client: Client, project: boolean, cwd = process.cwd()) {
  return join(project ? cwd : homedir(), client === "codex" ? ".agents" : ".claude", "skills", "c2ai-agent-school");
}

async function lookup(path: string) {
  return lstat(path).catch((error: unknown) => {
    if (!errno(error, "ENOENT")) throw error;
    return null;
  });
}

export async function installed(path: string): Promise<boolean> {
  const folder = await lookup(path);
  if (!folder) return false;
  const skill = await lookup(join(path, "SKILL.md"));
  if (!folder.isDirectory() || !skill?.isFile() || !/^name:\s*c2ai-agent-school\s*$/m.test(await readFile(join(path, "SKILL.md"), "utf8"))) {
    throw new Error("Path contains an unrelated installation: " + path);
  }
  return true;
}

export async function installedVersion(path: string) {
  if (!await installed(path)) return null;
  const runtime = await readFile(join(path, "scripts/runtime.mjs"), "utf8").catch((error: unknown) => {
    if (!errno(error, "ENOENT")) throw error;
    return "";
  });
  return /\bconst loaderVersion = "([^"]+)"/.exec(runtime)?.[1] ?? "unknown";
}

async function moveAside(path: string) {
  const directory = join(dirname(dirname(path)), "c2ai-school-backups");
  await mkdir(directory, { recursive: true });
  const backup = join(directory, "skill-" + randomUUID());
  await rename(path, backup);
  return backup;
}

export async function writeSkill(path: string, client: Client, source: string, replace = false) {
  const parent = dirname(path);
  await mkdir(parent, { recursive: true });
  return withLock(path + ".lock", async () => {
    const exists = await installed(path);
    if (exists && !replace) throw new Error("Skill folder already exists: " + path);
    const stage = await mkdtemp(join(parent, ".c2ai-stage-"));
    let backup: string | undefined;
    try {
      await mkdir(join(stage, "scripts"));
      await copyFile(join(source, "SKILL.md"), join(stage, "SKILL.md"));
      for (const file of ["runtime.mjs", "state.mjs", "plan.mjs", "school.mjs"]) {
        await copyFile(join(source, "scripts", file), join(stage, "scripts", file));
      }
      if (client === "codex") {
        await mkdir(join(stage, "agents"));
        await copyFile(join(source, "agents/openai.yaml"), join(stage, "agents/openai.yaml"));
      }
      if (exists) backup = await moveAside(path);
      try {
        await rename(stage, path);
      } catch (error) {
        if (backup) await rename(backup, path);
        throw error;
      }
      return backup;
    } finally {
      await rm(stage, { recursive: true, force: true });
    }
  });
}

export async function uninstall(path: string) {
  if (!await installed(path)) return null;
  return withLock(path + ".lock", async () => await installed(path) ? moveAside(path) : null);
}
