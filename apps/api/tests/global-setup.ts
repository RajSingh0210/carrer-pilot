import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";

/** Creates the test database if needed and applies the real migrations and seed data to it. */
export default function setup(project: TestProject): void {
  const options = {
    env: { ...process.env, ...project.config.env },
    stdio: "pipe",
  } as const;
  execSync("npx prisma migrate deploy", options);
  execSync("npx tsx src/seed/index.ts", options);
}
