import type { QuestionReview } from "@careerpilot/shared-types";
import { gradeAnswers, type Grade } from "../../ai/grade-answers";
import { AppError } from "../../lib/errors";
import { toPublicQuestion, type StoredAnswers, type StoredGrading, type StoredQuestion } from "./stored-assessment";

/** Shared by assessments and practice quizzes. */

export const assertAnswersFit = (questions: StoredQuestion[], answers: StoredAnswers): void => {
  const byId = new Map(questions.map((question) => [question.id, question]));
  for (const [questionId, answer] of Object.entries(answers)) {
    const question = byId.get(questionId);
    const isValid =
      question !== undefined &&
      (answer === "" || question.type !== "MULTIPLE_CHOICE" || question.options.some((option) => option.id === answer));
    if (!isValid) throw new AppError(400, "VALIDATION_ERROR", "That answer doesn't belong to these questions. Reload the page.");
  }
};

export const gradeWrittenAnswers = (questions: StoredQuestion[], answers: StoredAnswers): Promise<Map<string, Grade>> =>
  gradeAnswers(
    questions.flatMap((question) => {
      const answer = answers[question.id];
      return question.type !== "MULTIPLE_CHOICE" && answer ? [{ ...question, answer }] : [];
    }),
  );

/** Includes the answer key, so use it only after submission. */
export const reviewQuestions = (questions: StoredQuestion[], answers: StoredAnswers, grading: StoredGrading): QuestionReview[] =>
  questions.map((question) => {
    const result = grading[question.id];
    if (!result) throw new Error(`No grading for question ${question.id}`);
    return {
      ...toPublicQuestion(question),
      answer: answers[question.id] || null,
      outcome: result.outcome,
      correctOptionId: question.type === "MULTIPLE_CHOICE" ? question.correctOptionId : null,
      explanation: question.explanation,
      score: result.outcome === "AI_GRADED" && result.earned !== null ? Math.round(result.earned * 100) : null,
      conceptsMet: result.conceptsMet,
      conceptsMissed: result.conceptsMissed,
      feedback: result.feedback,
    };
  });
