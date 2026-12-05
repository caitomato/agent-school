
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, posix, resolve } from "node:path";
import { parse } from "acorn";
import { unzipSync } from "fflate";
import { htmlToNotes } from "./html-to-notes.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const decode = (value) => new TextDecoder("utf-8", { fatal: true }).decode(value);
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const allowed = /^(ai-app-dev|pi-agent|tinycode|miniclaw|happyclaw|craft-agents)$/;
const upstreams = {
  "pi-agent": "https://github.com/earendil-works/pi",
  miniclaw: "https://github.com/helsome/miniclaw",
  tinycode: "https://github.com/helsome/tinycode",
};
// Explicit editorial cross-references for illustrated chapters that combine topics.
const foundationPairs = [["w0-c01"], ["w0-c04", "w0-c03"], ["w0-c06"], ["w0-c10"],
  ["w0-c02"], ["w0-c09"], ["w0-c11"], ["w0-c05"], ["w0-c07"], ["w0-c08"], ["w0-c03"]];
const miniclawPairs = [[1, 2, 3], [4, 5, 6, 11], [7, 8, 9, 12], [10, 13, 14],
  [15, 16, 17, 18], [19, 20], [21, 22], [24, 25, 26], [23, 27, 28, 29]];
const keyOf = (node) => node.type === "Identifier" ? node.name : node.value;
const props = (node) => new Map(node?.properties?.filter((p) => p.type === "Property").map((p) => [keyOf(p.key), p.value]));
const strings = (node) => {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0].value.cooked;
  throw new Error("Expected a static JavaScript string");
};

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (!node.type) return;
  visit(node);
  for (const value of Object.values(node)) walk(value, visit);
}

export function openArchive(buffer) {
  if (buffer.length > 64 * 1024 * 1024) throw new Error("ZIP exceeds size limit");
  let bytes = 0;
  const entries = new Set();
  const files = unzipSync(buffer, { filter({ name, originalSize }) {
    if (name.length > 512 || /[\\:\x00-\x1f\x7f]/.test(name)
        || name.replace(/\/$/, "").split("/").some((part) => !part || part === "." || part === "..")
        || entries.has(name.toLowerCase())) throw new Error("Unsafe or duplicate ZIP member: " + name);
    entries.add(name.toLowerCase());
    bytes += originalSize;
    if (bytes > 96 * 1024 * 1024 || entries.size > 3000) throw new Error("ZIP exceeds expansion limit");
    return !name.endsWith("/");
  }});
  return new Map(Object.entries(files));
}

function readModule(code) {
  const ast = parse(code, { ecmaVersion: "latest", sourceType: "module" });
  const values = new Map();
  let exported;
  for (const node of ast.body) {
    if (node.type === "VariableDeclaration" && node.kind === "const") {
      for (const declaration of node.declarations) {
        if (declaration.id.type !== "Identifier") throw new Error("Unexpected destructuring");
        values.set(declaration.id.name, strings(declaration.init));
      }
    } else if (node.type === "ExportNamedDeclaration" && !node.source && !node.declaration) {
      for (const item of node.specifiers) if (keyOf(item.exported) === "default") exported = values.get(item.local.name);
    } else if (node.type === "ExportDefaultDeclaration") {
      exported = strings(node.declaration);
    } else {
      throw new Error("Unexpected statement in content module");
    }
  }
  if (!exported?.trim()) throw new Error("Empty or missing static default export");
  return exported;
}

