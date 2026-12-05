import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("毕业项目 · Mini Coding Agent", async () => {
  const { mkdtemp, readFile, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const workspace = await mkdtemp(join(tmpdir(), "c2ai-capstone-"));
  try {
    const model = (filename) => async (history) => history.at(-1).role === "tool"
      ? { kind: "done", text: history.at(-1).error ?? "done" }
      : { kind: "tool", name: "write", filename, text: "hello" };
    assert.equal((await impl.codingAgent({ workspace, goal: "write", model: model("no.txt") })).text, "Denied");
    await assert.rejects(readFile(join(workspace, "no.txt")), { code: "ENOENT" });
    const approve = async () => true;
    assert.match((await impl.codingAgent({ workspace, goal: "write", model: model("../no.txt"), approve })).text, /Invalid filename/);
    assert.equal((await impl.codingAgent({ workspace, goal: "write", model: model("yes.txt"), approve })).text, "done");
    assert.equal(await readFile(join(workspace, "yes.txt"), "utf8"), "hello");
    assert.equal((await readFile(join(workspace, ".events.jsonl"), "utf8")).trim().split("\n").length, 3);
  } finally { await rm(workspace, { recursive: true, force: true }); }
});
