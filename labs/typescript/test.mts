import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import * as lab from "./solution.mts";

test("LLM API reads model output and propagates HTTP errors", async () => {
  const mock: typeof fetch = async (_url, options) => {
    assert.equal(JSON.parse(String(options?.body)).input, "hi");
    return Response.json({ output: [{ content: [{ type: "output_text", text: "hello" }] }] });
  };
  assert.equal(await lab.request(mock, "hi"), "hello");
  await assert.rejects(lab.request(async () => new Response("", { status: 429 }), "hi"), /429/);
});
test("tool registry validates model arguments", async () => {
  const tools = new Map<string, lab.Tool>([["double", {
    accepts: (value) => typeof value === "number",
    execute: (value) => Number(value) * 2,
  }]]);
  const call = { id: "1", name: "double", arguments: "4" };
  assert.deepEqual(await lab.dispatch(tools, call), { id: "1", result: 8 });
  await assert.rejects(lab.dispatch(tools, { ...call, arguments: "{}" }), /Invalid arguments/);
});
test("agent loop feeds tool results back and caps turns", async () => {
  const call = { id: "1", name: "echo", arguments: "{}" };
  const model: lab.Model = async (history) => {
    const event = history.at(-1);
    return event?.role === "tool" && "result" in event
      ? { kind: "done", text: String(event.result) } : { kind: "tool", call };
  };
  assert.equal((await lab.run(model, async () => "ok", "test")).text, "ok");
  await assert.rejects(lab.run(async () => ({ kind: "tool", call }), async () => "", "test", 1), /Turn limit/);
});
test("context keeps system and recent message", () => {
  const rows = [{ role: "system", content: "rule" }, { role: "user", content: "old message" }, { role: "user", content: "new" }];
  assert.deepEqual(lab.compact(rows, 10, () => "old").map(({ content }) => content), ["rule", "old", "new"]);
  assert.throws(() => lab.compact(rows, 1, () => ""), /Cannot compact/);
});
test("JSONL memory survives a fresh read", async () => {
  const dir = await mkdtemp(join(tmpdir(), "c2ai-ts-memory-"));
  try {
    const path = join(dir, "session.jsonl");
    assert.deepEqual(await lab.load(path), []);
    await lab.append(path, { text: "你好" });
    assert.deepEqual(await lab.load(path), [{ text: "你好" }]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test("skill metadata discovery loads no bodies", async () => {
  let reads = 0;
  const skills = lab.createSkills([{ id: "hi", description: "test", load: () => { reads++; return "body"; } }]);
  assert.equal(skills.discover().length, 1);
  assert.equal(reads, 0);
  assert.equal(await skills.open("hi"), "body");
  await assert.rejects(skills.open("missing"), /Unknown skill/);
});
test("MCP lists echo and returns content", () => {
  assert.equal(lab.respond({ jsonrpc: "2.0", method: "notifications/initialized" }), undefined);
  const answer = lab.respond({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "echo", arguments: { text: "hi" } } });
  assert(answer && "result" in answer);
  assert.deepEqual(answer.result, { content: [{ type: "text", text: "hi" }] });
});
test("delegation forwards a constrained task", async () => {
  const workers = new Map([["review", async ({ goal }: { goal: string }) => ({ summary: goal, evidence: ["seen"] })]]);
  assert.equal((await lab.delegate(workers, { role: "review", goal: "check", excerpt: "sample" })).summary, "check");
  await assert.rejects(lab.delegate(workers, { role: "other", goal: "check", excerpt: "" }), /Unknown role/);
});
test("evals retain individual failures", async () => {
  const report = await lab.evaluate([{ id: "a", input: "a", expected: "A" }, { id: "b", input: "b", expected: "-" }], async (s) => s.toUpperCase());
  assert.equal(report.passed, 1);
  assert.equal(report.results[1].passed, false);
});
test("coding agent denies by default, rejects traversal and accepts an approved write", async () => {
  const dir = await mkdtemp(join(tmpdir(), "c2ai-ts-agent-"));
  const model = (filename: string): lab.Model => async (history) => {
    const event = history.at(-1);
    if (event?.role === "tool") return { kind: "done", text: "result" in event ? String(event.result) : event.error };
    return { kind: "tool", call: { id: "1", name: "write", arguments: JSON.stringify({ filename, text: "hello" }) } };
  };
  try {
    assert.equal((await lab.codingAgent(dir, model("ok.txt"), "write")).text, "Denied");
    await assert.rejects(readFile(join(dir, "ok.txt")), { code: "ENOENT" });
    assert.equal((await lab.codingAgent(dir, model("../no.txt"), "write", async () => true)).text, "Invalid filename");
    assert.equal((await lab.codingAgent(dir, model("ok.txt"), "write", async () => true)).text, "saved");
    assert.equal(await readFile(join(dir, "ok.txt"), "utf8"), "hello");
  } finally { await rm(dir, { recursive: true, force: true }); }
});
