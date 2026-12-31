import type { Request, RequestHandler } from "express";
import { unauthenticated } from "../lib/errors";
import { dateIn } from "../lib/dates";
import { readSessionCookie } from "../modules/auth/session-cookie";
import { resolveSession, type AuthContext } from "../modules/auth/session.service";

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthContext;
  }
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = readSessionCookie(req);
  const auth = token ? await resolveSession(token) : null;
  if (!auth) throw unauthenticated();
  req.auth = auth;
  next();
};

/** Services take the user id from here, never from the body, query or URL. */
export const getAuth = (req: Request): AuthContext => {
  if (!req.auth) throw unauthenticated();
  return req.auth;
};

/** The calendar date where the user is. */
export const getUserToday = (req: Request): string => dateIn(getAuth(req).user.timeZone);
