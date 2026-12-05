
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";

const server = spawn(process.execPath, [join(import.meta.dirname, "server.mjs")], { stdio: ["pipe", "pipe", "inherit"] });
const responses = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
const send = (message) => server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
async function request(id, method, params) {
  send({ id, method, params });
  const response = await responses.next();
  if (response.done) throw new Error("MCP server closed");
  const payload = JSON.parse(response.value);
  if (payload.id !== id || payload.error) throw new Error(JSON.stringify(payload));
  return payload.result;
}
try {
  await request(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "c2ai", version: "1.0.0" } });
  send({ method: "notifications/initialized" });
  const tools = await request(2, "tools/list", {});
  if (tools.tools[0]?.name !== "echo") throw new Error("Echo tool missing");
  console.log((await request(3, "tools/call", { name: "echo", arguments: { text: "MCP OK" } })).content[0].text);
} finally {
  server.stdin.end();
}
