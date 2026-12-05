
import { appendFile, lstat, open, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

export async function codingAgent({ workspace, goal, model, approve = async () => false, maxTurns = 5 }) {
  const root = await realpath(workspace);
  const history = [{ role: "user", content: goal }];
  const log = join(root, ".events.jsonl");
  const existing = await lstat(log).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (existing && !existing.isFile()) throw new Error("Unsafe event log");
  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await model(structuredClone(history));
    if (response.kind === "done") return { text: response.text, history };
    if (response.kind !== "tool") throw new Error("Invalid model response");
    const { name, filename, text } = response;
    let entry;
    try {
      if (!/^[a-z0-9][a-z0-9_-]{0,50}\.(txt|js)$/i.test(filename) ||
          /^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(filename)) throw new Error("Invalid filename");
      const path = join(root, filename);
      if (name === "read") {
        const stats = await lstat(path);
        if (!stats.isFile() || stats.size > 100_000 || await realpath(path) !== path) throw new Error("Unsafe input file");
        entry = { role: "tool", filename, result: await readFile(path, "utf8") };
      } else if (name === "write") {
        if (typeof text !== "string" || text.length > 100_000) throw new Error("Invalid content");
        if (await approve({ name, filename, text }) !== true) throw new Error("Denied");
        const writer = await open(path, "wx");
        try { await writer.writeFile(text, "utf8"); } finally { await writer.close(); }
        entry = { role: "tool", filename, result: "saved" };
      } else throw new Error("Unknown tool");
    } catch (error) {
      entry = { role: "tool", filename, error: error.message };
    }
    history.push({ role: "assistant", name, filename }, entry);
    await appendFile(log, JSON.stringify(entry) + "\n", "utf8");
  }
  throw new Error("Turn limit reached");
}
