import type { RequestHandler } from "express";
import { env } from "../config/env";
import { AppError } from "../lib/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence alongside the SameSite=Lax cookie. Browsers always send Origin on
 * cross-site writes, so a missing header means a non-browser client.
 */
export const verifyOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (!SAFE_METHODS.has(req.method) && origin !== undefined && !env.WEB_ORIGINS.includes(origin)) {
    req.log.warn({ event: "csrf.origin_rejected", origin }, "origin rejected");
    throw new AppError(403, "ORIGIN_NOT_ALLOWED", "This request came from an unexpected site.");
  }
  next();
};
