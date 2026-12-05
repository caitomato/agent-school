
import { copyFile, lstat, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const clients = ["codex", "claude"];
let client = process.env.CLAUDE_CODE_ENTRYPOINT ? "claude" : "codex";
let project = false;
let apply = false;
for (const arg of args) {
  if (clients.includes(arg)) client = arg;
  else if (arg === "--project") project = true;
  else if (arg === "--apply") apply = true;
  else throw new Error("Usage: node scripts/install.mjs [codex|claude] [--project] [--apply]");
}
const parent = join(project ? process.cwd() : homedir(), client === "codex" ? ".agents" : ".claude", "skills");
const destination = join(parent, "c2ai-agent-school");
console.log(destination);
if (apply) {
  const exists = await lstat(destination).then(() => true, (error) => {
    if (error.code !== "ENOENT") throw error;
    return false;
  });
  if (exists) throw new Error("Skill folder already exists");
  const from = resolve(import.meta.dirname, "..", "publish", "loader");
  await mkdir(parent, { recursive: true });
  const stage = await mkdtemp(join(parent, ".c2ai-stage-"));
  try {
    const files = ["SKILL.md", "scripts/runtime.mjs", "scripts/state.mjs", "scripts/plan.mjs", "scripts/school.mjs"];
    if (client === "codex") files.push("agents/openai.yaml");
    for (const file of files) {
      await mkdir(resolve(stage, file, ".."), { recursive: true });
      await copyFile(join(from, file), join(stage, file));
    }
    await rename(stage, destination);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
