import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("管理与压缩上下文", async () => {
  const messages = [{ role: "system", content: "rules" }, { role: "user", content: "old old old" }, { role: "user", content: "new" }];
  assert.deepEqual(impl.compact(messages, 10, (old) => old[0].content.slice(0, 2)).map((x) => x.content), ["rules", "ol", "new"]);
  assert.throws(() => impl.compact(messages, 4, () => ""), /Cannot compact/);
});
