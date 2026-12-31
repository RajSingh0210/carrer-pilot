import { PRACTICE_FORMATS } from "@careerpilot/shared-types";
import { z } from "zod";
import { MAX_ANSWER_LENGTH } from "./assessment";
import { MAX_TOPIC_LENGTH } from "./mentor";
import { requiredText, text } from "./text";

export const createPracticeSchema = z.object({
  skillId: z.uuid("Choose a skill"),
  topic: text(MAX_TOPIC_LENGTH),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  format: z.enum(PRACTICE_FORMATS),
});

export const evaluateSchema = z.object({
  question: requiredText(2000, "Send the question"),
  code: text(4000).nullable().default(null),
  rubric: z.array(requiredText(300, "Rubric points can't be empty")).min(1).max(8),
  answer: requiredText(MAX_ANSWER_LENGTH, "Write an answer"),
});

export type CreatePracticeInput = z.infer<typeof createPracticeSchema>;
export type EvaluateInput = z.infer<typeof evaluateSchema>;
