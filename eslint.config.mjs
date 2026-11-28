import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default defineConfig(
  globalIgnores([
    "build",
    "server-build",
    "public",
    "data",
    "**/__generated__",
    "e2e/fixtures",
    "test-results",
    "playwright-report",
    ".playwright-mcp",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": [
        "error",
        { additionalHooks: "(useAsyncEffect|useResetState)" },
      ],
    },
  },
  {
    files: ["server/**", "e2e/**", "scripts/**", "bin/**", "*.{js,mjs,mts,ts}"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.js", "bin/dungeon-revealer"],
    languageOptions: { sourceType: "commonjs" },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  prettier,
);
