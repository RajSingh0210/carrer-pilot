import type { AssessmentResponse, AssessmentsResponse, AssessmentResultsResponse } from "@careerpilot/shared-types";
import { createAssessmentSchema, saveAnswersSchema, submitAssessmentSchema } from "@careerpilot/validation";
import { Router } from "express";
import { createUserLimiter } from "../../middleware/rate-limit";
import { getAuth } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import {
  abandonAssessment,
  createAssessment,
  getAssessment,
  getResults,
  listAssessments,
  saveAnswers,
  submitAssessment,
} from "./assessment.service";

export const createAssessmentRouter = (): Router => {
  const router = Router();
  const submitLimiter = createUserLimiter(20);

  router.get("/", async (req, res) => {
    const body: AssessmentsResponse = { assessments: await listAssessments(getAuth(req).user.id) };
    res.json(body);
  });

  router.post("/", async (req, res) => {
    const input = parseBody(createAssessmentSchema, req.body);
    const body: AssessmentResponse = { assessment: await createAssessment(getAuth(req).user.id, input) };
    res.status(201).json(body);
  });

  router.get("/:id", async (req, res) => {
    const body: AssessmentResponse = { assessment: await getAssessment(getAuth(req).user.id, parseId(req.params.id)) };
    res.json(body);
  });

  router.put("/:id/answers", async (req, res) => {
    const { answers } = parseBody(saveAnswersSchema, req.body);
    await saveAnswers(getAuth(req).user.id, parseId(req.params.id), answers);
    res.status(204).end();
  });

  router.post("/:id/abandon", async (req, res) => {
    await abandonAssessment(getAuth(req).user.id, parseId(req.params.id));
    res.status(204).end();
  });

  router.post("/:id/submit", submitLimiter, async (req, res) => {
    const userId = getAuth(req).user.id;
    const id = parseId(req.params.id);
    await submitAssessment(userId, id, parseBody(submitAssessmentSchema, req.body ?? {}));
    req.log.info({ event: "assessment.submitted", userId, assessmentId: id }, "assessment submitted");
    const body: AssessmentResultsResponse = await getResults(userId, id);
    res.json(body);
  });

  router.get("/:id/results", async (req, res) => {
    const body: AssessmentResultsResponse = await getResults(getAuth(req).user.id, parseId(req.params.id));
    res.json(body);
  });

  return router;
};
