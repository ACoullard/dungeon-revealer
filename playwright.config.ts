import { defineConfig } from "@playwright/test";
import { OPEN_SERVER_URL, PROTECTED_SERVER_URL } from "./e2e/support/servers";

const startServer = (url: string, env: Record<string, string> = {}) => ({
  command: "npx tsx e2e/start-server.ts",
  url: `${url}/api/auth`,
  env: { PORT: new URL(url).port, HOST: "127.0.0.1", ...env },
  reuseExistingServer: false,
  timeout: 120_000,
});

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  // CI has no GPU; software WebGL makes every map screenshot take seconds.
  timeout: process.env.CI ? 180_000 : 60_000,
  expect: { timeout: process.env.CI ? 45_000 : 15_000 },
  use: {
    baseURL: OPEN_SERVER_URL,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    launchOptions: {
      // Headless Chromium falls back to software WebGL (SwiftShader), which makes
      // every screenshot of the map canvas take seconds. Use the GPU where available.
      args:
        process.platform === "win32"
          ? ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"]
          : [],
    },
  },
  projects: [
    { name: "e2e", testIgnore: /(perf|screens)\.spec\.ts/ },
    { name: "perf", testMatch: /perf\.spec\.ts/, timeout: 180_000 },
    { name: "screens", testMatch: /screens\.spec\.ts/ },
  ],
  webServer: [
    startServer(OPEN_SERVER_URL),
    startServer(PROTECTED_SERVER_URL, {
      DM_PASSWORD: "dm-secret",
      PC_PASSWORD: "pc-secret",
    }),
  ],
});
