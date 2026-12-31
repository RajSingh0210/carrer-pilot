import type { AssessmentDetail, AssessmentResultsResponse, AssessmentSummary } from "@careerpilot/shared-types";
import type { CreateAssessmentInput, SubmitAssessmentInput } from "@careerpilot/validation";
import type { Grade } from "../../ai/grade-answers";
import { getAiProvider } from "../../ai";
import { Prisma, type Assessment } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { calculateGap } from "../skills/skill-gap";
import { buildQuestions } from "./build-questions";
import { isAssessable, QUESTION_BANK } from "./question-bank";
import { assertAnswersFit, gradeWrittenAnswers, reviewQuestions } from "./review-questions";
import { gradeAll, scoreSkills } from "./scoring";
import {
  storedAnswersSchema,
  storedGradingSchema,
  storedQuestionsSchema,
  toPublicQuestion,
  type StoredAnswers,
} from "./stored-assessment";

const UNIQUE_VIOLATION = "P2002";

const notFound = () => new AppError(404, "NOT_FOUND", "That assessment doesn't exist.");
const closed = () => new AppError(409, "ASSESSMENT_CLOSED", "This assessment is already finished.");

type AssessmentWithScores = Assessment & { results: { score: number }[] };

const toSummary = (row: AssessmentWithScores): AssessmentSummary => {
  const questions = storedQuestionsSchema.parse(row.questions);
  const answers = storedAnswersSchema.parse(row.answers);
  const total = row.results.reduce((sum, result) => sum + result.score, 0);
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    skillNames: [...new Set(questions.map((question) => question.skillName))],
    questionCount: questions.length,
    answeredCount: questions.filter((question) => answers[question.id]).length,
    averageScore: row.results.length > 0 ? Math.round(total / row.results.length) : null,
  };
};

const withScores = { results: { select: { score: true } } } as const;

export const listAssessments = async (userId: string): Promise<AssessmentSummary[]> => {
  const rows = await prisma.assessment.findMany({
    where: { userId, status: { not: "ABANDONED" } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: withScores,
  });
  return rows.map(toSummary);
};

const findOwned = async (userId: string, id: string): Promise<AssessmentWithScores> => {
  const row = await prisma.assessment.findFirst({ where: { id, userId }, include: withScores });
  if (!row) throw notFound();
  return row;
};

const toDetail = (row: AssessmentWithScores): AssessmentDetail => ({
  ...toSummary(row),
  questions: storedQuestionsSchema.parse(row.questions).map(toPublicQuestion),
  answers: storedAnswersSchema.parse(row.answers),
});

export const getAssessment = async (userId: string, id: string): Promise<AssessmentDetail> =>
  toDetail(await findOwned(userId, id));

export const createAssessment = async (
  userId: string,
  { skillIds, includeWritten }: CreateAssessmentInput,
): Promise<AssessmentDetail> => {
  // Fails now rather than after the user has written answers nothing can grade.
  if (includeWritten) getAiProvider();

  const skills = await prisma.skill.findMany({ where: { id: { in: skillIds } }, orderBy: { position: "asc" } });
  if (skills.length !== skillIds.length || !skills.every((skill) => isAssessable(skill.slug))) {
    const message = "One of those skills can't be assessed yet. Reload and choose again.";
    throw new AppError(400, "VALIDATION_ERROR", message, { skillIds: [message] });
  }

  try {
    const questions = buildQuestions(QUESTION_BANK, skills, includeWritten);
    return toDetail(await prisma.assessment.create({ data: { userId, questions }, include: withScores }));
  } catch (error) {
    // A partial unique index allows one unfinished assessment per user.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
      throw new AppError(409, "ASSESSMENT_IN_PROGRESS", "You already have an unfinished assessment. Finish or discard it first.");
    }
    throw error;
  }
};

export const saveAnswers = async (userId: string, id: string, answers: StoredAnswers): Promise<void> => {
  const row = await findOwned(userId, id);
  assertAnswersFit(storedQuestionsSchema.parse(row.questions), answers);

  // Merging inside the database keeps two overlapping saves from erasing each other's answers.
  const updated = await prisma.$executeRaw`
    UPDATE assessments
    SET answers = answers || ${JSON.stringify(answers)}::jsonb, updated_at = now()
    WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND status = 'IN_PROGRESS'`;
  if (updated === 0) throw closed();
};

