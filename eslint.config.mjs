import tseslint from "typescript-eslint";

export default [
  { ignores: ["**/dist/**", "dist-local/**", ".local/**", "**/node_modules/**"] },
  ...tseslint.configs.recommended.map((config) => ({ ...config, files: ["**/*.mts", "**/*.ts"] })),
  { files: ["**/*.mjs"], rules: { "no-unused-vars": ["error", { args: "none" }], "no-unreachable": "error" } },
];
