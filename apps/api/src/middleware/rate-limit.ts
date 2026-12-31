import type { Request } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import { AppError } from "../lib/errors";
import { getAuth } from "./require-auth";

const WINDOW_MS = 15 * 60 * 1000;

export type AuthRateLimits = {
  requestsPerIp: number;
  failedLoginsPerAccount: number;
  emailsPerAddress: number;
};

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimits = {
  requestsPerIp: 50,
  failedLoginsPerAccount: 10,
  emailsPerAddress: 5,
};

// Counters live in memory, which is right for one API instance.
// Move to a shared store (Redis) before running several.
const createLimiter = (options: Partial<Options>) =>
  rateLimit({
    windowMs: WINDOW_MS,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, "RATE_LIMITED", "Too many attempts. Wait 15 minutes and try again."));
    },
    ...options,
  });

export const createIpLimiter = (limit: number) => createLimiter({ limit });

const getEmail = (req: Request): string => {
  const body: unknown = req.body;
  const email = typeof body === "object" && body !== null && "email" in body ? body.email : undefined;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "missing-email";
};

/** Limits guessing against one account even when attempts are spread across many IPs. */
export const createAccountLimiter = (limit: number) =>
  createLimiter({
    limit,
    skipSuccessfulRequests: true,
    keyGenerator: getEmail,
  });

/** Keeps us from flooding someone's inbox. Counts unknown addresses too, so the limit reveals nothing. */
export const createEmailLimiter = (limit: number) => createLimiter({ limit, keyGenerator: getEmail });

/** Limits expensive work (PDF parsing, AI calls) per signed-in user. Use after requireAuth. */
export const createUserLimiter = (limit: number) =>
  createLimiter({ limit, keyGenerator: (req) => getAuth(req).user.id });
