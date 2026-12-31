export type Difficulty = 1 | 2 | 3;

export type MultipleChoiceEntry = {
  type: "MULTIPLE_CHOICE";
  difficulty: Difficulty;
  prompt: string;
  code?: string;
  correct: string;
  wrong: [string, string, string];
  explanation: string;
};

export type WrittenEntry = {
  type: "SHORT_ANSWER" | "CODING" | "PROJECT";
  prompt: string;
  code?: string;
  /** Each point is worth the same. The AI judges only whether a point is met. */
  rubric: string[];
  explanation: string;
};

export type BankEntry = MultipleChoiceEntry | WrittenEntry;
/** Skill slug to its questions. The position in the array is part of the question id, so only append. */
export type QuestionBank = Record<string, BankEntry[]>;

export const choice = (
  difficulty: Difficulty,
  prompt: string,
  correct: string,
  wrong: [string, string, string],
  explanation: string,
  code?: string,
): MultipleChoiceEntry => ({ type: "MULTIPLE_CHOICE", difficulty, prompt, correct, wrong, explanation, code });

export const written = (
  type: WrittenEntry["type"],
  prompt: string,
  rubric: string[],
  explanation: string,
  code?: string,
): WrittenEntry => ({ type, prompt, rubric, explanation, code });
