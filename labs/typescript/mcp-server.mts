import { createInterface } from "node:readline";
import { respond, type RequestMessage } from "./solution.mts";

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  try {
    const reply = respond(JSON.parse(line) as RequestMessage);
    if (reply) console.log(JSON.stringify(reply));
  } catch {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
  }
}
