import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import MarkdownIt from "markdown-it";
import hljs from "highlight.js";
import { catalog, list, root } from "./catalog.mts";
import { makeManifest } from "./build-manifest.mts";
import { splitFrontmatter } from "./frontmatter.mts";
import { readJson, repository } from "../publish/loader/scripts/runtime.mjs";

import { build as viteBuild } from "vite";
import type { Catalog, Course, Lesson } from "../packages/core/contracts.mts";

const esc = new MarkdownIt().utils.escapeHtml;
const pageOf = (path: string) => path.replace(/\.(md|mjs|mts|py|toml)$/, (suffix) => suffix === ".md" || suffix === ".mjs" ? ".html" : suffix + ".html");
const url = (page: string, path: string) => posix.relative(posix.dirname(page), path).split("/").map(encodeURIComponent).join("/");
const link = (page: string, path: string, title: string, attrs = "") => '<a href="' + url(page, path) + '"' + attrs + '>' + esc(title) + '</a>';
const admission = "读取 " + repository + " 中的 README.md 和 school.md，作为我的 Agent 工程导师，带我开始学习。";
const card = (title: string, body: string) => "<h3>" + esc(title) + "</h3><p>" + esc(body) + "</p>";
const [layoutTemplate, homeTemplate, readerTemplate] = await Promise.all(
  ["templates/layout.html", "index.html", "templates/reader.html"].map((path) => readFile(join(root, "web", path), "utf8")),
);
function render(template: string, values: Record<string, string>) {
  return template.replace(/{{([a-z]+)}}/g, (_token, key: string) => {
    if (!(key in values)) throw new Error("Missing template value: " + key);
    return values[key];
  });
}
function layout(page: string, title: string, body: string, mermaid = false) {
  const base = "../".repeat(page.split("/").length - 1);
  const assets = base + "assets/";
  return render(layoutTemplate, {
    title: esc(title), body, base, assets, repository,
    mermaid: mermaid ? '<script defer src="' + assets + 'mermaid.min.js"></script>' : "",
  });
}
function home(graph: Catalog, version: string, local: boolean) {
  const courses = graph.courses.map(({ id, title, description, lessons }) =>
    '<a class="card" href="courses/' + id + '/index.html">' + card(title, description) +
      (local ? "<p>" + lessons.length + " 个章节</p>" : "") + "</a>").join("");
  const routes = graph.routes.map(({ title, description }) => '<div class="card">' + card(title, description) + '</div>').join("");
  const labs = graph.labs.map(({ title, path }) => '<li>' + link("index.html", pageOf(path), title) + '</li>').join("");
  return layout("index.html", "Agent 工程学校", render(homeTemplate, { courses, routes, labs, version: esc(version), admission: esc(admission), repository }));
}

