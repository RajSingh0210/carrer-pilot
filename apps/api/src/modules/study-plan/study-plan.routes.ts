import type {
  ActiveStudyPlanResponse,
  StudyModulesResponse,
  StudyPlanCreatedResponse,
  StudyPlanPreviewResponse,
  StudyPlanResponse,
  StudyPlansResponse,
  StudyWeekResponse,
} from "@careerpilot/shared-types";
import { revisePlanSchema, todaySchema } from "@careerpilot/validation";
import { Router } from "express";
import { z } from "zod";
import { AppError } from "../../lib/errors";
import { createUserLimiter } from "../../middleware/rate-limit";
import { getAuth } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import {
  discardPlan,
  generatePlan,
  getActivePlan,
  getModules,
  getPlan,
  getWeek,
  listPlans,
  previewPlan,
  resumePlan,
  revisePlan,
} from "./study-plan.service";

const parseWeekNumber = (value: unknown): number => {
  const result = z.coerce.number().int().min(1).max(1000).safeParse(value);
  if (!result.success) throw new AppError(404, "NOT_FOUND", "That week isn't part of this roadmap.");
  return result.data;
};

export const createStudyPlanRouter = (onPlanQueued: () => void): Router => {
  const router = Router();
  const writeLimiter = createUserLimiter(20);

  router.get("/", async (req, res) => {
    const body: StudyPlansResponse = { plans: await listPlans(getAuth(req).user.id) };
    res.json(body);
  });

  router.get("/active", async (req, res) => {
    const body: ActiveStudyPlanResponse = await getActivePlan(getAuth(req).user.id);
    res.json(body);
  });

  router.get("/preview", async (req, res) => {
    const { today } = parseBody(todaySchema, req.query);
    const body: StudyPlanPreviewResponse = { preview: await previewPlan(getAuth(req).user.id, today) };
    res.json(body);
  });

  router.post("/generate", writeLimiter, async (req, res) => {
    const userId = getAuth(req).user.id;
    const { today } = parseBody(todaySchema, req.body);
    const body: StudyPlanCreatedResponse = { plan: await generatePlan(userId, today) };
    onPlanQueued();
    req.log.info({ event: "study_plan.queued", userId, planId: body.plan.id }, "study plan queued");
    res.status(202).json(body);
  });

  router.get("/:id", async (req, res) => {
    const body: StudyPlanResponse = { plan: await getPlan(getAuth(req).user.id, parseId(req.params.id)) };
    res.json(body);
  });

  router.get("/:id/modules", async (req, res) => {
    const body: StudyModulesResponse = { modules: await getModules(getAuth(req).user.id, parseId(req.params.id)) };
    res.json(body);
  });

  router.get("/:id/weeks/:number", async (req, res) => {
    const id = parseId(req.params.id);
    const body: StudyWeekResponse = { week: await getWeek(getAuth(req).user.id, id, parseWeekNumber(req.params.number)) };
    res.json(body);
  });

  router.post("/:id/revise", writeLimiter, async (req, res) => {
    const userId = getAuth(req).user.id;
    const id = parseId(req.params.id);
    const input = parseBody(revisePlanSchema, req.body);
    const body: StudyPlanCreatedResponse = { plan: await revisePlan(userId, id, input) };
    onPlanQueued();
    req.log.info({ event: "study_plan.revision_queued", userId, planId: body.plan.id, type: input.type }, "study plan revision queued");
    res.status(202).json(body);
  });

  router.post("/:id/resume", writeLimiter, async (req, res) => {
    const body: StudyPlanCreatedResponse = { plan: await resumePlan(getAuth(req).user.id, parseId(req.params.id)) };
    onPlanQueued();
    res.status(202).json(body);
  });

  router.post("/:id/discard", async (req, res) => {
    await discardPlan(getAuth(req).user.id, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
};
