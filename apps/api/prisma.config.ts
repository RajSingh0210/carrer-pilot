import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

const rootEnv = new URL("../../.env", import.meta.url);
// Variables that are already set win, so CI, Docker and the test setup can override the file.
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` runs on install, before any .env exists, and needs no database.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
