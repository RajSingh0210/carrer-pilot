import { defineConfig, devices } from "@playwright/test";
import { API_ENV, API_URL, CONTROL_URL, PORTS, WEB_BUILD_DIR, WEB_URL } from "./support/config";

const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  workers: isCi ? 2 : 3,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: isCi ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: WEB_URL,
    // Set PLAYWRIGHT_CHANNEL=msedge or chrome to use an installed browser instead of a download.
    channel: process.env.PLAYWRIGHT_CHANNEL,
    // Entrances fade in, and text measured halfway through would seem too faint.
    contextOptions: { reducedMotion: "reduce" },
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "npx tsx support/stand-ins.ts", url: CONTROL_URL },
    { command: "node --enable-source-maps dist/server.js", cwd: "../apps/api", env: API_ENV, url: `${API_URL}/api/v1/health`, stdout: "pipe" },
    {
      command: "node server.js",
      cwd: `../apps/web/${WEB_BUILD_DIR}/standalone/apps/web`,
      env: { NODE_ENV: "production", PORT: String(PORTS.web), HOSTNAME: "localhost", API_INTERNAL_URL: API_URL },
      url: `${WEB_URL}/login`,
    },
  ],
});
