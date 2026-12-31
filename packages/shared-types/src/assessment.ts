import type { ConfidenceLevel, SkillCategory } from "./profile";

export type AssessmentStatus = "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";
export type QuestionType = "MULTIPLE_CHOICE" | "SHORT_ANSWER" | "CODING" | "PROJECT";
export type GradedBy = "RULES" | "AI" | "MIXED";

export type AssessmentSummary = {
  id: string;
  status: AssessmentStatus;
  createdAt: string;
  submittedAt: string | null;
  skillNames: string[];
  questionCount: number;
  answeredCount: number;
  /** Mean of the skill scores. Null until submitted. */
  averageScore: number | null;
};

export type AssessmentsResponse = { assessments: AssessmentSummary[] };

/** Carries no answer key, explanation or rubric. */
export type AssessmentQuestion = {
  id: string;
  skillId: string;
  skillName: string;
  type: QuestionType;
  prompt: string;
  code: string | null;
  options: { id: string; text: string }[] | null;
};

export type AssessmentDetail = AssessmentSummary & {
  questions: AssessmentQuestion[];
  answers: Record<string, string>;
};

export type AssessmentResponse = { assessment: AssessmentDetail };

export type QuestionOutcome = "CORRECT" | "INCORRECT" | "UNANSWERED" | "AI_GRADED" | "NOT_GRADED";

export type QuestionReview = AssessmentQuestion & {
  answer: string | null;
  outcome: QuestionOutcome;
  correctOptionId: string | null;
  explanation: string;
  /** Set for AI-graded answers: rubric points met, out of 100. */
  score: number | null;
  conceptsMet: string[];
  conceptsMissed: string[];
  feedback: string | null;
};

export type SkillResult = {
  skillId: string;
  name: string;
  category: SkillCategory;
  score: number;
  /** Score from the assessment before this one, if there was one. */
  previousScore: number | null;
  requiredLevel: number | null;
  gap: number | null;
  confidence: ConfidenceLevel;
  gradedBy: GradedBy;
  questionsGraded: number;
};

export type AssessmentResultsResponse = {
  assessment: AssessmentSummary;
  skills: SkillResult[];
  questions: QuestionReview[];
};
