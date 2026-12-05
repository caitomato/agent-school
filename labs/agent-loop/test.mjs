import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("实现最小 Agent Loop", async () => {
  const call = { name: "clock" };
  const result = await impl.run(async (messages) => messages.at(-1).role === "tool"
    ? { kind: "done", text: String(messages.at(-1).result) } : { kind: "tool", call }, async () => 42, "time?");
  assert.equal(result.text, "42");
  await assert.rejects(impl.run(async () => ({ kind: "tool", call }), async () => 0, "loop", 2), /Turn limit/);
});
