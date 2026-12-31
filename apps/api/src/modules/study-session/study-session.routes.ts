import type { CurrentStudySessionResponse, StudySession, StudySessionResponse } from "@careerpilot/shared-types";
import { startSessionSchema, stopSessionSchema } from "@careerpilot/validation";
import { Router, type Response } from "express";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import { discardSession, getCurrentSession, pauseSession, resumeSession, startSession, stopSession } from "./study-session.service";

export const studySessionsRouter = Router();

const send = (res: Response, session: StudySession, status = 200): void => {
  const body: StudySessionResponse = { session };
  res.status(status).json(body);
};

studySessionsRouter.get("/current", async (req, res) => {
  const body: CurrentStudySessionResponse = { session: await getCurrentSession(getAuth(req).user.id) };
  res.json(body);
});

studySessionsRouter.post("/start", async (req, res) => {
  const { taskId } = parseBody(startSessionSchema, req.body);
  send(res, await startSession(getAuth(req).user.id, getUserToday(req), taskId), 201);
});

studySessionsRouter.post("/:id/pause", async (req, res) => {
  send(res, await pauseSession(getAuth(req).user.id, parseId(req.params.id)));
});

studySessionsRouter.post("/:id/resume", async (req, res) => {
  send(res, await resumeSession(getAuth(req).user.id, parseId(req.params.id)));
});

studySessionsRouter.post("/:id/stop", async (req, res) => {
  const { activeSeconds } = parseBody(stopSessionSchema, req.body ?? {});
  send(res, await stopSession(getAuth(req).user.id, parseId(req.params.id), activeSeconds));
});

studySessionsRouter.delete("/:id", async (req, res) => {
  await discardSession(getAuth(req).user.id, parseId(req.params.id));
  res.status(204).end();
});
