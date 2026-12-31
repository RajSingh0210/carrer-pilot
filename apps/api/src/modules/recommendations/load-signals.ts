import { prisma } from "../../lib/prisma";
import { addDays, dateIn, fromIsoDate, toIsoDate } from "../../lib/dates";
import { isAssessable } from "../assessment/question-bank";
import { loadRecentMistakes } from "../practice/recent-mistakes";
import { matchSkillKeywords } from "../resume/match-keywords";
import { planInputsSchema } from "../study-plan/plan-inputs";
import { rankTask } from "../tasks/task-view";
import type { PlanSignals, Signals, SkillEvidence } from "./rules";

const RESULTS_READ = 100;
const CHECKIN_DAYS = 7;
const LOW_CONFIDENCE = 2;
const MISTAKES_SHOWN = 3;

const loadPlan = async (userId: string): Promise<PlanSignals | null> => {
  const [plan, unfinished] = await Promise.all([
    prisma.studyPlan.findFirst({
      where: { userId, status: "ACTIVE" },
      include: { weeks: { orderBy: { number: "asc" }, include: { tasks: { orderBy: [{ scheduledFor: "asc" }, { position: "asc" }] } } } },
    }),
    prisma.studyPlan.findFirst({ where: { userId, status: { in: ["GENERATING", "PAUSED"] } }, select: { id: true } }),
  ]);
  // A version that is being written will replace this one, so advice about this one would be lost.
  if (!plan || unfinished) return null;

  const { priorities, dailyMinutesMax, lightWeekday, lightDayMode } = planInputsSchema.parse(plan.inputs);
  const rows = plan.weeks.flatMap((week) => week.tasks.map((task) => ({ ...task, weekNumber: week.number })));
  const sessions = await prisma.studySession.findMany({
    where: { userId, task: { trackingId: { in: rows.map((row) => row.trackingId) } } },
    select: { activeSeconds: true, task: { select: { trackingId: true } } },
  });
  const secondsByTask = new Map<string, number>();
  for (const { task, activeSeconds } of sessions) {
    if (task) secondsByTask.set(task.trackingId, (secondsByTask.get(task.trackingId) ?? 0) + activeSeconds);
  }
  return {
    id: plan.id,
    startDate: toIsoDate(plan.startDate),
    endDate: toIsoDate(plan.endDate),
    dailyMinutesMax,
    lightWeekday,
    lightDayMode,
    plannedLevels: new Map(priorities.map(({ slug, level }) => [slug, level])),
    tasks: rows.map((row) => ({
      trackingId: row.trackingId,
      weekNumber: row.weekNumber,
      date: toIsoDate(row.scheduledFor),
      position: row.position,
      kind: row.kind,
      minutes: row.estimatedMinutes,
      skillSlugs: row.skillSlugs,
      title: row.title,
      status: row.status,
      priority: rankTask(row, priorities),
      completedOn: row.completedOn && toIsoDate(row.completedOn),
      actualSeconds: secondsByTask.get(row.trackingId) ?? 0,
    })),
  };
};

const loadSkills = async (userId: string, timeZone: string, today: string): Promise<SkillEvidence[]> => {
  const newest = { orderBy: { submittedAt: "desc" }, take: RESULTS_READ } as const;
  const [skills, results, quizzes, checkins, mistakes] = await Promise.all([
    prisma.skill.findMany({ orderBy: { position: "asc" }, include: { userSkills: { where: { userId } } } }),
    prisma.assessmentResult.findMany({
      where: { assessment: { userId } },
      orderBy: { createdAt: "desc" },
      take: RESULTS_READ,
      select: { id: true, skillId: true, score: true, createdAt: true },
    }),
    prisma.practiceQuiz.findMany({
      ...newest,
      where: { userId, status: "SUBMITTED", score: { not: null } },
      select: { id: true, skillId: true, score: true, submittedAt: true },
    }),
    prisma.dailyCheckin.findMany({
      where: { userId, date: { gt: fromIsoDate(addDays(today, -CHECKIN_DAYS)) }, OR: [{ needsRevision: true }, { confidence: { lte: LOW_CONFIDENCE } }] },
      orderBy: { date: "desc" },
    }),
    loadRecentMistakes(userId),
  ]);
  const scores = [
    ...results.map(({ createdAt, ...result }) => ({ ...result, source: "Assessment" as const, at: createdAt })),
    ...quizzes.flatMap(({ submittedAt, score, ...quiz }) => (submittedAt && score !== null ? [{ ...quiz, score, source: "Practice" as const, at: submittedAt }] : [])),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const struggles = checkins.map(({ date, difficult }) => ({ date: toIsoDate(date), slugs: new Set(matchSkillKeywords(difficult).map(({ slug }) => slug)) }));

  return skills.map(({ id, slug, name, userSkills: [mine] }) => ({
    slug,
    name,
    isAssessable: isAssessable(slug),
    assessedLevel: mine?.assessedLevel ?? null,
    lastAssessedOn: mine?.lastAssessedAt ? dateIn(timeZone, mine.lastAssessedAt) : null,
    scores: scores.filter(({ skillId }) => skillId === id).map(({ id: resultId, source, score, at }) => ({ id: resultId, source, score, date: dateIn(timeZone, at) })),
    struggledOn: struggles.filter(({ slugs }) => slugs.has(slug)).map(({ date }) => date),
    recentMistakes: [...new Set(mistakes.filter(({ skillId }) => skillId === id).map(({ topic }) => topic))].slice(0, MISTAKES_SHOWN),
  }));
};

export const loadSignals = async (userId: string, timeZone: string, today: string): Promise<Signals> => {
  const [plan, skills] = await Promise.all([loadPlan(userId), loadSkills(userId, timeZone, today)]);
  return { today, plan, skills };
};
