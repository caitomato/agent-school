
export function respond({ jsonrpc, id, method, params }) {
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
