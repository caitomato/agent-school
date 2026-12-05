
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { codingAgent } from "./solution.mjs";

const workspace = await mkdtemp(join(tmpdir(), "c2ai-coding-agent-"));
const model = async (history) => history.length === 1
  ? { kind: "tool", name: "write", filename: "demo.txt", text: "Hello from a Mock Model" }
  : { kind: "done", text: history.at(-1).result ?? history.at(-1).error };
const result = await codingAgent({ workspace, goal: "Create demo.txt", model,
  approve: async ({ filename }) => process.argv.includes("--approve-demo") && filename === "demo.txt",
});
console.log(JSON.stringify({ workspace, text: result.text }));
