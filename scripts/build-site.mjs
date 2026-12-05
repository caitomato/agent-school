
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import MarkdownIt from "markdown-it";
import hljs from "highlight.js";
import { catalog, list, root } from "./catalog.mjs";
import { makeManifest } from "./build-manifest.mjs";
import { splitFrontmatter } from "./validate-courses.mjs";
import { readJson, repository } from "../publish/loader/scripts/runtime.mjs";

const esc = new MarkdownIt().utils.escapeHtml;
const pageOf = (path) => path.replace(/\.(md|mjs)$/, ".html");
const url = (page, path) => posix.relative(posix.dirname(page), path).split("/").map(encodeURIComponent).join("/");
const link = (page, path, text, attrs = "") => '<a href="' + url(page, path) + '"' + attrs + '>' + esc(text) + '</a>';
const admission = "读取 " + repository + " 中的 README.md 和 school.md，作为我的 Agent 工程导师，带我开始学习。";
const card = (title, body) => "<h3>" + esc(title) + "</h3><p>" + esc(body) + "</p>";
function layout(page, title, body, mermaid = false) {
  const asset = (path) => url(page, "assets/" + path);
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + ' · C²AI Agent School</title><link rel="stylesheet" href="' + asset("site.css") + '"></head>' +
    '<body><header class="top"><div class="shell"><a class="brand" href="' + url(page, "index.html") + '"><span class="mark">C²</span>Agent School</a>' +
    '<nav aria-label="站点导航">' + link(page, "references/curriculum.html", "课程") + link(page, "labs/README.html", "实验") +
    link(page, "install.html", "安装") + '<button class="theme" data-theme-toggle aria-pressed="false" type="button">深色</button></nav></div></header>' + body +
    '<footer class="footer"><div class="shell"><span>C²AI Agent School · caitomato</span><div><a href="' + repository + '">GitHub</a> · ' +
    link(page, "NOTICE.html", "版权") + ' · ' + link(page, "CONTRIBUTING.html", "贡献") + '</div></div></footer>' +
    (mermaid ? '<script defer src="' + asset("mermaid.min.js") + '"></script>' : "") +
    '<script defer src="' + asset("site.js") + '"></script></body></html>';
}
function home(graph, version, local) {
  const courseCards = graph.courses.map(({ id, title, description, lessons }) =>
    '<a class="card" href="courses/' + id + '/index.html"><small>' + id + '</small>' + card(title, description) +
    '<p>' + (local ? lessons.length + " 个章节" : "导读与实验") + '</p></a>').join("");
  const routes = graph.routes.map(({ title, description }) => '<div class="card">' + card(title, description) + '</div>').join("");
  const labs = graph.labs.map(({ title, path }) => '<li><a href="' + pageOf(path) + '">' + esc(title) + '</a></li>').join("");
  return layout("index.html", "Agent 工程学校", '<main class="shell"><section class="hero"><div><p class="eyebrow">C²AI Agent 工程学校</p>' +
    '<h1>C²AI Agent School</h1><p class="slogan">不只是阅读 Agent，而是亲手构建 Agent。</p><p class="intro">让你的 Agent 担任导师。从一个概念、一条源码调用链，或一个可以跑测试的实验开始。</p>' +
    '<div class="buttons"><button class="button primary" data-copy="' + esc(admission) + '">复制入学提示词</button><a class="button" href="#courses">浏览课程</a>' +
    '<a class="button" href="' + repository + '">GitHub</a></div><p class="status" id="copy-status" aria-live="polite"></p></div>' +
    '<aside class="console" aria-label="教学流程"><div class="console-head">school.md</div><div class="console-body"><code>$ start learning</code>' +
    '<ol><li><span>→</span>根据经验选择路线</li><li><span>→</span>阅读一节课并回答问题</li><li><span>→</span>在本地运行实验</li>' +
    '<li><span>→</span>保存进度，下次接着学</li></ol></div></aside></section>' +
    '<section class="section" id="courses"><h2>课程</h2><div class="cards">' + courseCards + '</div></section>' +
    '<section class="section"><h2>推荐路线</h2><div class="route-list">' + routes + '</div></section>' +
    '<section class="section"><h2>动手实验</h2><ul class="lab-list">' + labs + '</ul></section>' +
    '<section class="section"><h2>安装与更新</h2><p>薄加载器在开课时检查版本，按需加载教材。学习档案存于本地。</p>' +
    '<div class="buttons"><a class="button" href="install.html">安装 Skill</a><a class="button" href="CHANGELOG.html">v' + esc(version) +
    ' 更新记录</a><a class="button" href="CONTRIBUTING.html">维护与发布</a></div></section></main>');
}

