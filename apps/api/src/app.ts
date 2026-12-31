import { randomUUID } from "node:crypto";
import type { AiStatusResponse } from "@careerpilot/shared-types";
import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { DEFAULT_AUTH_RATE_LIMITS, type AuthRateLimits } from "./middleware/rate-limit";
import { verifyOrigin } from "./middleware/verify-origin";
import { createAccountRouter } from "./modules/account/account.routes";
import { createAssessmentRouter } from "./modules/assessment/assessment.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import { careerProfileRouter } from "./modules/career-profile/career-profile.routes";
import { healthRouter } from "./modules/health/health.routes";
import { createResumeRouter } from "./modules/resume/resume.routes";
import { skillsRouter, targetRolesRouter } from "./modules/skills/skills.routes";
import { createStudyPlanRouter } from "./modules/study-plan/study-plan.routes";
import { checkinsRouter } from "./modules/check-in/check-in.routes";
import { createMentorRouter } from "./modules/mentor/mentor.routes";
import { createPracticeRouter } from "./modules/practice/practice.routes";
import { recommendationsRouter } from "./modules/recommendations/recommendations.routes";
import { progressRouter } from "./modules/progress/progress.routes";
import { studySessionsRouter } from "./modules/study-session/study-session.routes";
import { tasksRouter } from "./modules/tasks/tasks.routes";
import { requireAuth } from "./middleware/require-auth";
import { isAiConfigured } from "./ai";

type AppOptions = {
  authRateLimits?: AuthRateLimits;
  allowRegistration?: boolean;
  /** Called when a roadmap is waiting for its content to be written. */
  onPlanQueued?: () => void;
};

export const createApp = ({
  authRateLimits = DEFAULT_AUTH_RATE_LIMITS,
  allowRegistration = env.ALLOW_REGISTRATION,
  onPlanQueued = () => {},
}: AppOptions = {}): Express => {
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY_HOPS);

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader("x-request-id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
    }),
  );
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(verifyOrigin);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", createAuthRouter({ limits: authRateLimits, allowRegistration }));
  app.use("/api/v1/account", createAccountRouter(authRateLimits));

  // Everything registered below needs a signed-in user.
  const api = express.Router();
  api.use(requireAuth);
  // The resume routes come first, because they share the /career-profile prefix.
  api.use("/career-profile", createResumeRouter());
  api.use("/career-profile", careerProfileRouter);
  api.use("/skills", skillsRouter);
  api.use("/target-roles", targetRolesRouter);
  api.use("/assessments", createAssessmentRouter());
  api.use("/study-plans", createStudyPlanRouter(onPlanQueued));
  api.use("/tasks", tasksRouter);
  api.use("/study-sessions", studySessionsRouter);
  api.use("/check-ins", checkinsRouter);
  api.use("/progress", progressRouter);
  api.use("/practice", createPracticeRouter());
  api.use("/recommendations", recommendationsRouter);
  api.get("/ai/status", (_req, res) => {
    const body: AiStatusResponse = { configured: isAiConfigured() };
    res.json(body);
  });
  api.use("/ai", createMentorRouter());
  app.use("/api/v1", api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
