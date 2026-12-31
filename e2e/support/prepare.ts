import { execSync } from "node:child_process";
import { cpSync } from "node:fs";
import path from "node:path";
import { API_ENV, API_URL, REPO_ROOT, WEB_BUILD_DIR } from "./config";

/** Creates the test database and makes the same production builds that a deployment uses. */
const run = (command: string, folder: string, env: Record<string, string> = {}) =>
  execSync(command, { cwd: path.join(REPO_ROOT, folder), env: { ...process.env, ...env }, stdio: "inherit" });

run("npx prisma migrate deploy", "apps/api", API_ENV);
run("node build.mjs", "apps/api");
run("node dist/seed.js", "apps/api", API_ENV);
run("npx next build", "apps/web", { NODE_ENV: "production", NEXT_DIST_DIR: WEB_BUILD_DIR, API_INTERNAL_URL: API_URL });

const web = path.join(REPO_ROOT, "apps/web");
cpSync(path.join(web, WEB_BUILD_DIR, "static"), path.join(web, WEB_BUILD_DIR, "standalone/apps/web", WEB_BUILD_DIR, "static"), { recursive: true });
