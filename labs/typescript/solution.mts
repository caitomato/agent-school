import { appendFile, mkdir, open, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

export interface Call { id: string; name: string; arguments: string }
export interface Tool { accepts(args: unknown): boolean; execute(args: unknown): unknown }
export type History = { role: "user"; content: string } | { role: "assistant"; call: Call } |
  { role: "tool"; result: unknown } | { role: "tool"; error: string };
export type Model = (history: readonly History[]) => Promise<{ kind: "done"; text: string } | { kind: "tool"; call: Call }>;
export interface Message { role: string; content: string }
export interface Skill { id: string; description: string; load(): string | Promise<string> }
export interface RequestMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: { name?: string; arguments?: { text?: unknown } };
}
interface Task { goal: string; excerpt: string }
type Worker = (task: Task) => Promise<{ summary: string; evidence: string[] }>;

export async function request(fetcher: typeof fetch, input: string, { endpoint = "https://api.openai.com/v1/responses", model = "gpt-4.1-mini", apiKey }: { endpoint?: string; model?: string; apiKey?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (apiKey) headers.authorization = "Bearer " + apiKey;
  const response = await fetcher(endpoint, { method: "POST", headers, body: JSON.stringify({ model, input }) });
  if (!response.ok) throw new Error("Model HTTP " + response.status);
  const data = await response.json() as { output?: { content?: { type: string; text: string }[] }[] };
  const text = (data.output ?? []).flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text").map((part) => part.text).join("");
  if (!text) throw new Error("No text output");
  return text;
}

export async function dispatch(registry: ReadonlyMap<string, Tool>, call: Call) {
  const tool = registry.get(call.name);
  if (!tool) throw new Error("Unknown tool");
  const args: unknown = JSON.parse(call.arguments);
  if (!tool.accepts(args)) throw new Error("Invalid arguments");
  return { id: call.id, result: await tool.execute(args) };
}

export async function run(model: Model, dispatch: (call: Call) => Promise<unknown>, input: string, maxTurns = 4) {
  const history: History[] = [{ role: "user", content: input }];
  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await model(history.slice());
    if (response.kind === "done") return { text: response.text, history };
    if (response.kind !== "tool") throw new Error("Invalid model response");
    history.push({ role: "assistant", call: response.call });
    try {
      history.push({ role: "tool", result: await dispatch(response.call) });
    } catch (error) {
      history.push({ role: "tool", error: error instanceof Error ? error.message : String(error) });
    }
  }
  throw new Error("Turn limit reached");
}

export function compact(messages: Message[], limit: number, summarize: (messages: Message[]) => string) {
  const size = (rows: Message[]) => rows.reduce((total, row) => total + row.content.length, 0);
  if (size(messages) <= limit) return messages.slice();
  if (messages.length < 3 || messages[0].role !== "system") throw new Error("Cannot compact");
  const result: Message[] = [messages[0], { role: "assistant", content: summarize(messages.slice(1, -1)) }, messages[messages.length - 1]];
  if (size(result) > limit) throw new Error("Cannot compact");
  return result;
}

export async function append(path: string, event: unknown) {
  await appendFile(path, JSON.stringify(event) + "\n", "utf8");
}
export async function load(path: string): Promise<unknown[]> {
  let text;
  try { text = await readFile(path, "utf8"); }
  catch (error) { if (error instanceof Error && "code" in error && error.code === "ENOENT") return []; throw error; }
  const lines = text.split("\n");
  lines.pop();
  return lines.map((line) => JSON.parse(line));
}

export function createSkills(entries: readonly Skill[]) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  if (byId.size !== entries.length) throw new Error("Duplicate skill");
  return {
    discover: () => entries.map(({ id, description }) => ({ id, description })),
    async open(id: string) {
      const entry = byId.get(id);
      if (!entry) throw new Error("Unknown skill");
      return entry.load();
    },
  };
}

export function respond({ jsonrpc, id, method, params }: RequestMessage) {
  if (id === undefined) return;
  const envelope = { jsonrpc: "2.0", id };
  if (jsonrpc !== "2.0") return { ...envelope, error: { code: -32600, message: "Invalid request" } };
  if (method === "initialize") return { ...envelope, result: {
    protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "c2ai-echo", version: "1.0.0" },
  } };
  if (method === "ping") return { ...envelope, result: {} };
  if (method === "tools/list") return { ...envelope, result: { tools: [{
    name: "echo", description: "Return supplied text", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
  }] } };
  if (method === "tools/call") {
    const text = params?.arguments?.text;
    if (params?.name !== "echo" || typeof text !== "string") return { ...envelope, error: { code: -32602, message: "Invalid arguments" } };
    return { ...envelope, result: { content: [{ type: "text", text }] } };
  }
  return { ...envelope, error: { code: -32601, message: "Unknown method" } };
}

export async function delegate(workers: ReadonlyMap<string, Worker>, task: Task & { role: string }) {
  const worker = workers.get(task.role);
  if (!worker) throw new Error("Unknown role");
  const result = await worker({ goal: task.goal, excerpt: task.excerpt });
  if (typeof result?.summary !== "string" || !Array.isArray(result.evidence)) throw new Error("Invalid report");
  return { role: task.role, summary: result.summary, evidence: result.evidence };
}

export async function evaluate(cases: { id: string; input: string; expected: string }[], mock: (input: string) => Promise<string>) {
  const results = [];
  for (const entry of cases) {
    try {
      const actual = await mock(entry.input);
      results.push({ id: entry.id, passed: actual === entry.expected });
    } catch (error) {
      results.push({ id: entry.id, passed: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { results, passed: results.filter((row) => row.passed).length, total: results.length };
}

export async function codingAgent(workspace: string, model: Model, goal: string, approve: (proposal: { filename: string; text: string }) => Promise<boolean> = async () => false) {
  await mkdir(workspace, { recursive: true });
  const root = await realpath(workspace);
  return run(model, async (call) => {
    const args = JSON.parse(call.arguments) as { filename?: unknown; text?: unknown };
    if (typeof args?.filename !== "string" || !/^[a-z0-9][a-z0-9_-]{0,45}\.(txt|ts)$/.test(args.filename) ||
        /^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./.test(args.filename)) throw new Error("Invalid filename");
    const path = join(root, args.filename);
    if (call.name === "read") {
      if (await realpath(path) !== path) throw new Error("Unsafe input file");
      const reader = await open(path, "r");
      try {
        if (!(await reader.stat()).isFile()) throw new Error("Expected a file");
        const buffer = Buffer.alloc(100_000);
        const { bytesRead } = await reader.read(buffer);
        return buffer.toString("utf8", 0, bytesRead);
      } finally { await reader.close(); }
    }
    if (call.name !== "write" || typeof args.text !== "string" || args.text.length > 100_000) throw new Error("Invalid write");
    if (await approve({ filename: args.filename, text: args.text }) !== true) throw new Error("Denied");
    const writer = await open(path, "wx");
    try { await writer.writeFile(args.text, "utf8"); } finally { await writer.close(); }
    return "saved";
  }, goal);
}
