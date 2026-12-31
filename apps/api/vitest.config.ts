import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

const rootEnv = new URL("../../.env", import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://careerpilot:careerpilot_local@localhost:5433/careerpilot_test";

// The tests truncate tables. Never let them near a real database.
if (!new URL(testDatabaseUrl).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must name a database ending in _test");
}

export default defineConfig({
  test: {
    globalSetup: "./tests/global-setup.ts",
    // Test files share one database.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      LOG_LEVEL: "silent",
      WEB_ORIGINS: "http://localhost:3001",
      TRUST_PROXY_HOPS: "0",
      COOKIE_SECURE: "true",
      SESSION_IDLE_DAYS: "7",
      SESSION_ABSOLUTE_DAYS: "30",
      ALLOW_REGISTRATION: "true",
      SMTP_URL: "",
      EMAIL_FROM: "",
      // Tests must never call, or pay for, the real service.
      GROQ_API_KEY: "",
    },
  },
});
