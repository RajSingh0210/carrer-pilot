import type { RecommendationsResponse } from "@careerpilot/shared-types";
import { Router } from "express";
import { z } from "zod";
import { AppError } from "../../lib/errors";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { applyRecommendation, dismissRecommendation, listRecommendations } from "./recommendations.service";

export const recommendationsRouter = Router();

const parseRecommendationId = (value: unknown): string => {
  const result = z.hash("sha256").safeParse(value);
  if (!result.success) throw new AppError(404, "NOT_FOUND", "That recommendation doesn't exist.");
  return result.data;
};

recommendationsRouter.get("/", async (req, res) => {
  const body: RecommendationsResponse = { recommendations: await listRecommendations(getAuth(req).user, getUserToday(req)) };
  res.json(body);
});

recommendationsRouter.post("/:id/apply", async (req, res) => {
  const { user } = getAuth(req);
  await applyRecommendation(user, getUserToday(req), parseRecommendationId(req.params.id));
  req.log.info({ event: "recommendation.applied", userId: user.id }, "recommendation applied");
  res.status(204).end();
});

recommendationsRouter.post("/:id/dismiss", async (req, res) => {
  await dismissRecommendation(getAuth(req).user, getUserToday(req), parseRecommendationId(req.params.id));
  res.status(204).end();
});
