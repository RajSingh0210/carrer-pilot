import type { ConfidenceLevel, GradedBy } from "@careerpilot/shared-types";
import type { Grade } from "../../ai/grade-answers";
import type { GradingEntry, StoredAnswers, StoredGrading, StoredQuestion } from "./stored-assessment";

const entry = (outcome: GradingEntry["outcome"], earned: number | null, details: Partial<GradingEntry> = {}): GradingEntry => ({
  outcome,
  earned,
  conceptsMet: [],
  conceptsMissed: [],
  feedback: null,
  ...details,
});

/** Grades one question. `aiGrades` has no entry for a written answer that was submitted ungraded. */
const gradeQuestion = (question: StoredQuestion, answer: string, aiGrades: Map<string, Grade>): GradingEntry => {
  if (!answer) return entry("UNANSWERED", 0);
  if (question.type === "MULTIPLE_CHOICE") {
    return answer === question.correctOptionId ? entry("CORRECT", 1) : entry("INCORRECT", 0);
  }
  const grade = aiGrades.get(question.id);
  return grade ? entry("AI_GRADED", grade.conceptsMet.length / question.rubric.length, grade) : entry("NOT_GRADED", null);
};

export const gradeAll = (questions: StoredQuestion[], answers: StoredAnswers, aiGrades: Map<string, Grade>): StoredGrading =>
  Object.fromEntries(questions.map((question) => [question.id, gradeQuestion(question, answers[question.id] ?? "", aiGrades)]));

export type SkillScore = {
  skillId: string;
  score: number;
  confidence: ConfidenceLevel;
  gradedBy: GradedBy;
  questionsGraded: number;
};

/**
 * Confidence says how much evidence is behind a score. Questions the user has met before do not
 * count, because their answers have been shown.
 */
export const calculateConfidence = (newQuestionsGraded: number): ConfidenceLevel => {
  if (newQuestionsGraded >= 6) return "HIGH";
  return newQuestionsGraded >= 3 ? "MEDIUM" : "LOW";
};

const describeGrader = (outcomes: GradingEntry["outcome"][]): GradedBy => {
  const byAi = outcomes.filter((outcome) => outcome === "AI_GRADED").length;
  if (byAi === 0) return "RULES";
  return byAi === outcomes.length ? "AI" : "MIXED";
};

/** Points earned over points available, per skill. A skill with nothing graded gets no score. */
export const scoreSkills = (questions: StoredQuestion[], grading: StoredGrading, seenQuestionIds: Set<string>): SkillScore[] => {
  const bySkill = Map.groupBy(questions, (question) => question.skillId);

  return [...bySkill].flatMap(([skillId, skillQuestions]) => {
    const graded = skillQuestions.flatMap((question) => {
      const result = grading[question.id];
      return result && result.earned !== null ? [{ question, earned: result.earned, outcome: result.outcome }] : [];
    });
    if (graded.length === 0) return [];

    const available = graded.reduce((sum, { question }) => sum + question.points, 0);
    const earned = graded.reduce((sum, { question, earned: share }) => sum + question.points * share, 0);
    return [
      {
        skillId,
        score: Math.round((earned / available) * 100),
        confidence: calculateConfidence(graded.filter(({ question }) => !seenQuestionIds.has(question.id)).length),
        gradedBy: describeGrader(graded.map(({ outcome }) => outcome)),
        questionsGraded: graded.length,
      },
    ];
  });
};
