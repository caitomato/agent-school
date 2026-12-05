import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("实现工具调用与注册表", async () => {
  const registry = new Map([["sum", { accepts: (a) => Number.isFinite(a?.x), execute: ({ x }) => x + 1 }]]);
  const call = { id: "a", name: "sum", arguments: '{"x":4}' };
  assert.deepEqual(await impl.dispatch(registry, call), { id: "a", result: 5 });
  await assert.rejects(impl.dispatch(registry, { ...call, name: "hidden" }), /Unknown/);
  await assert.rejects(impl.dispatch(registry, { ...call, arguments: "null" }), /Invalid/);
});
