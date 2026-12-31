import { loginSchema, registerSchema, updateUserSchema } from "@careerpilot/validation";
import { Router } from "express";
import { AppError } from "../../lib/errors";
import { createAccountLimiter, createIpLimiter, type AuthRateLimits } from "../../middleware/rate-limit";
import { getAuth, requireAuth } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { sendVerification } from "../account/account.service";
import { authenticateUser, registerUser, updateTimeZone } from "./auth.service";
import { clearSessionCookie, readSessionCookie } from "./session-cookie";
import { revokeSession } from "./session.service";
import { sendUser, startSession } from "./start-session";

type AuthRouterOptions = { limits: AuthRateLimits; allowRegistration: boolean };

export const createAuthRouter = ({ limits, allowRegistration }: AuthRouterOptions): Router => {
  const router = Router();
  const ipLimiter = createIpLimiter(limits.requestsPerIp);
  const accountLimiter = createAccountLimiter(limits.failedLoginsPerAccount);

  router.post("/register", ipLimiter, async (req, res) => {
    if (!allowRegistration) throw new AppError(403, "REGISTRATION_CLOSED", "New accounts are closed on this site.");
    const user = await registerUser(parseBody(registerSchema, req.body));
    await startSession(req, res, user);
    sendVerification(user);
    req.log.info({ event: "auth.registered", userId: user.id }, "user registered");
    sendUser(res, 201, user);
  });

  router.post("/login", ipLimiter, accountLimiter, async (req, res) => {
    const user = await authenticateUser(parseBody(loginSchema, req.body));
    await startSession(req, res, user);
    req.log.info({ event: "auth.logged_in", userId: user.id }, "user logged in");
    sendUser(res, 200, user);
  });

  // No requireAuth: logging out with an expired session must still clear the cookie.
  router.post("/logout", async (req, res) => {
    const token = readSessionCookie(req);
    if (token) await revokeSession(token);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.get("/me", requireAuth, (req, res) => {
    sendUser(res, 200, getAuth(req).user);
  });

  router.patch("/me", requireAuth, async (req, res) => {
    const { timeZone } = parseBody(updateUserSchema, req.body);
    sendUser(res, 200, await updateTimeZone(getAuth(req).user.id, timeZone));
  });

  return router;
};
