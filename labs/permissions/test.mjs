import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("实现工具审批", async () => {
  let writes = 0;
  const tool = { name: "save", risk: "write", run: (args) => { writes++; return args; } };
  await assert.rejects(impl.authorize(tool, { path: "a" }, async () => false), /Denied/);
  assert.equal(writes, 0);
  assert.deepEqual(await impl.authorize(tool, { path: "a" }, async () => true), { path: "a" });
  await assert.rejects(impl.authorize(null, {}, async () => true), /Denied/);
});
