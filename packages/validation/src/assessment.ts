import { z } from "zod";
import { text } from "./text";

export const MAX_ANSWER_LENGTH = 5000;

export const createAssessmentSchema = z.object({
  skillIds: z
    .array(z.uuid())
    .min(1, "Choose at least one skill")
    .max(50)
    .overwrite((ids) => [...new Set(ids)]),
  includeWritten: z.boolean().default(false),
});

/** A partial update. An empty string clears an answer. */
export const saveAnswersSchema = z.object({
  answers: z.record(z.string().max(100), text(MAX_ANSWER_LENGTH)),
});

export const submitAssessmentSchema = z.object({
  /** Submit without AI grading. Written answers are kept but do not count. */
  skipWritten: z.boolean().default(false),
});

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;
export type SaveAnswersInput = z.infer<typeof saveAnswersSchema>;
export type SubmitAssessmentInput = z.infer<typeof submitAssessmentSchema>;
