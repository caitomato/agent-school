
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { join, posix, resolve } from "node:path";
import MarkdownIt from "markdown-it";
import { makeManifest } from "./build-manifest.mjs";
import { catalog, list, root } from "./catalog.mjs";
import { identifier } from "../publish/loader/scripts/runtime.mjs";

export function splitFrontmatter(body) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(body);
  if (!match) return { fields: new Map(), markdown: body };
  const fields = new Map();
  for (const line of match[1].split(/\r?\n/)) {
    const field = /^([a-z][a-z0-9-]*):[ \t]+(.+)$/.exec(line);
    if (!field || fields.has(field[1])) throw new Error("Malformed frontmatter");
    fields.set(field[1], field[2]);
  }
  return { fields, markdown: body.slice(match[0].length) };
}
const md = new MarkdownIt();
export async function validate(directory = root) {
  const manifest = await makeManifest(directory, { check: true });
  const { courses, labs, routes } = await catalog(directory);
  const known = new Map();
  const labIds = new Set(labs.map(({ id }) => id));
  for (const record of [...courses.flatMap(({ lessons }) => lessons), ...labs]) {
    assert(identifier.test(record.id) && !known.has(record.id), "Duplicate or invalid node: " + record.id);
    assert(Array.isArray(record.prerequisites), "Missing prerequisites: " + record.id);
    known.set(record.id, record);
  }
  const complete = new Set();
  function visit(id, stack = []) {
    assert(known.has(id) && !stack.includes(id), "Invalid prerequisite chain: " + [...stack, id].join(" > "));
    if (complete.has(id)) return;
    for (const parent of known.get(id).prerequisites) visit(parent, [...stack, id]);
    complete.add(id);
  }
  for (const id of known.keys()) visit(id);
  const routeIds = new Set();
  for (const { id, sequence } of routes) {
    assert(identifier.test(id) && !routeIds.has(id) && Array.isArray(sequence) && sequence.length, "Invalid route " + id);
    routeIds.add(id);
    sequence.forEach((node) => assert(known.has(node), "Missing route node " + node));
  }
  for (const course of courses) {
    assert((await stat(join(directory, "courses", course.id, "index.md"))).isFile());
    for (const lesson of course.lessons) {
      const body = await readFile(join(directory, lesson.path), "utf8");
      const { fields } = splitFrontmatter(body);
      assert(fields.get("id") === lesson.id && fields.get("title") === lesson.title, "Lesson metadata mismatch: " + lesson.id);
      assert(!lesson.lab || labIds.has(lesson.lab), "Missing lab: " + lesson.id);
      if (lesson.illustrated) assert((await stat(join(directory, lesson.illustrated))).isFile());
    }
  }
  const docs = manifest.files.map(({ path }) => path).filter((path) => path.endsWith(".md"));
  docs.push("llms.txt", "AGENTS.md", "publish/loader/SKILL.md", ...(await list(directory, "reports")).filter((path) => path.endsWith(".md")));
  for (const path of docs) {
    const body = await readFile(join(directory, path), "utf8");
    assert(!/(?:gh[pousr]_[A-Za-z0-9]{25,}|sk-(?:proj-)?[A-Za-z0-9_-]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(body), "Possible committed credential: " + path);
    const { fields, markdown } = splitFrontmatter(body);
    if (path.endsWith("SKILL.md")) {
      assert.equal(fields.get("name"), "c2ai-agent-school");
      assert(fields.get("description")?.length > 30 && fields.get("description").length <= 1024);
    }
    for (const token of md.parse(markdown, {}).flatMap((token) => token.children ?? [])) {
      const href = token.type === "link_open" ? token.attrGet("href") : token.type === "image" ? token.attrGet("src") : "";
      if (!href || /^(?:[a-z][a-z0-9+.-]*:|#)/i.test(href)) continue;
      const name = posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(href.split(/[?#]/)[0])));
      assert(!name.startsWith("../") && !name.startsWith(".local/") && !name.includes("..\\") && (await stat(join(directory, name))).isFile(), "Broken link in " + path + ": " + href);
    }
  }
  return { courses: courses.length, labs: labs.length, lessons: known.size - labs.length };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) console.log(await validate());
