import type { AssessmentQuestion } from "@careerpilot/shared-types";
import { z } from "zod";

/** Shapes of the JSONB columns on `assessments`. Parsed on read, so bad data fails loudly. */

const base = {
  id: z.string(),
  skillId: z.string(),
  skillName: z.string(),
  prompt: z.string(),
  code: z.string().nullable(),
  explanation: z.string(),
  /** Subtopic. Only practice questions have one. */
  topic: z.string().optional(),
};

const storedChoiceSchema = z.object({
  ...base,
  type: z.literal("MULTIPLE_CHOICE"),
  options: z.array(z.object({ id: z.string(), text: z.string() })),
  correctOptionId: z.string(),
  points: z.number(),
});

const storedWrittenSchema = z.object({
  ...base,
  type: z.enum(["SHORT_ANSWER", "CODING", "PROJECT"]),
  rubric: z.array(z.string()),
  points: z.number(),
});

const storedQuestionSchema = z.discriminatedUnion("type", [storedChoiceSchema, storedWrittenSchema]);

const gradingEntrySchema = z.object({
  outcome: z.enum(["CORRECT", "INCORRECT", "UNANSWERED", "AI_GRADED", "NOT_GRADED"]),
  /** Share of the points earned, 0 to 1. Null when not graded. */
  earned: z.number().nullable(),
  conceptsMet: z.array(z.string()),
  conceptsMissed: z.array(z.string()),
  feedback: z.string().nullable(),
});

export const storedQuestionsSchema = z.array(storedQuestionSchema);
export const storedAnswersSchema = z.record(z.string(), z.string());
export const storedGradingSchema = z.record(z.string(), gradingEntrySchema);

export type StoredQuestion = z.infer<typeof storedQuestionSchema>;
export type StoredAnswers = z.infer<typeof storedAnswersSchema>;
export type GradingEntry = z.infer<typeof gradingEntrySchema>;
export type StoredGrading = z.infer<typeof storedGradingSchema>;

/** Lists the visible fields one by one, so the answer key cannot leak through a new field. */
export const toPublicQuestion = (question: StoredQuestion): AssessmentQuestion => ({
  id: question.id,
  skillId: question.skillId,
  skillName: question.skillName,
  type: question.type,
  prompt: question.prompt,
  code: question.code,
  options: question.type === "MULTIPLE_CHOICE" ? question.options.map(({ id, text }) => ({ id, text })) : null,
});
