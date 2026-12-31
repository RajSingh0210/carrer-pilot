import type { MySkillsResponse, SkillsResponse, TargetRolesResponse } from "@careerpilot/shared-types";
import { updateMySkillsSchema } from "@careerpilot/validation";
import { Router } from "express";
import { getAuth } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { getMySkills, listSkills, listTargetRoles, updateMySkills } from "./skills.service";

export const skillsRouter = Router();

skillsRouter.get("/", async (_req, res) => {
  const body: SkillsResponse = { skills: await listSkills() };
  res.json(body);
});

skillsRouter.get("/me", async (req, res) => {
  const body: MySkillsResponse = await getMySkills(getAuth(req).user.id);
  res.json(body);
});

skillsRouter.put("/me", async (req, res) => {
  const userId = getAuth(req).user.id;
  await updateMySkills(userId, parseBody(updateMySkillsSchema, req.body));
  const body: MySkillsResponse = await getMySkills(userId);
  res.json(body);
});

export const targetRolesRouter = Router();

targetRolesRouter.get("/", async (_req, res) => {
  const body: TargetRolesResponse = { targetRoles: await listTargetRoles() };
  res.json(body);
});
