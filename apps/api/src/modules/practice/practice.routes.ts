import type { PracticeQuizResponse, PracticeQuizzesResponse, PracticeResults } from "@careerpilot/shared-types";
import { createPracticeSchema, saveAnswersSchema, submitAssessmentSchema } from "@careerpilot/validation";
import { Router } from "express";
import { createUserLimiter } from "../../middleware/rate-limit";
import { getAuth } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import { createQuiz, deleteQuiz, getQuiz, getQuizResults, listQuizzes, saveQuizAnswers, submitQuiz } from "./practice.service";

export const createPracticeRouter = (): Router => {
  const router = Router();
  const aiLimiter = createUserLimiter(20);

  router.get("/", async (req, res) => {
    const body: PracticeQuizzesResponse = { quizzes: await listQuizzes(getAuth(req).user.id) };
    res.json(body);
  });

  router.post("/", aiLimiter, async (req, res) => {
    const input = parseBody(createPracticeSchema, req.body);
    const body: PracticeQuizResponse = { quiz: await createQuiz(getAuth(req).user.id, input) };
    res.status(201).json(body);
  });

  router.get("/:id", async (req, res) => {
    const body: PracticeQuizResponse = { quiz: await getQuiz(getAuth(req).user.id, parseId(req.params.id)) };
    res.json(body);
  });

  router.put("/:id/answers", async (req, res) => {
    const { answers } = parseBody(saveAnswersSchema, req.body);
    await saveQuizAnswers(getAuth(req).user.id, parseId(req.params.id), answers);
    res.status(204).end();
  });

  router.post("/:id/submit", aiLimiter, async (req, res) => {
    const userId = getAuth(req).user.id;
    const id = parseId(req.params.id);
    await submitQuiz(userId, id, parseBody(submitAssessmentSchema, req.body ?? {}).skipWritten);
    const body: PracticeResults = await getQuizResults(userId, id);
    res.json(body);
  });

  router.get("/:id/results", async (req, res) => {
    const body: PracticeResults = await getQuizResults(getAuth(req).user.id, parseId(req.params.id));
    res.json(body);
  });

  router.delete("/:id", async (req, res) => {
    await deleteQuiz(getAuth(req).user.id, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
};
