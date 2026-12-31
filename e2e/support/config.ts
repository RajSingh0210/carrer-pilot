import path from "node:path";

export const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
/** Kept apart from `.next`, so the tests never replace a normal build. */
export const WEB_BUILD_DIR = ".next-e2e";

// Away from the development ports, so both can run at the same time.
export const PORTS = { web: 3101, api: 4100, groq: 4200, smtp: 4201, control: 4202 } as const;
export const WEB_URL = `http://localhost:${PORTS.web}`;
export const API_URL = `http://localhost:${PORTS.api}`;
export const CONTROL_URL = `http://localhost:${PORTS.control}`;

const databaseUrl = process.env.E2E_DATABASE_URL ?? "postgresql://careerpilot:careerpilot_local@localhost:5433/careerpilot_e2e";
if (!new URL(databaseUrl).pathname.endsWith("_e2e")) throw new Error("E2E_DATABASE_URL must name a database ending in _e2e");

/** Everything is set here, so a local .env file cannot reach the tests. The Groq key is not real. */
export const API_ENV = {
  NODE_ENV: "production",
  DATABASE_URL: databaseUrl,
  API_PORT: String(PORTS.api),
  WEB_ORIGINS: WEB_URL,
  TRUST_PROXY_HOPS: "1",
  COOKIE_SECURE: "false",
  LOG_LEVEL: "warn",
  ALLOW_REGISTRATION: "true",
  SMTP_URL: `smtp://localhost:${PORTS.smtp}`,
  EMAIL_FROM: "CareerPilot <no-reply@careerpilot.example>",
  GROQ_API_KEY: "stand-in",
  GROQ_MODEL: "",
  GROQ_BASE_URL: `http://localhost:${PORTS.groq}`,
};
