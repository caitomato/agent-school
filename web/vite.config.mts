import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  publicDir: false,
  build: {
    lib: { entry: resolve(import.meta.dirname, "src/site.ts"), formats: ["es"], fileName: () => "site.js", cssFileName: "site" },
    emptyOutDir: false,
    outDir: resolve(import.meta.dirname, "../dist/assets"),
  },
});