function parseRegistry(files, entry) {
  const source = decode(files.get(entry));
  const ast = parse(source, { ecmaVersion: "latest", sourceType: "module" });
  const declarations = new Map();
  const importMaps = [];
  const usedImports = new Set();
  let registry;

  for (const statement of ast.body) {
    if (statement.type !== "VariableDeclaration") continue;
    for (const { id, init } of statement.declarations) {
      if (id.type !== "Identifier" || !init) continue;
      declarations.set(id.name, init);
      const candidates = props(init);
      if ([...candidates.values()].filter((node) => props(node).has("chapters")).length >= 6) registry = candidates;
      const mapping = new Map();
      for (const object of init.arguments ?? []) {
        for (const [key, value] of props(object)) {
          if (!key.startsWith("../") || !/\.(html|md)$/.test(key)) continue;
          const modulePaths = [];
          walk(value, (node) => {
            if (node.type === "ImportExpression") modulePaths.push(strings(node.source));
          });
          if (modulePaths.length === 1) mapping.set(key, modulePaths[0]);
        }
      }
      if (mapping.size) importMaps.push({ binding: id.name, mapping });
    }
  }
  if (!registry || registry.size !== 6 || [...registry.keys()].some((key) => !allowed.test(key))) {
    throw new Error("Unexpected book registry layout");
  }

  function deref(node) {
    const found = node?.type === "Identifier" ? declarations.get(node.name) : node;
    if (!found) throw new Error("Unresolved bundle binding: " + node?.name);
    return found;
  }

  function moduleSource(mapping, logical) {
    const target = mapping.get(logical);
    if (!target || !/^\.\/[^/\\:]+\.js$/.test(target)) throw new Error("Missing or unsafe static import: " + logical);
    const sourceFile = posix.join(posix.dirname(entry), target);
    usedImports.add(logical);
    if (!files.has(sourceFile)) throw new Error("Missing content module: " + sourceFile);
    return { logical, sourceFile, content: readModule(decode(files.get(sourceFile))) };
  }

  function mapForLookup(call, suffix) {
    const lookup = ast.body.find((node) => node.type === "FunctionDeclaration" && node.id?.name === call?.callee?.name);
    const bindings = new Set();
    walk(lookup, (node) => {
      if (node.type === "Identifier") bindings.add(node.name);
    });
    const maps = importMaps.filter(({ binding }) => bindings.has(binding));
    const matches = maps.flatMap(({ mapping }) => [...mapping.keys()].filter((key) => key.endsWith(suffix)).map((key) => [mapping, key]));
    if (matches.length !== 1) throw new Error("Expected one import for " + suffix);
    return moduleSource(...matches[0]);
  }

  function chapters(node, illustrated) {
    const resolved = deref(node);
    if (resolved.type === "ArrayExpression") {
      return resolved.elements.map((item) => {
        const fields = props(item);
        const body = deref(fields.get("md"));
        const originalId = strings(fields.get("id"));
        return {
          originalId, title: strings(fields.get("title")), subtitle: strings(fields.get("subtitle")),
          load: () => ({ logical: "inline:" + originalId, sourceFile: entry, offset: body.start, content: strings(body) }),
        };
      });
    }
    if (resolved.type !== "CallExpression") throw new Error("Unrecognized chapter mapping");
    if (resolved.callee.type === "Identifier" && !illustrated) {
      const mapping = importMaps.find(({ binding }) => binding === resolved.arguments[0]?.name)?.mapping;
      const pages = deref(props(deref(resolved.arguments[1])).get("pages")).elements;
      if (!mapping || pages?.length !== mapping.size) throw new Error("Chapter catalog does not match import count: " + JSON.stringify([resolved.arguments[0]?.name, resolved.arguments[1]?.name, mapping?.size, pages?.length, importMaps.map((row) => row.binding)]));
      return [...mapping.keys()].sort().map((logical, index) => {
        if (Number(posix.basename(logical).split("-")[0]) !== index + 1 || Number(strings(props(pages[index]).get("file")).split("-")[0]) !== index + 1) throw new Error("Reader order differs: " + logical);
        const fields = props(pages[index]);
        return {
          originalId: "p" + String(index + 1).padStart(2, "0"),
          stableKey: strings(fields.get("slug")), title: strings(fields.get("title")),
          subtitle: fields.has("group") ? strings(fields.get("group")) : "", load: () => moduleSource(mapping, logical),
        };
      });
    }
    const list = deref(resolved.callee.object).elements;
    const callback = resolved.arguments[0];
    const lookup = props(callback.body).get(illustrated ? "html" : "md");
    if (!list || lookup?.type !== "CallExpression") throw new Error("Unrecognized static lookup");
    return list.map((item, index) => {
      const fields = props(item);
      const file = strings(fields.get(illustrated ? "file" : "dir"));
      const originalId = illustrated ? strings(fields.get("id")) : "c" + String(index + 1).padStart(2, "0");
      return {
        originalId, stableKey: file, title: strings(fields.get("title")),
        subtitle: strings(fields.get(illustrated ? "desc" : "group")),
        load: () => mapForLookup(lookup, illustrated ? "/eli5/" + file : "/" + file + "/" + file + ".md"),
      };
    });
  }

  return {
    courses: [...registry].map(([id, book]) => {
      const fields = props(book);
      return {
        id, title: strings(fields.get("title")), description: strings(fields.get("description")),
        upstream: fields.has("repo") ? "https://github.com/" + strings(fields.get("repo")) : upstreams[id],
        text: chapters(fields.get("chapters"), false),
        illustrated: fields.has("eli5") ? chapters(fields.get("eli5"), true) : [],
      };
    }),
    unusedImports: () => importMaps.flatMap(({ mapping }) => [...mapping.keys()]).filter((key) => !usedImports.has(key)),
  };
}

