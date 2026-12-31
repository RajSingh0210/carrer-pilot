import { z } from "zod";
import { requiredText, text } from "./text";

export const MAX_PLAN_NOTE_LENGTH = 500;

export const studyPreferencesSchema = z.object({
  studyStyle: z.enum(["HANDS_ON", "BALANCED", "THEORY_FIRST"]),
  lightWeekday: z.int().min(0).max(6),
  lightDayMode: z.enum(["LIGHT", "OFF"]),
  studyNotes: text(MAX_PLAN_NOTE_LENGTH),
});

/** The user's own calendar date, because the server may be in another time zone. */
const today = z.iso.date("Send today's date");

export const todaySchema = z.object({ today });

const focus = z
  .array(z.object({ skillId: z.uuid(), focus: z.enum(["MORE", "LESS", "SKIP"]) }))
  .max(100)
  .refine((entries) => new Set(entries.map((entry) => entry.skillId)).size === entries.length, {
    message: "Each skill can appear only once",
  });

export const revisePlanSchema = z.discriminatedUnion("type", [
  /** Calculates a new schedule from today, using the current profile and skill levels. */
  z.object({ type: z.literal("REBUILD"), today, instructions: text(MAX_PLAN_NOTE_LENGTH), focus }),
  /** Keeps the schedule and writes one week's content again. */
  z.object({
    type: z.literal("REWRITE_WEEK"),
    weekNumber: z.int().min(1),
    instructions: requiredText(MAX_PLAN_NOTE_LENGTH, "Say what should change"),
  }),
]);

export type StudyPreferencesInput = z.infer<typeof studyPreferencesSchema>;
export type RevisePlanInput = z.infer<typeof revisePlanSchema>;
