
const root = document.documentElement;
const preference = matchMedia("(prefers-color-scheme: dark)");
const getStoredTheme = () => { try { return localStorage.getItem("c2ai-theme"); } catch { return null; } };
function setTheme(value) {
  root.dataset.theme = value;
  for (const button of document.querySelectorAll("[data-theme-toggle]")) button.setAttribute("aria-pressed", String(value === "dark"));
}
setTheme(getStoredTheme() || (preference.matches ? "dark" : "light"));
for (const button of document.querySelectorAll("[data-theme-toggle]")) button.addEventListener("click", () => {
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem("c2ai-theme", theme); } catch {}
  setTheme(theme);
});
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", async () => {
  const text = button.dataset.copy;
  const status = document.getElementById("copy-status");
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = "入学提示词已复制";
  } catch {
    status.textContent = text;
    status.style.height = "auto";
  }
});
if (window.mermaid && document.querySelector(".mermaid")) {
  window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", flowchart: { htmlLabels: false } });
  window.mermaid.run({ querySelector: ".mermaid", suppressErrors: true }).catch(() => {});
}
