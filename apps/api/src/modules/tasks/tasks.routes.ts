import type { TaskResponse, TasksResponse, TodayResponse } from "@careerpilot/shared-types";
import { taskNotesSchema, taskStatusSchema, taskViewSchema } from "@careerpilot/validation";
import { Router } from "express";
import { getAuth, getUserToday } from "../../middleware/require-auth";
import { parseBody, parseId } from "../../middleware/validate-body";
import { getTask, getToday, listTasks, setTaskNotes, setTaskStatus } from "./tasks.service";

export const tasksRouter = Router();

tasksRouter.get("/today", async (req, res) => {
  const body: TodayResponse = await getToday(getAuth(req).user.id, getUserToday(req));
  res.json(body);
});

tasksRouter.get("/", async (req, res) => {
  const { view } = parseBody(taskViewSchema, req.query);
  const body: TasksResponse = { tasks: await listTasks(getAuth(req).user.id, getUserToday(req), view) };
  res.json(body);
});

tasksRouter.get("/:id", async (req, res) => {
  const body: TaskResponse = { task: await getTask(getAuth(req).user.id, parseId(req.params.id)) };
  res.json(body);
});

tasksRouter.patch("/:id/status", async (req, res) => {
  const id = parseId(req.params.id);
  const { status } = parseBody(taskStatusSchema, req.body);
  const body: TaskResponse = { task: await setTaskStatus(getAuth(req).user.id, getUserToday(req), id, status) };
  res.json(body);
});

tasksRouter.put("/:id/notes", async (req, res) => {
  const id = parseId(req.params.id);
  const { notes } = parseBody(taskNotesSchema, req.body);
  const body: TaskResponse = { task: await setTaskNotes(getAuth(req).user.id, id, notes) };
  res.json(body);
});
