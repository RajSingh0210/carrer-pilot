import type { CurrentUserResponse } from "@careerpilot/shared-types";
import type { Request, Response } from "express";
import { toPublicUser } from "./auth.service";
import { readSessionCookie, setSessionCookie } from "./session-cookie";
import { createSession, revokeSession, type AuthenticatedUser } from "./session.service";

export const startSession = async (req: Request, res: Response, user: AuthenticatedUser): Promise<void> => {
  // Drop the session this browser already had, so it is not left valid and unused.
  const previousToken = readSessionCookie(req);
  if (previousToken) await revokeSession(previousToken);
  setSessionCookie(res, await createSession(user.id));
};

export const sendUser = (res: Response, status: number, user: AuthenticatedUser): void => {
  const body: CurrentUserResponse = { user: toPublicUser(user) };
  res.status(status).json(body);
};