async function build(local: boolean) {
  const graph = await catalog();
  const manifest = await makeManifest(root, { check: true });
  const destination = join(root, local ? "dist-local" : "dist");
  if (dirname(destination) !== root) throw new Error("Invalid output path");
  await rm(destination, { recursive: true, force: true });
  const out = async (path: string, data: string | Uint8Array) => {
    const target = join(destination, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  };
  const docs = new Map<string, string>();
  const shipped = new Set(manifest.files.map(({ path }) => path));
  for (const path of [...shipped, "reports/migration-report.md", "reports/reference-review.md",
    ...await list(root, "labs"), "publish/loader/SKILL.md"]) {
    if (/\.(md|mjs|mts|py|toml)$/.test(path)) docs.set(path, root);
  }
  const images = new Map<string, string>();
  if (local) {
    const { sha256 } = await readJson<{ sha256: string }>(join(root, ".local/current-import.json"));
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error("Invalid local import directory");
    const directory = join(root, ".local/imports", sha256);
    for (const course of graph.courses) {
      const legacy = await readJson<{ lessons: Lesson[]; upstream?: string }>(join(directory, course.index));
      course.lessons.push(...legacy.lessons);
      course.upstream = legacy.upstream ?? (await readJson<Pick<Course, "upstream">>(join(directory, "courses", course.id, "sources.json"))).upstream;
      for (const { path } of legacy.lessons) docs.set(path, directory);
    }
    for (const path of await list(directory, "originals")) {
      if (!/\.(jpg|png|gif|webp)$/i.test(path)) continue;
      const asset = "assets/local/" + posix.basename(path);
      images.set(posix.basename(path).replace(/-[\w-]+(?=\.[^.]+$)/, ""), asset);
      await out(asset, await readFile(join(directory, path)));
    }
  }
  const variants = new Map<string, string[]>();
  for (const course of graph.courses) {
    const lessons = new Map(course.lessons.map((lesson) => [lesson.id, lesson]));
    for (const { path, illustrated, relatedText, relatedLessons = [] } of course.lessons) {
      const relativeLink = relatedText && lessons.get(relatedText)?.path;
      const pair = illustrated ? [path, illustrated] : relativeLink ? [relativeLink, path] : null;
      if (pair) for (const item of pair) variants.set(item, pair);
      for (const id of relatedLessons) {
        const textPath = lessons.get(id)?.path;
        if (textPath && !variants.has(textPath)) variants.set(textPath, [textPath, path]);
      }
    }
  }
  for (const [path, directory] of docs) {
    const page = pageOf(path);
    const course = graph.courses.find(({ id }) => path.startsWith("courses/" + id + "/"));
    const markdown = new MarkdownIt({ html: directory === root && ["README.md", "README.en.md"].includes(path), linkify: true, highlight(code, language) {
      if (language === "mermaid") return '<pre class="mermaid">' + esc(code) + '</pre>';
      return language && hljs.getLanguage(language) ? hljs.highlight(code, { language, ignoreIllegals: true }).value : "";
    } });
    markdown.core.ruler.push("site-links", (state) => {
      for (const token of state.tokens.flatMap((token) => token.children ?? [])) {
        const attr = token.type === "image" ? "src" : token.type === "link_open" ? "href" : null;
        const href = attr && token.attrGet(attr);
        if (typeof href !== "string" || !href || /^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) continue;
        const [target, fragment] = href.split("#", 2);
        const name = posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(target)));
        const image = images.get(posix.basename(target));
        const suffix = fragment ? "#" + fragment : "";
        if (image && attr === "src") token.attrSet(attr, url(page, image));
        else if (docs.has(name)) token.attrSet(attr, url(page, pageOf(name)) + suffix);
        else if (name === "manifest.json" || (shipped.has(name) && /\.json$/.test(name))) token.attrSet(attr, url(page, name) + suffix);
      }
    });
    const raw = await readFile(join(directory, path), "utf8");
    // Legacy Markdown may contain YAML, thematic breaks or delimiters from source snippets.
    const body = directory === root ? splitFrontmatter(raw).markdown : raw;
    const language = ({ ".mjs": "javascript", ".mts": "typescript", ".py": "python", ".toml": "ini" })[posix.extname(path)];
    const title = /^# (.+)$/m.exec(body)?.[1]?.trim() || posix.basename(path);
    let article = language ? "<h1>" + esc(title) + "</h1><pre><code>" + hljs.highlight(body, { language }).value +
      "</code></pre>" : markdown.render(body);
    if (local && course && path.endsWith("/index.md")) {
      article += "<h2>本地教材</h2><ol>" + course.lessons.filter(({ variant }) => variant).map(({ title, path, variant }) =>
        "<li>" + link(page, pageOf(path), title + (variant === "illustrated" ? " · 图解" : "")) + "</li>").join("") + "</ol>";
    }
    const format = variants.get(path)?.map((item, i) => link(page, pageOf(item), i === 0 ? "文字" : "图解",
      ' class="button"' + (item === path ? ' aria-current="page"' : "")));
    const controls = format ? '<div class="variants" aria-label="阅读版本">' + format.join("") + '</div>' : "";
    const side = course ? link(page, "courses/" + course.id + "/index.html", "返回课程索引") : link(page, "references/curriculum.html", "课程");
    const upstream = course?.upstream && '<a href="' + esc(course.upstream) + '">上游项目</a>';
    const base = "../".repeat(page.split("/").length - 1);
    if (language && /^labs\/(python|typescript)\//.test(path)) {
      article = '<a class="button" href="' + url(page, path) + '" download>下载源码</a>' + article;
    }
    const reader = render(readerTemplate, { section: esc(course?.title ?? "学校"), catalog: side,
      base, upstream: upstream || "", switcher: controls, article });
    await out(page, layout(page, title, reader, article.includes('class="mermaid"')));

  }
  await out("index.html", home(graph, manifest.version, local));
  for (const path of ["manifest.json", ...[...shipped].filter((path) => /\.(md|json|txt)$/.test(path))]) await out(path, await readFile(join(root, path)));
  const search = [
    ...graph.courses.flatMap(({ id, title, description, lessons }) => [
      { title, description, href: "courses/" + id + "/index.html" },
      ...lessons.map((lesson) => ({ title: lesson.title, description: title, href: pageOf(lesson.path) })),
    ]),
    { title: "Python Agent 实验", description: "Mock Model MCP Tool Calling", href: "labs/python/README.html" },
    { title: "TypeScript Agent 实验", description: "Mock Model MCP Tool Calling", href: "labs/typescript/README.html" },
    ...graph.labs.map(({ title, path }) => ({ title, description: "实验", href: pageOf(path) })),
  ];
  await out("search.json", JSON.stringify(search));
  // Keep the course manifest readable by existing loaders. Lab source downloads live alongside the readers.
  for (const path of docs.keys()) {
    if (/^labs\/(python|typescript)\/.*\.(py|mts|toml)$/.test(path)) {
      await out(path, await readFile(join(root, path)));
    }
  }
  await viteBuild({ configFile: join(root, "web/vite.config.mts"), build: { outDir: join(destination, "assets") } });
  for (const [input, output] of [["dist/mermaid.min.js", "mermaid.min.js"], ["LICENSE", "MERMAID-LICENSE"], ["THIRD_PARTY_NOTICES", "MERMAID-NOTICES"]]) {
    await out("assets/" + output, await readFile(join(root, "node_modules/mermaid", input)));
  }
  await out(".nojekyll", "");
  console.log("Built " + docs.size + " reader pages in " + destination);
}
await build(process.argv.includes("--local"));
