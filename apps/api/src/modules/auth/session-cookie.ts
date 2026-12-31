import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env";

export const SESSION_COOKIE = "careerpilot_session";

const baseOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  path: "/",
};

export const readSessionCookie = (req: Request): string | null => {
  const cookies = req.cookies as Record<string, unknown>;
  const value = cookies[SESSION_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : null;
};

export const setSessionCookie = (res: Response, session: { token: string; expiresAt: Date }): void => {
  res.cookie(SESSION_COOKIE, session.token, { ...baseOptions, expires: session.expiresAt });
};

export const clearSessionCookie = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE, baseOptions);
};
