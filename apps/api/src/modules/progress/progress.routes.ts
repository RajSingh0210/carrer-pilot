import type { ProgressDashboard, ProgressHistory, SkillProgressResponse } from "@careerpilot/shared-types";
import { Router } from "express";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { getDashboard, getHistory, getSkillProgress } from "./progress.service";

export const progressRouter = Router();

progressRouter.get("/dashboard", async (req, res) => {
  const body: ProgressDashboard = await getDashboard(getAuth(req).user.id, getUserToday(req));
  res.json(body);
});

progressRouter.get("/weekly", async (req, res) => {
  const body: ProgressHistory = await getHistory(getAuth(req).user.id, getUserToday(req));
  res.json(body);
});

progressRouter.get("/skills", async (req, res) => {
  const body: SkillProgressResponse = { skills: await getSkillProgress(getAuth(req).user.id) };
  res.json(body);
});
