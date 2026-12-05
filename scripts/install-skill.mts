import { existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { root } from "./catalog.mts";
import { type Client, skillPath, installed, writeSkill } from "../cli/src/install.mts";

export async function installSkill(argv: string[]) {
  let client: Client = process.env.CLAUDE_CODE_ENTRYPOINT ? "claude" : "codex";
  for (const item of argv) {
    if (item === "codex" || item === "claude") client = item;
    else if (!["--project", "--apply"].includes(item)) throw new Error("Usage: node scripts/install.mjs [codex|claude] [--project] [--apply]");
  }
  const path = skillPath(client, argv.includes("--project"));
  console.log(path);
  if (!argv.includes("--apply")) return;
  if (await installed(path)) throw new Error("Skill folder already exists: " + path);
  const source = join(root, "cli/dist/publish/loader");
  if (!existsSync(join(source, "scripts/school.mjs"))) {
    execFileSync(process.execPath, [join(root, "scripts/build-cli.mts")], { cwd: root });
  }
  await writeSkill(path, client, source);
}