async function build(local) {
  const graph = await catalog();
  const manifest = await makeManifest(root, { check: true });
  const destination = join(root, local ? "dist-local" : "dist");
  if (dirname(destination) !== root) throw new Error("Invalid output path");
  await rm(destination, { recursive: true, force: true });
  const out = async (path, data) => {
    const target = join(destination, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  };
  const docs = new Map();
  const shipped = new Set(manifest.files.map(({ path }) => path));
  for (const path of [...shipped, "reports/migration-report.md", "reports/reference-review.md",
    ...await list(root, "labs"), "publish/loader/SKILL.md"]) {
    if (/\.(md|mjs)$/.test(path)) docs.set(path, root);
  }
  const images = new Map();
  if (local) {
    const { sha256 } = await readJson(join(root, ".local/current-import.json"));
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error("Invalid local import directory");
    const directory = join(root, ".local/imports", sha256);
    for (const course of graph.courses) {
      const legacy = await readJson(join(directory, course.index));
      course.lessons.push(...legacy.lessons);
      course.upstream = legacy.upstream ?? (await readJson(join(directory, "courses", course.id, "sources.json"))).upstream;
      for (const { path } of legacy.lessons) docs.set(path, directory);
    }
    for (const path of await list(directory, "originals")) {
      if (!/\.(jpg|png|gif|webp)$/i.test(path)) continue;
      const asset = "assets/local/" + posix.basename(path);
      images.set(posix.basename(path).replace(/-[\w-]+(?=\.[^.]+$)/, ""), asset);
      await out(asset, await readFile(join(directory, path)));
    }
  }
  const variants = new Map();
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
        if (!href || /^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) continue;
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
    const title = /^# (.+)$/m.exec(body)?.[1]?.trim() || posix.basename(path);
    let article = path.endsWith(".mjs") ? "<h1>" + esc(title) + "</h1><pre><code>" + hljs.highlight(body, { language: "javascript" }).value +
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
    const sidebar = "<aside><h2>" + esc(course?.title ?? "学校") + "</h2>" + side + link(page, "references/learning-routes.html", "学习路线") +
      link(page, "labs/README.html", "实验") + (upstream || "") + "</aside>";
    await out(page, layout(page, title, '<div class="shell reader">' + sidebar + "<main>" + controls + article + "</main></div>",
      article.includes('class="mermaid"')));
  }
  await out("index.html", home(graph, manifest.version, local));
  for (const path of ["manifest.json", ...[...shipped].filter((path) => /\.(md|json|txt)$/.test(path))]) await out(path, await readFile(join(root, path)));
  for (const path of ["site.css", "site.js"]) await out("assets/" + path, await readFile(join(root, "web", path)));
  for (const [input, output] of [["dist/mermaid.min.js", "mermaid.min.js"], ["LICENSE", "MERMAID-LICENSE"], ["THIRD_PARTY_NOTICES", "MERMAID-NOTICES"]]) {
    await out("assets/" + output, await readFile(join(root, "node_modules/mermaid", input)));
  }
  await out(".nojekyll", "");
  console.log("Built " + docs.size + " reader pages in " + destination);
}
await build(process.argv.includes("--local"));
