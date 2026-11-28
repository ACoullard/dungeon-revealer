import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    alias: [
      // gqtx loads graphql's CommonJS build; ESM imports must resolve to the same
      // instance or graphql rejects types created by "another realm".
      { find: /^graphql$/, replacement: require.resolve("graphql") },
    ],
  },
  test: {
    include: ["src/**/*.{spec,test}.{ts,tsx}", "server/**/*.spec.ts"],
    environment: "node",
    // Keep the existing (Jest style) inline snapshots valid.
    snapshotFormat: { printBasicPrototype: true, escapeString: true },
  },
});
