import type { EvaluationResponse, PracticeQuiz, PracticeQuizSummary, PracticeResults, TaskDifficulty } from "@careerpilot/shared-types";
import type { CreatePracticeInput, EvaluateInput } from "@careerpilot/validation";
import type { Grade } from "../../ai/grade-answers";
import { gradeAnswers } from "../../ai/grade-answers";
import { writePracticeQuiz, type PracticeQuestions } from "../../ai/write-practice-quiz";
import type { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { shuffleOptions, WRITTEN_POINTS } from "../assessment/build-questions";
import { assertAnswersFit, gradeWrittenAnswers, reviewQuestions } from "../assessment/review-questions";
import { gradeAll, scoreSkills } from "../assessment/scoring";
import {
  storedAnswersSchema,
  storedGradingSchema,
  storedQuestionsSchema,
  toPublicQuestion,
  type StoredAnswers,
  type StoredQuestion,
} from "../assessment/stored-assessment";
import { loadRecentMistakes, MISTAKE_SHARE } from "./recent-mistakes";

const MAX_LISTED = 50;
const QUIZZES_NOT_REPEATED = 4;
const MAX_ASKED_LENGTH = 120;
const MAX_MISTAKES_SENT = 5;

const CHOICE_POINTS: Record<TaskDifficulty, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };

const notFound = () => new AppError(404, "NOT_FOUND", "That practice quiz doesn't exist.");
const closed = () => new AppError(409, "PRACTICE_CLOSED", "This quiz is already finished.");

const withSkill = { skill: { select: { slug: true, name: true } } } satisfies Prisma.PracticeQuizInclude;
type QuizRow = Prisma.PracticeQuizGetPayload<{ include: typeof withSkill }>;

const toSummary = (row: QuizRow): PracticeQuizSummary => {
  const questions = storedQuestionsSchema.parse(row.questions);
  const answers = storedAnswersSchema.parse(row.answers);
  const { id, status, skill, topic, difficulty, format, score } = row;
  return {
    id,
    status,
    skill,
    topic,
    difficulty,
    format,
    score,
    questionCount: questions.length,
    answeredCount: questions.filter((question) => answers[question.id]).length,
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
  };
};

const toQuiz = (row: QuizRow): PracticeQuiz => ({
  ...toSummary(row),
  questions: storedQuestionsSchema.parse(row.questions).map(toPublicQuestion),
  answers: storedAnswersSchema.parse(row.answers),
});

const findOwned = async (userId: string, id: string): Promise<QuizRow> => {
  const row = await prisma.practiceQuiz.findFirst({ where: { id, userId }, include: withSkill });
  if (!row) throw notFound();
  return row;
};

export const listQuizzes = async (userId: string): Promise<PracticeQuizSummary[]> =>
  (await prisma.practiceQuiz.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: MAX_LISTED, include: withSkill })).map(toSummary);

export const getQuiz = async (userId: string, id: string): Promise<PracticeQuiz> => toQuiz(await findOwned(userId, id));

const toStoredQuestions = ({ choice, written }: PracticeQuestions, skill: { id: string; name: string }, difficulty: TaskDifficulty): StoredQuestion[] => {
  const base = { skillId: skill.id, skillName: skill.name };
  return [
    ...choice.map(({ correct, wrong, ...question }) => ({
      ...base,
      ...question,
      type: "MULTIPLE_CHOICE" as const,
      ...shuffleOptions(correct, wrong),
      points: CHOICE_POINTS[difficulty],
    })),
    ...written.map((question) => ({ ...base, ...question, points: WRITTEN_POINTS })),
  ].map((question, index) => ({ ...question, id: `practice-${index + 1}` }));
};

const loadAskedPrompts = async (userId: string, skillId: string): Promise<string[]> => {
  const quizzes = await prisma.practiceQuiz.findMany({
    where: { userId, skillId },
    orderBy: { createdAt: "desc" },
    take: QUIZZES_NOT_REPEATED,
    select: { questions: true },
  });
  return quizzes.flatMap(({ questions }) => storedQuestionsSchema.parse(questions).map(({ prompt }) => prompt.slice(0, MAX_ASKED_LENGTH)));
};