const root = resolve(import.meta.dirname, "..");

function stableId(course, variant, chapter) {
  const key = chapter.stableKey ?? chapter.originalId;
  const slug = /^[a-z0-9][a-z0-9-]{0,95}$/.test(key) ? key : digest(key).slice(0, 16);
  return course + "--" + variant + "--" + slug;
}

function relatedChapters(course, chapter) {
  const number = Number(chapter.originalId.slice(1));
  if (course.id === "ai-app-dev") {
    const day = chapter.stableKey?.match(/-day(\d+)-/)?.[1];
    const originalIds = day
      ? course.text.filter(({ originalId }) => originalId.endsWith("-d" + day.padStart(2, "0"))).map(({ originalId }) => originalId)
      : foundationPairs[number - 1] ?? [];
    return originalIds.map((id) => course.text.find(({ originalId }) => originalId === id)).filter(Boolean);
  }
  if (course.id === "miniclaw") return (miniclawPairs[number - 1] ?? []).map((index) => course.text[index - 1]).filter(Boolean);
  return course.text[number - 1] ? [course.text[number - 1]] : [];
}

export async function extract(archive) {
  const buffer = await readFile(archive);
  const files = openArchive(buffer);
  const indexes = [...files.keys()].filter((path) => path.endsWith("/web/dist/index.html"));
  if (indexes.length !== 1) throw new Error("Expected one built reader entry");
  const index = indexes[0];
  const script = decode(files.get(index)).match(/<script[^>]*\btype=["']module["'][^>]*\bsrc=["'](\.\/assets\/index-[a-zA-Z0-9_-]+\.js)["']/);
  if (!script) throw new Error("Reader entry has no expected module");
  const entry = posix.join(posix.dirname(index), script[1]);
  const registry = parseRegistry(files, entry);
  const archiveHash = digest(buffer);
  const privateDir = join(root, ".local", "imports", archiveHash);
  const out = async (name, data) => {
    const destination = join(privateDir, name);
    await mkdir(resolve(destination, ".."), { recursive: true });
    await writeFile(destination, data);
  };

  const fail = [];
  const sourceMap = [];
  const byHash = new Map();
  const stats = [];
  for (const course of registry.courses) {
    const lessons = [];
    const courseDir = "courses/" + course.id;
    const groups = { text: { listed: course.text.length, recovered: 0 }, illustrated: { listed: course.illustrated.length, recovered: 0 } };
    for (const variant of ["text", "illustrated"]) {
      for (const chapter of course[variant]) {
        const id = stableId(course.id, variant, chapter);
        const { title, subtitle, originalId } = chapter;
        const directory = variant === "text" ? "lessons" : "eli5";
        const path = courseDir + "/" + directory + "/" + id + ".md";
        try {
          const { content, ...source } = chapter.load();
          const hash = digest(content);
          const duplicateIds = byHash.get(hash) ?? [];
          duplicateIds.push(id);
          byHash.set(hash, duplicateIds);
          const htmlPath = variant === "illustrated" ? path.replace(/\.md$/, ".html") : null;
          await out(path, htmlPath ? htmlToNotes(content) : content);
          if (htmlPath) await out(htmlPath, content);
          const related = htmlPath ? relatedChapters(course, chapter) : [];
          const relatedText = related.map((item) => stableId(course.id, "text", item));
          const weekOrigin = related[0]?.originalId ?? originalId;
          const week = course.id === "ai-app-dev" ? weekOrigin.match(/^w\d(?=-)/)?.[0] ?? null : null;
          lessons.push({
            id, originalId, title, subtitle, path, variant, week,
            kind: /-test$/.test(originalId) ? "assessment" : /-r\d+$|^guide$/.test(originalId) ? "guide" : "lesson",
            ...(htmlPath && { originalHtml: htmlPath }),
            ...(relatedText.length && { relatedText: relatedText[0], relatedLessons: relatedText }),
          });
          sourceMap.push({ id, originalId, course: course.id, variant, path, htmlPath, ...source, sha256: hash });
          groups[variant].recovered++;
        } catch (error) {
          fail.push({ id, message: error.message });
        }
      }
    }
    await out(courseDir + "/course.json", json({ id: course.id, title: course.title, description: course.description, access: "local-only", lessons }));
    const evidence = sourceMap.filter((item) => item.course === course.id);
    await out(courseDir + "/sources.json", json({ licenseStatus: "pending", publish: false, ...(course.upstream && { upstream: course.upstream }), evidence }));
    await out(courseDir + "/index.md", "# " + course.title + "\n\n" + lessons.map(({ path, title }) => "- [" + title + "](" + path.slice(courseDir.length + 1) + ")").join("\n"));
    stats.push({ id: course.id, ...groups });
  }
  for (const name of files.keys()) {
    if (name === index.replace(/web\/dist\/index\.html$/, "README.md") || /\.(jpg|png|webp|gif)$/i.test(name) || name.endsWith("-单文件版.html")) {
      await out("originals/" + posix.basename(name), files.get(name));
    }
  }
  const duplicates = [...byHash].filter(([, ids]) => ids.length > 1).map(([sha256, ids]) => ({ sha256, ids }));
  const unreferenced = registry.unusedImports();
  const missingAssets = [];
  const resolvedAssets = [];
  const assets = [...files.keys()].filter((path) => /\.(jpg|png|gif|webp)$/i.test(path));
  for (const { path } of sourceMap) {
    const body = await readFile(join(privateDir, path), "utf8");
    for (const match of body.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|data:|#)/i.test(match[1])) continue;
      const asset = assets.find((candidate) => {
        const name = posix.basename(candidate);
        return name === posix.basename(match[1]) || name.replace(/-[\w-]+(?=\.[^.]+$)/, "") === posix.basename(match[1]);
      });
      if (asset) resolvedAssets.push({ path, original: match[1], asset, savedAs: "originals/" + posix.basename(asset) });
      else missingAssets.push({ path, asset: match[1] });
    }
  }
  const report = {
    archive: { sha256: archiveHash, fileCount: files.size, readerEntry: entry },
    authorization: { status: "pending", archiveLicenseFile: [...files.keys()].some((name) => /(?:^|\/)(license|licence|copying)(?:[./]|$)/i.test(name)), publicMaterial: false },
    courses: stats, duplicates, failed: fail, unreferenced, missingAssets, resolvedAssets,
  };
  await out("source-map.json", json(sourceMap));
  await out("extraction-report.json", json(report));
  await out("migration-report.md", "# 教材迁移报告\n\n" + stats.map(({ id, text, illustrated }) => "- " + id + "：正文 " + text.recovered + "/" + text.listed + "，图解 " + illustrated.recovered + "/" + illustrated.listed).join("\n")
    + "\n\n授权待审核。失败项、重复项、未引用模块与图片引用见 extraction-report.json。精确映射见 source-map.json。");
  await mkdir(join(root, ".local"), { recursive: true });
  await writeFile(join(root, ".local", "current-import.json"), json({ sha256: archiveHash }));
  console.log(json({ privateDir, courses: stats, duplicates: duplicates.length, failed: fail, unreferenced, missingAssets: missingAssets.length }));
  if (fail.length) process.exitCode = 1;
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const [, , archive] = process.argv;
  if (!archive) throw new Error("Usage: npm run extract -- <resource.zip>");
  await extract(archive);
}
