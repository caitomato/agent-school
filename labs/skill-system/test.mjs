import assert from "node:assert/strict";
import test from "node:test";
const impl = await import(process.env.C2AI_LAB_IMPL === "starter" ? "./starter.mjs" : "./solution.mjs");
test("渐进加载 Skill", async () => {
  let reads = 0;
  const skills = impl.createSkills([{ id: "read", description: "open a note", load: () => { reads++; return "body"; } }]);
  assert.equal(skills.discover()[0].id, "read");
  assert.equal(reads, 0);
  assert.equal(await skills.open("read"), "body");
  assert.equal(reads, 1);
  await assert.rejects(skills.open("bad"), /Unknown/);
});
