import type { AssessmentQuestion, QuestionReview } from "./assessment";
import type { TaskDifficulty } from "./study-plan";

export const PRACTICE_FORMATS = ["MIXED", "MULTIPLE_CHOICE", "SHORT_ANSWER", "CODING"] as const;
export type PracticeFormat = (typeof PRACTICE_FORMATS)[number];

export type PracticeQuizSummary = {
  id: string;
  status: "IN_PROGRESS" | "SUBMITTED";
  skill: { slug: string; name: string };
  /** What the user asked to focus on, or empty. */
  topic: string;
  difficulty: TaskDifficulty;
  format: PracticeFormat;
  questionCount: number;
  answeredCount: number;
  /** Null until submitted, or when nothing could be graded. */
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
};

export type PracticeQuiz = PracticeQuizSummary & { questions: AssessmentQuestion[]; answers: Record<string, string> };
export type PracticeResults = {
  quiz: PracticeQuizSummary;
  questions: QuestionReview[];
  /** Topics of the questions that went badly. */
  revise: string[];
};

export type PracticeQuizzesResponse = { quizzes: PracticeQuizSummary[] };
export type PracticeQuizResponse = { quiz: PracticeQuiz };

/** One written answer compared with a rubric. The score is the share of points met, not a verified result. */
export type EvaluationResponse = { evaluation: { score: number; conceptsMet: string[]; conceptsMissed: string[]; feedback: string } };
