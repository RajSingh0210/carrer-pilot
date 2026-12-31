import { AI_ENGINEERING_QUESTIONS } from "./ai-engineering";
import type { QuestionBank } from "./builders";
import { FULL_STACK_QUESTIONS } from "./full-stack";
import { PLATFORM_QUESTIONS } from "./platform";

export const QUESTION_BANK: QuestionBank = {
  ...FULL_STACK_QUESTIONS,
  ...AI_ENGINEERING_QUESTIONS,
  ...PLATFORM_QUESTIONS,
};

export const isAssessable = (skillSlug: string): boolean => Object.hasOwn(QUESTION_BANK, skillSlug);
