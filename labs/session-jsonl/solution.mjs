
import { appendFile, readFile } from "node:fs/promises";
export async function append(path, event) {
  await appendFile(path, JSON.stringify(event) + "\n", "utf8");
}
export async function load(path) {
  let text;
  try { text = await readFile(path, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const lines = text.split("\n");
  lines.pop();
  return lines.map((line) => JSON.parse(line));
}
