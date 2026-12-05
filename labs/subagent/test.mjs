import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("实现受限任务委派", async () => {
  const workers = new Map([["review", async (input) => {
    assert.deepEqual(Object.keys(input), ["goal", "excerpt"]);
    return { summary: input.goal, evidence: [input.excerpt] };
  }]]);
  assert.equal((await impl.delegate(workers, { role: "review", goal: "map", excerpt: "A", secret: "B" })).summary, "map");
  await assert.rejects(impl.delegate(workers, { role: "unknown" }), /Unknown/);
});
