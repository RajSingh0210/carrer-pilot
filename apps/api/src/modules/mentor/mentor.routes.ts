import type { EvaluationResponse, MentorConversationResponse, MentorConversationsResponse, MentorEvent } from "@careerpilot/shared-types";
import { evaluateSchema, mentorChatSchema, mentorTopicSchema } from "@careerpilot/validation";
import { Router, type Request, type Response } from "express";
import { toErrorBody } from "../../middleware/error-handler";
import { createUserLimiter } from "../../middleware/rate-limit";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import { evaluateAnswer } from "../practice/practice.service";
import { askMentor, deleteConversation, getConversation, listConversations, type MentorQuestion } from "./mentor.service";

/** Streams the answer as JSON lines. If the browser goes away, the answer is still finished and saved. */
const reply = async (req: Request, res: Response, question: MentorQuestion): Promise<void> => {
  const answer = await askMentor(getAuth(req).user.id, getUserToday(req), question);
  // "no-transform" keeps the web server from compressing the answer, which would hold it back.
  res.status(200).set({ "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" });
  const send = (event: MentorEvent) => {
    if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`);
  };
  try {
    let step = await answer.next();
    for (; !step.done; step = await answer.next()) send({ type: "delta", text: step.value });
    send({ type: "done", ...step.value });
  } catch (error) {
    send({ type: "error", ...toErrorBody(error, req).body });
  }
  res.end();
};

export const createMentorRouter = (): Router => {
  const router = Router();
  const limiter = createUserLimiter(40);

  router.post("/mentor/chat", limiter, async (req, res) => {
    const { message, ...target } = parseBody(mentorChatSchema, req.body);
    await reply(req, res, { target, mode: "CHAT", message });
  });

  router.post("/mentor/explain", limiter, async (req, res) => {
    const { topic, ...target } = parseBody(mentorTopicSchema, req.body);
    await reply(req, res, { target, mode: "EXPLAIN", message: `Explain ${topic}` });
  });

  router.post("/mentor/exercise", limiter, async (req, res) => {
    const { topic, ...target } = parseBody(mentorTopicSchema, req.body);
    await reply(req, res, { target, mode: "EXERCISE", message: `Give me an exercise on ${topic}` });
  });

  router.get("/mentor/conversations", async (req, res) => {
    const body: MentorConversationsResponse = { conversations: await listConversations(getAuth(req).user.id) };
    res.json(body);
  });

  router.get("/mentor/conversations/:id", async (req, res) => {
    const body: MentorConversationResponse = { conversation: await getConversation(getAuth(req).user.id, parseId(req.params.id)) };
    res.json(body);
  });

  router.delete("/mentor/conversations/:id", async (req, res) => {
    await deleteConversation(getAuth(req).user.id, parseId(req.params.id));
    res.status(204).end();
  });

  router.post("/evaluate", limiter, async (req, res) => {
    const body: EvaluationResponse = { evaluation: await evaluateAnswer(parseBody(evaluateSchema, req.body)) };
    res.json(body);
  });

  return router;
};
