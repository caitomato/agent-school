import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("实现 JSONL 会话", async () => {
  const { mkdtemp, appendFile, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "c2ai-lab-"));
  try {
    const path = join(dir, "events.jsonl");
    assert.deepEqual(await impl.load(path), []);
    await impl.append(path, { role: "user" });
    await appendFile(path, '{"role"');
    assert.deepEqual(await impl.load(path), [{ role: "user" }]);
    await appendFile(path, "\n");
    await assert.rejects(impl.load(path), SyntaxError);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
