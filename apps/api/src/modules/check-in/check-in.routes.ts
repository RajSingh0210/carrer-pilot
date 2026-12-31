import type { CheckinResponse, CheckinsResponse } from "@careerpilot/shared-types";
import { checkinSchema } from "@careerpilot/validation";
import { Router } from "express";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { parseBody } from "../../middleware/validate-body";
import { listCheckins, saveCheckin } from "./check-in.service";

export const checkinsRouter = Router();

checkinsRouter.get("/", async (req, res) => {
  const body: CheckinsResponse = { checkins: await listCheckins(getAuth(req).user.id) };
  res.json(body);
});

checkinsRouter.put("/today", async (req, res) => {
  const input = parseBody(checkinSchema, req.body);
  const body: CheckinResponse = { checkin: await saveCheckin(getAuth(req).user.id, getUserToday(req), input) };
  res.json(body);
});
