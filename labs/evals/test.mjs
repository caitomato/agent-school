import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("用 Mock Model 评测", async () => {
  const cases = [{ id: "a", input: "a", expected: "A" }, { id: "b", input: "b", expected: "B" }];
  const report = await impl.evaluate(cases, async (input) => { if (input === "b") throw new Error("backend"); return "A"; });
  assert.equal(report.passed, 1);
  assert.equal(report.total, 2);
  assert.deepEqual(report.results[1], { id: "b", passed: false, error: "backend" });
});