export const abandonAssessment = async (userId: string, id: string): Promise<void> => {
  await findOwned(userId, id);
  const { count } = await prisma.assessment.updateMany({
    where: { id, userId, status: "IN_PROGRESS" },
    data: { status: "ABANDONED" },
  });
  if (count === 0) throw closed();
};

const findSeenQuestionIds = async (userId: string): Promise<Set<string>> => {
  const finished = await prisma.assessment.findMany({ where: { userId, status: "SUBMITTED" }, select: { questions: true } });
  return new Set(finished.flatMap((row) => storedQuestionsSchema.parse(row.questions).map((question) => question.id)));
};

/**
 * AI grading happens before anything is written. If it fails, the assessment stays open with its
 * answers, and the user can retry or submit with `skipWritten`.
 */
export const submitAssessment = async (userId: string, id: string, { skipWritten }: SubmitAssessmentInput): Promise<void> => {
  const row = await findOwned(userId, id);
  if (row.status !== "IN_PROGRESS") throw closed();

  const questions = storedQuestionsSchema.parse(row.questions);
  const answers = storedAnswersSchema.parse(row.answers);
  const [aiGrades, seenQuestionIds] = await Promise.all([
    skipWritten ? new Map<string, Grade>() : gradeWrittenAnswers(questions, answers),
    findSeenQuestionIds(userId),
  ]);
  const grading = gradeAll(questions, answers, aiGrades);
  const scores = scoreSkills(questions, grading, seenQuestionIds);
  const submittedAt = new Date();

  await prisma.$transaction(async (tx) => {
    // Only one submission can move the row out of IN_PROGRESS, so a double click cannot score twice.
    // Matching on updatedAt rejects answers saved after they were read for grading.
    const { count } = await tx.assessment.updateMany({
      where: { id, userId, status: "IN_PROGRESS", updatedAt: row.updatedAt },
      data: { status: "SUBMITTED", grading, submittedAt },
    });
    if (count === 0) throw new AppError(409, "ASSESSMENT_CLOSED", "This assessment changed while it was being graded. Reload the page.");

    await tx.assessmentResult.createMany({ data: scores.map((score) => ({ ...score, assessmentId: id })) });
    for (const { skillId, score, confidence } of scores) {
      const current = { assessedLevel: score, confidence, lastAssessedAt: submittedAt };
      await tx.userSkill.upsert({
        where: { userId_skillId: { userId, skillId } },
        create: { userId, skillId, ...current },
        update: current,
      });
    }
  });
};

export const getResults = async (userId: string, id: string): Promise<AssessmentResultsResponse> => {
  const row = await findOwned(userId, id);
  if (row.status !== "SUBMITTED" || !row.submittedAt) {
    throw new AppError(409, "ASSESSMENT_IN_PROGRESS", "Submit this assessment to see its results.");
  }

  const [results, profile, earlierResults] = await Promise.all([
    prisma.assessmentResult.findMany({
      where: { assessmentId: id },
      include: { skill: true },
      orderBy: { skill: { position: "asc" } },
    }),
    prisma.careerProfile.findUnique({ where: { userId }, include: { targetRole: { include: { skills: true } } } }),
    prisma.assessmentResult.findMany({
      where: { assessment: { userId, submittedAt: { lt: row.submittedAt } } },
      orderBy: { assessment: { submittedAt: "asc" } },
      select: { skillId: true, score: true },
    }),
  ]);
  const requiredLevels = new Map(profile?.targetRole?.skills.map((entry) => [entry.skillId, entry.requiredLevel]));
  // Ascending order means the most recent earlier score wins.
  const previousScores = new Map(earlierResults.map((result) => [result.skillId, result.score]));

  const answers = storedAnswersSchema.parse(row.answers);
  const grading = storedGradingSchema.parse(row.grading);

  return {
    assessment: toSummary(row),
    skills: results.map(({ skill, skillId, score, confidence, gradedBy, questionsGraded }) => {
      const requiredLevel = requiredLevels.get(skillId) ?? null;
      return {
        skillId,
        name: skill.name,
        category: skill.category,
        score,
        previousScore: previousScores.get(skillId) ?? null,
        requiredLevel,
        gap: calculateGap(score, requiredLevel),
        confidence,
        gradedBy,
        questionsGraded,
      };
    }),
    questions: reviewQuestions(storedQuestionsSchema.parse(row.questions), answers, grading),
  };
};
