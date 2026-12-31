import { randomInt } from "node:crypto";
import type { QuestionBank } from "./question-bank/builders";
import type { StoredQuestion } from "./stored-assessment";

/** Keeps AI grading time and cost bounded. */
export const MAX_WRITTEN_QUESTIONS = 5;
/** A written answer counts as much as the hardest multiple-choice question. */
export const WRITTEN_POINTS = 3;

const shuffle = <T>(items: T[]): T[] => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other] as T, result[index] as T];
  }
  return result;
};

/** Ids are assigned after shuffling, so they say nothing about which option is correct. */
export const shuffleOptions = (correct: string, wrong: string[]) => {
  const options = shuffle([correct, ...wrong]).map((text, position) => ({ id: `option-${position + 1}`, text }));
  return { options, correctOptionId: options.find((option) => option.text === correct)?.id ?? "" };
};

type SkillRef = { id: string; slug: string; name: string };

/** Written questions come last, so the quick ones are done even if the user stops early. */
export const buildQuestions = (bank: QuestionBank, skills: SkillRef[], includeWritten: boolean): StoredQuestion[] => {
  const questions = skills.flatMap((skill) =>
    (bank[skill.slug] ?? []).map((entry, index): StoredQuestion => {
      const base = {
        id: `${skill.slug}-${index + 1}`,
        skillId: skill.id,
        skillName: skill.name,
        prompt: entry.prompt,
        code: entry.code ?? null,
        explanation: entry.explanation,
      };
      if (entry.type !== "MULTIPLE_CHOICE") {
        return { ...base, type: entry.type, rubric: entry.rubric, points: WRITTEN_POINTS };
      }
      return { ...base, type: "MULTIPLE_CHOICE", ...shuffleOptions(entry.correct, entry.wrong), points: entry.difficulty };
    }),
  );
  const isChoice = (question: StoredQuestion) => question.type === "MULTIPLE_CHOICE";
  const writtenQuestions = questions.filter((question) => !isChoice(question)).slice(0, MAX_WRITTEN_QUESTIONS);
  return [...questions.filter(isChoice), ...(includeWritten ? writtenQuestions : [])];
};
