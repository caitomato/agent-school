import { execFileSync } from "node:child_process";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { root } from "./catalog.mts";

const dist = join(root, "cli", "dist");
await rm(dist, { recursive: true, force: true });
execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", "cli/tsconfig.json"], { cwd: root, stdio: "inherit" });
const output = join(root, "cli/dist/publish/loader");
await mkdir(join(output, "agents"), { recursive: true });
await copyFile(join(root, "LICENSE"), join(root, "cli/LICENSE"));
for (const path of ["SKILL.md", "agents/openai.yaml"]) {
  await copyFile(join(root, "publish/loader", path), join(output, path));
}
