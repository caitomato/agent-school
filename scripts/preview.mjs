
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const local = process.argv.includes("--local");
const port = Number(process.env.C2AI_PREVIEW_PORT || 4173);
const folder = resolve(import.meta.dirname, "..", local ? "dist-local" : "dist");
const prefix = "/agent-school/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".txt": "text/plain" };
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/") {
      res.writeHead(302, { location: prefix }).end();
      return;
    }
    if (!url.pathname.startsWith(prefix)) throw new Error("Outside site");
    const path = resolve(folder, decodeURIComponent(url.pathname.slice(prefix.length) || "index.html"));
    if (!path.startsWith(folder + sep)) throw new Error("Outside site");
    const content = await readFile(path);
    const type = types[extname(path)] ?? "application/octet-stream";
    res.writeHead(200, { "content-type": type + (type.startsWith("text/") ? "; charset=utf-8" : ""), "x-content-type-options": "nosniff" }).end(content);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port + prefix));
