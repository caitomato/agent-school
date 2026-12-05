
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { load } from "cheerio";
import { root, list } from "./catalog.mjs";
import { readJson, sha256, validateManifest } from "../publish/loader/scripts/runtime.mjs";

const manifest = validateManifest(await readJson(join(root, "manifest.json")));
if (process.argv.includes("--tag")) {
  const readTag = (path) => execFileSync("git", ["show", "refs/tags/" + manifest.revision + ":" + path], { cwd: root, maxBuffer: 5_000_000 });
  assert.deepEqual(readTag("manifest.json"), await readFile(join(root, "manifest.json")));
  for (const row of manifest.files) {
    const content = readTag(row.path);
    assert.equal(content.length, row.size, row.path);
    assert.equal(sha256(content), row.sha256, row.path);
  }
}
const dist = join(root, "dist");
const files = new Set(await list(dist));
assert(files.has(".nojekyll") && files.has("index.html"));
const staged = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0");
for (const path of [...files, ...staged]) {
  assert(!/(^|\/)(\.local|dist-local|students|backups|node_modules|\.env[^/]*)(\/|$)|\.(zip|7z|pem|key|pfx)$/i.test(path), "Private file: " + path);
}
const base = "https://caitomato.github.io/agent-school/";
for (const path of files) {
  if (!path.endsWith(".html")) continue;
  const $ = load(await readFile(join(dist, path), "utf8"));
  for (const node of $("[href], [src]")) {
    const href = $(node).attr("href") ?? $(node).attr("src");
    if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) continue;
    const url = new URL(href, new URL(path, base));
    assert(url.href.startsWith(base), "Outside Pages prefix: " + path + " " + href);
    const target = decodeURIComponent(url.pathname.slice("/agent-school/".length));
    assert(files.has(target), "Missing site link: " + path + " → " + href);
  }
}
console.log("Public site, valid paths and Pages subpath verified");
