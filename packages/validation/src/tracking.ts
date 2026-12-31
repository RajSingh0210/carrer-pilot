import { z } from "zod";
import { requiredText, text } from "./text";

export const MAX_TASK_NOTES_LENGTH = 2000;
export const MAX_CHECKIN_ANSWER_LENGTH = 1000;
/** Past this, the timer was probably forgotten, so the user is asked how long they studied. */
export const LONG_SESSION_SECONDS = 4 * 60 * 60;

const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

export const updateUserSchema = z.object({ timeZone: z.string().max(64).refine(isTimeZone, "Unknown time zone") });

export const taskStatusSchema = z.object({ status: z.enum(["TODO", "DONE", "SKIPPED"]) });
export const taskNotesSchema = z.object({ notes: text(MAX_TASK_NOTES_LENGTH) });
export const taskViewSchema = z.object({ view: z.enum(["overdue", "upcoming", "finished"]) });

export const startSessionSchema = z.object({ taskId: z.uuid().nullable() });
/** `activeSeconds` corrects a forgotten timer. It can shorten the measured time, never extend it. */
export const stopSessionSchema = z.object({ activeSeconds: z.int().min(0).optional() });

export const checkinSchema = z.object({
  studied: requiredText(MAX_CHECKIN_ANSWER_LENGTH, "Write what you studied, or that you took the day off"),
  completed: text(MAX_CHECKIN_ANSWER_LENGTH),
  difficult: text(MAX_CHECKIN_ANSWER_LENGTH),
  confidence: z.int("Choose how confident you are").min(1).max(5),
  needsRevision: z.boolean(),
});

export type CheckinInput = z.infer<typeof checkinSchema>;
export type TaskStatusInput = z.infer<typeof taskStatusSchema>["status"];
