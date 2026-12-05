import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("开发并接入 MCP Server", async () => {
  const base = { jsonrpc: "2.0", id: 1 };
  assert.ok(impl.respond({ ...base, method: "initialize" }).result.capabilities.tools);
  assert.equal(impl.respond({ ...base, method: "tools/list" }).result.tools[0].name, "echo");
  assert.equal(impl.respond({ ...base, method: "tools/call", params: { name: "echo", arguments: { text: "ok" } } }).result.content[0].text, "ok");
  assert.equal(impl.respond({ jsonrpc: "2.0", method: "notifications/initialized" }), undefined);
});
