import { prisma } from "../../lib/prisma";
import { storedGradingSchema, storedQuestionsSchema } from "../assessment/stored-assessment";

/** Below this share of the points, a question counts as a mistake. */
export const MISTAKE_SHARE = 0.6;
const RECORDS_READ = 5;
const MAX_PROMPT_LENGTH = 140;

export type Mistake = { skillId: string; skillName: string; topic: string };

type Graded = { questions: unknown; grading: unknown; submittedAt: Date | null };

const findMistakes = ({ questions, grading }: Graded): Mistake[] => {
  const results = storedGradingSchema.parse(grading);
  return storedQuestionsSchema.parse(questions).flatMap(({ id, skillId, skillName, topic, prompt }) => {
    const result = results[id];
    if (!result || result.earned === null || result.earned >= MISTAKE_SHARE) return [];
    const [missed] = result.conceptsMissed;
    return [{ skillId, skillName, topic: topic ?? missed ?? prompt.slice(0, MAX_PROMPT_LENGTH) }];
  });
};

/** What went wrong lately in assessments and practice, newest first. */
export const loadRecentMistakes = async (userId: string): Promise<Mistake[]> => {
  const args = {
    where: { userId, status: "SUBMITTED" },
    orderBy: { submittedAt: "desc" },
    take: RECORDS_READ,
    select: { questions: true, grading: true, submittedAt: true },
  } as const;
  const [assessments, quizzes] = await Promise.all([prisma.assessment.findMany(args), prisma.practiceQuiz.findMany(args)]);
  return [...assessments, ...quizzes]
    .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0))
    .flatMap(findMistakes);
};
