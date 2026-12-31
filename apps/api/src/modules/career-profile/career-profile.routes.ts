import type { CareerProfileResponse } from "@careerpilot/shared-types";
import { updateCareerProfileSchema } from "@careerpilot/validation";
import { Router, type Response } from "express";
import { getAuth } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { completeOnboarding, getCareerProfile, updateCareerProfile } from "./career-profile.service";

export const careerProfileRouter = Router();

const sendProfile = async (res: Response, userId: string): Promise<void> => {
  const body: CareerProfileResponse = { profile: await getCareerProfile(userId) };
  res.json(body);
};

careerProfileRouter.get("/", (req, res) => sendProfile(res, getAuth(req).user.id));

careerProfileRouter.put("/", async (req, res) => {
  const userId = getAuth(req).user.id;
  await updateCareerProfile(userId, parseBody(updateCareerProfileSchema, req.body));
  await sendProfile(res, userId);
});

careerProfileRouter.post("/complete", async (req, res) => {
  const userId = getAuth(req).user.id;
  await completeOnboarding(userId);
  await sendProfile(res, userId);
});
