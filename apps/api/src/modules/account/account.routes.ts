import { changePasswordSchema, deleteAccountSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema } from "@careerpilot/validation";
import { Router } from "express";
import { requireEmail } from "../../email";
import { createEmailLimiter, createIpLimiter, createUserLimiter, type AuthRateLimits } from "../../middleware/rate-limit";
import { getAuth, requireAuth } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { clearSessionCookie } from "../auth/session-cookie";
import { sendUser, startSession } from "../auth/start-session";
import { changePassword, deleteAccount, requestPasswordReset, resetPassword, sendVerification, signOutOtherDevices, verifyEmail } from "./account.service";

export const createAccountRouter = (limits: AuthRateLimits): Router => {
  const router = Router();
  const ipLimiter = createIpLimiter(limits.requestsPerIp);
  // Shared by everything that checks the password, so none of it can be used for guessing.
  const passwordLimiter = createUserLimiter(limits.failedLoginsPerAccount);

  router.post("/password/forgot", ipLimiter, createEmailLimiter(limits.emailsPerAddress), (req, res) => {
    const { email } = parseBody(forgotPasswordSchema, req.body);
    requireEmail();
    requestPasswordReset(email);
    res.status(204).end();
  });

  router.post("/password/reset", ipLimiter, async (req, res) => {
    const user = await resetPassword(parseBody(resetPasswordSchema, req.body));
    await startSession(req, res, user);
    req.log.info({ event: "account.password_reset", userId: user.id }, "password reset");
    sendUser(res, 200, user);
  });

  router.post("/email/verify", ipLimiter, async (req, res) => {
    await verifyEmail(parseBody(verifyEmailSchema, req.body).token);
    res.status(204).end();
  });

  router.post("/email/resend", requireAuth, createUserLimiter(limits.emailsPerAddress), (req, res) => {
    requireEmail();
    sendVerification(getAuth(req).user);
    res.status(204).end();
  });

  router.post("/password/change", requireAuth, passwordLimiter, async (req, res) => {
    const auth = getAuth(req);
    await changePassword(auth, parseBody(changePasswordSchema, req.body));
    req.log.info({ event: "account.password_changed", userId: auth.user.id }, "password changed");
    res.status(204).end();
  });

  router.post("/sign-out-others", requireAuth, async (req, res) => {
    await signOutOtherDevices(getAuth(req));
    res.status(204).end();
  });

  router.post("/delete", requireAuth, passwordLimiter, async (req, res) => {
    const { user } = getAuth(req);
    await deleteAccount(user.id, parseBody(deleteAccountSchema, req.body).password);
    clearSessionCookie(res);
    req.log.info({ event: "account.deleted", userId: user.id }, "account deleted");
    res.status(204).end();
  });

  return router;
};
