
import { createInterface } from "node:readline";
import { respond } from "./solution.mjs";

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  try {
    const response = respond(JSON.parse(line));
    if (response) process.stdout.write(JSON.stringify(response) + "\n");
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON" } }) + "\n");
  }
}
