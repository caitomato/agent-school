
import { load } from "cheerio";

const escape = (text) => text.replace(/[\\|[\]]/g, "\\$&");
const clean = (text) => text.replace(/\s+/g, " ");
const fence = String.fromCharCode(96).repeat(3);

export function htmlToNotes(html) {
  const $ = load(html);
  $("script,style,template,noscript,svg,nav").remove();
  function render(node) {
    if (node.type === "text") return clean(node.data);
    if (node.type !== "tag") return "";
    const el = $(node);
    const children = () => node.children.map(render).join("");
    switch (node.name) {
      case "a": {
        const href = el.attr("href") || "";
        return /^(https?:\/\/|[.#/a-z0-9])/i.test(href) && !/^(javascript|data|file|vbscript):/i.test(href)
          ? "[" + children() + "](" + href.replace(/\s/g, "%20") + ")" : children();
      }
      case "img": {
        const source = el.attr("src") || "";
        return el.attr("alt") ? " ![" + escape(el.attr("alt")) + "](" + source + ") " : "";
      }
      case "b": case "strong": return "**" + children().trim() + "**";
      case "i": case "em": return "*" + children().trim() + "*";
      case "code": return String.fromCharCode(96) + el.text() + String.fromCharCode(96);
      case "pre": {
        const code = el.text().trimEnd();
        const length = Math.max(3, ...(code.match(/[\x60]+/g) ?? []).map((run) => run.length + 1));
        const delimiter = String.fromCharCode(96).repeat(length);
        const language = /language-([\w-]+)/.exec(el.find("code").attr("class") ?? "")?.[1] ?? "";
        return "\n\n" + delimiter + language + "\n" + code + "\n" + delimiter + "\n\n";
      }
      case "table": {
        const rows = el.find("tr").toArray().map((row) => $(row).children("td,th").toArray().map((cell) => escape(clean($(cell).text()).trim())));
        if (!rows.length) return "";
        const width = Math.max(...rows.map((row) => row.length));
        const line = (row) => "| " + Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ") + " |";
        return "\n\n" + [line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n") + "\n\n";
      }
      case "li": return "\n" + ($(node.parent).is("ol") ? "1. " : "- ") + children().trim();
      case "ol": case "ul": return "\n" + children() + "\n\n";
      case "br": return "  \n";
      case "hr": return "\n\n---\n\n";
      case "blockquote": return "\n\n" + children().trim().split("\n").map((line) => "> " + line).join("\n") + "\n\n";
      default:
        if (/^h[1-6]$/.test(node.name)) return "\n\n" + "#".repeat(Number(node.name[1])) + " " + children().trim() + "\n\n";
        if (el.hasClass("mermaid")) return "\n\n" + fence + "mermaid\n" + el.text().trim() + "\n" + fence + "\n\n";
        if (["p", "div", "header", "footer", "section", "article", "figure", "figcaption", "details", "summary"].includes(node.name)) {
          return "\n\n" + children().trim() + "\n\n";
        }
        return children();
    }
  }
  return $("body").contents().toArray().map(render).join("").trim() + "\n";
}
