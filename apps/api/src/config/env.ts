import { z } from "zod";

/** `KEY=` in an env file means "not set". */
const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  WEB_ORIGINS: z
    .string()
    .default("http://localhost:3001")
    .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.url()).min(1)),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  COOKIE_SECURE: z.stringbool().default(true),
  SESSION_IDLE_DAYS: z.coerce.number().positive().default(7),
  SESSION_ABSOLUTE_DAYS: z.coerce.number().positive().default(30),
  ALLOW_REGISTRATION: z.stringbool().default(true),
  SMTP_URL: optionalText.pipe(z.url({ protocol: /^smtps?$/ }).optional()),
  EMAIL_FROM: optionalText,
  GROQ_API_KEY: optionalText,
  GROQ_MODEL: optionalText.transform((value) => value ?? "openai/gpt-oss-120b"),
  GROQ_BASE_URL: optionalText.pipe(z.url().optional()),
});

/** Combinations that would start but be broken or unsafe. */
const envSchema = baseSchema.superRefine((env, context) => {
  const fail = (path: keyof typeof env, message: string) => context.addIssue({ code: "custom", path: [path], message });
  if (env.SMTP_URL && !env.EMAIL_FROM) fail("EMAIL_FROM", "Set the sender address when SMTP_URL is set");
  if (env.NODE_ENV !== "production") return;
  if (!env.COOKIE_SECURE && env.WEB_ORIGINS.some((origin) => origin.startsWith("https://"))) {
    fail("COOKIE_SECURE", "Must be true when the site uses HTTPS");
  }
  if (env.WEB_ORIGINS.some((origin) => origin.startsWith("http://") && !LOCAL_HOSTS.has(new URL(origin).hostname))) {
    fail("WEB_ORIGINS", "Use https for every address except localhost");
  }
});

export type Env = z.infer<typeof envSchema>;

export const parseEnv = (source: NodeJS.ProcessEnv): Env => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
};

export const env = parseEnv(process.env);
