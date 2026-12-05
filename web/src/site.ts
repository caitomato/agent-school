import "../styles/site.css";

const root = document.documentElement;
const preference = matchMedia("(prefers-color-scheme: dark)");
const themeButtons = document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]");
function storedTheme() {
  try { return localStorage.getItem("c2ai-theme"); } catch { return null; }
}
function theme(value: string) {
  root.dataset.theme = value;
  for (const button of themeButtons) button.setAttribute("aria-pressed", String(value === "dark"));
}
theme(storedTheme() || (preference.matches ? "dark" : "light"));
for (const button of themeButtons) button.addEventListener("click", () => {
  const value = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("c2ai-theme", value); } catch { /* private browsing */ }
  theme(value);
});
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
  button.addEventListener("click", async () => {
    const text = button.dataset.copy;
    const status = document.getElementById("copy-status");
    if (!text || !status) return;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "入学提示词已复制";
    } catch {
      status.textContent = text;
      status.style.height = "auto";
    }
  });
}

interface SearchEntry { title: string; description: string; href: string }
const search = document.querySelector<HTMLInputElement>("#course-search");
const results = document.getElementById("search-results");
const status = document.getElementById("search-status");
if (search && results && status && search.dataset.index) {
  let entries: Promise<SearchEntry[]> | undefined;
  const index = search.dataset.index;
  search.form?.addEventListener("submit", (event) => event.preventDefault());
  search.addEventListener("input", async () => {
    const query = search.value.trim().toLowerCase();
    results.replaceChildren();
    results.hidden = status.hidden = !query;
    if (!query) return;
    status.textContent = "正在搜索…";
    try {
      entries ??= fetch(index).then(async (response) => {
        if (!response.ok) throw new Error("Search index unavailable");
        return await response.json() as SearchEntry[];
      });
      const rows = await entries;
      if (search.value.trim().toLowerCase() !== query) return;
      const matches = rows.filter(({ title, description }) =>
        query.split(/\s+/).every((term) => (title + " " + description).toLowerCase().includes(term)));
      status.textContent = matches.length ? "找到 " + matches.length + " 项" : "未找到相关课程或实验";
      results.replaceChildren(...matches.slice(0, 25).map(({ title, href }) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.textContent = title;
        link.href = href;
        item.append(link);
        return item;
      }));
    } catch {
      entries = undefined;
      if (search.value.trim().toLowerCase() === query) status.textContent = "搜索暂不可用";
    }
  });
}

const mermaid = (window as Window & { mermaid?: typeof import("mermaid").default }).mermaid;
if (mermaid && document.querySelector(".mermaid")) {
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", flowchart: { htmlLabels: false } });
  void mermaid.run({ querySelector: ".mermaid", suppressErrors: true }).catch(() => {});
}