export const createQuiz = async (userId: string, { skillId, topic, difficulty, format }: CreatePracticeInput): Promise<PracticeQuiz> => {
  const skill = await prisma.skill.findUnique({ where: { id: skillId }, include: { userSkills: { where: { userId } } } });
  if (!skill) {
    const message = "That skill is no longer available. Reload and choose again.";
    throw new AppError(400, "VALIDATION_ERROR", message, { skillId: [message] });
  }
  const [mistakes, alreadyAsked] = await Promise.all([loadRecentMistakes(userId), loadAskedPrompts(userId, skillId)]);
  const questions = await writePracticeQuiz({
    skill: skill.name,
    focus: topic,
    difficulty,
    format,
    level: skill.userSkills[0]?.assessedLevel ?? null,
    recentMistakes: mistakes.filter((mistake) => mistake.skillId === skillId).slice(0, MAX_MISTAKES_SENT).map((mistake) => mistake.topic),
    alreadyAsked,
  });
  return toQuiz(
    await prisma.practiceQuiz.create({
      data: { userId, skillId, topic, difficulty, format, questions: toStoredQuestions(questions, skill, difficulty) },
      include: withSkill,
    }),
  );
};

export const saveQuizAnswers = async (userId: string, id: string, answers: StoredAnswers): Promise<void> => {
  const row = await findOwned(userId, id);
  assertAnswersFit(storedQuestionsSchema.parse(row.questions), answers);
  // Merged in the database, so two overlapping saves cannot erase each other's answers.
  const updated = await prisma.$executeRaw`
    UPDATE practice_quizzes
    SET answers = answers || ${JSON.stringify(answers)}::jsonb, updated_at = now()
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND status = 'IN_PROGRESS'`;
  if (updated === 0) throw closed();
};

/** Practice results are history and advice. They never touch user_skills, because AI wrote the answer key. */
export const submitQuiz = async (userId: string, id: string, skipWritten: boolean): Promise<void> => {
  const row = await findOwned(userId, id);
  if (row.status !== "IN_PROGRESS") throw closed();
  const questions = storedQuestionsSchema.parse(row.questions);
  const answers = storedAnswersSchema.parse(row.answers);
  const grading = gradeAll(questions, answers, skipWritten ? new Map<string, Grade>() : await gradeWrittenAnswers(questions, answers));
  const [result] = scoreSkills(questions, grading, new Set());

  // Matching on updatedAt rejects a second submission, and answers saved during grading.
  const { count } = await prisma.practiceQuiz.updateMany({
    where: { id, userId, status: "IN_PROGRESS", updatedAt: row.updatedAt },
    data: { status: "SUBMITTED", grading, score: result?.score ?? null, submittedAt: new Date() },
  });
  if (count === 0) throw new AppError(409, "PRACTICE_CLOSED", "This quiz changed while it was being graded. Reload the page.");
};

export const getQuizResults = async (userId: string, id: string): Promise<PracticeResults> => {
  const row = await findOwned(userId, id);
  if (row.status !== "SUBMITTED") throw new AppError(409, "PRACTICE_IN_PROGRESS", "Submit this quiz to see its results.");
  const questions = storedQuestionsSchema.parse(row.questions);
  const grading = storedGradingSchema.parse(row.grading);
  const weak = questions.filter(({ id: questionId }) => (grading[questionId]?.earned ?? 1) < MISTAKE_SHARE);
  return {
    quiz: toSummary(row),
    questions: reviewQuestions(questions, storedAnswersSchema.parse(row.answers), grading),
    revise: [...new Set(weak.map(({ topic, prompt }) => topic ?? prompt))],
  };
};

export const deleteQuiz = async (userId: string, id: string): Promise<void> => {
  const { count } = await prisma.practiceQuiz.deleteMany({ where: { id, userId, status: "IN_PROGRESS" } });
  if (count > 0) return;
  await findOwned(userId, id);
  throw closed();
};

/** Compares one answer with a rubric, without saving anything. */
export const evaluateAnswer = async ({ question, code, rubric, answer }: EvaluateInput): Promise<EvaluationResponse["evaluation"]> => {
  const grade = (await gradeAnswers([{ id: "answer", prompt: question, code, rubric, answer }])).get("answer");
  if (!grade) throw new AppError(502, "AI_UNAVAILABLE", "The AI service didn't grade that answer. Try again.");
  return { ...grade, score: Math.round((grade.conceptsMet.length / rubric.length) * 100) };
};
