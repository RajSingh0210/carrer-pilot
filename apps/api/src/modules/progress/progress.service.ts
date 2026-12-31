import type { ProgressDashboard, ProgressHistory, SkillProgress } from "@careerpilot/shared-types";
import { addDays, fromIsoDate, mondayOf, toIsoDate } from "../../lib/dates";
import { prisma } from "../../lib/prisma";
import { getMySkills } from "../skills/skills.service";
import { countRoadmapTasks, type RoadmapProgress } from "./snapshot";
import { calculateStreak } from "./streak";

const HISTORY_DAYS = 30;
const HISTORY_WEEKS = 12;
/** Shorter than this is a misclick, not a day of study. */
const MIN_ACTIVE_DAY_SECONDS = 60;

const loadSecondsByDate = async (userId: string): Promise<Map<string, number>> => {
  const groups = await prisma.studySession.groupBy({ by: ["studyDate"], where: { userId }, _sum: { activeSeconds: true } });
  return new Map(groups.map((group) => [toIsoDate(group.studyDate), group._sum.activeSeconds ?? 0]));
};

/** Copies of a task in several roadmap versions count once. */
const loadTasksDoneByDate = async (userId: string): Promise<Map<string, number>> => {
  const rows = await prisma.$queryRaw<{ completed_on: Date; count: number }[]>`
    SELECT task.completed_on, count(DISTINCT task.tracking_id)::int AS count
    FROM daily_tasks task
    JOIN study_weeks week ON week.id = task.week_id
    JOIN study_plans plan ON plan.id = week.plan_id
    WHERE plan.user_id = ${userId}::uuid AND task.status = 'DONE'
    GROUP BY task.completed_on`;
  return new Map(rows.map((row) => [toIsoDate(row.completed_on), row.count]));
};

const toPercent = ({ tasksDone, tasksTotal }: RoadmapProgress): number => Math.round((tasksDone / tasksTotal) * 100);

const sumValues = (values: Map<string, number>, from = "", to = "9999"): number =>
  [...values].reduce((sum, [date, value]) => (date >= from && date <= to ? sum + value : sum), 0);

const loadPlannedMinutes = async (userId: string, from: string, to: string): Promise<number> => {
  const { _sum } = await prisma.dailyTask.aggregate({
    where: { week: { plan: { userId, status: "ACTIVE" } }, scheduledFor: { gte: fromIsoDate(from), lte: fromIsoDate(to) } },
    _sum: { estimatedMinutes: true },
  });
  return _sum.estimatedMinutes ?? 0;
};

const loadDayOff = async (userId: string): Promise<number | null> => {
  const profile = await prisma.careerProfile.findUnique({ where: { userId }, select: { lightDayMode: true, lightWeekday: true } });
  return profile?.lightDayMode === "OFF" ? profile.lightWeekday : null;
};

const loadMilestone = async (userId: string, today: string): Promise<ProgressDashboard["milestone"]> => {
  const week = await prisma.studyWeek.findFirst({
    where: { plan: { userId, status: "ACTIVE" }, endDate: { gte: fromIsoDate(today) } },
    orderBy: { number: "asc" },
  });
  return week && { planId: week.planId, weekNumber: week.number, date: toIsoDate(week.endDate), text: week.milestone };
};

export const getDashboard = async (userId: string, today: string): Promise<ProgressDashboard> => {
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const [seconds, tasksDone, todayPlannedMinutes, weekPlannedMinutes, weekPlannedToDateMinutes, dayOff, roadmap, milestone] = await Promise.all([
    loadSecondsByDate(userId),
    loadTasksDoneByDate(userId),
    loadPlannedMinutes(userId, today, today),
    loadPlannedMinutes(userId, monday, sunday),
    loadPlannedMinutes(userId, monday, today),
    loadDayOff(userId),
    countRoadmapTasks(prisma, userId),
    loadMilestone(userId, today),
  ]);
  const studied = [...seconds].flatMap(([date, value]) => (value >= MIN_ACTIVE_DAY_SECONDS ? [date] : []));
  return {
    todaySeconds: seconds.get(today) ?? 0,
    todayPlannedMinutes,
    weekSeconds: sumValues(seconds, monday, sunday),
    weekPlannedMinutes,
    weekPlannedToDateMinutes,
    streakDays: calculateStreak(new Set([...studied, ...tasksDone.keys()]), today, dayOff),
    roadmap,
    milestone,
  };
};

export const getHistory = async (userId: string, today: string): Promise<ProgressHistory> => {
  const firstDay = addDays(today, 1 - HISTORY_DAYS);
  const firstMonday = addDays(mondayOf(today), -7 * (HISTORY_WEEKS - 1));
  const [seconds, tasksDone, roadmap, snapshots] = await Promise.all([
    loadSecondsByDate(userId),
    loadTasksDoneByDate(userId),
    countRoadmapTasks(prisma, userId),
    prisma.progressSnapshot.findMany({ where: { userId }, orderBy: { date: "asc" } }),
  ]);
  const completions = snapshots.map((row) => ({ date: toIsoDate(row.date), percent: toPercent(row) }));
  // Snapshots follow task changes. Today is counted now, because a rebuilt roadmap changes it too.
  if (roadmap) completions.push({ date: today, percent: toPercent(roadmap) });

  return {
    totalSeconds: sumValues(seconds),
    totalTasksDone: sumValues(tasksDone),
    days: Array.from({ length: HISTORY_DAYS }, (_, index) => {
      const date = addDays(firstDay, index);
      return {
        date,
        seconds: seconds.get(date) ?? 0,
        tasksDone: tasksDone.get(date) ?? 0,
        // A day without changes keeps the completion of the day before.
        completion: completions.findLast((entry) => entry.date <= date)?.percent ?? null,
      };
    }),
    weeks: Array.from({ length: HISTORY_WEEKS }, (_, index) => {
      const startDate = addDays(firstMonday, index * 7);
      const endDate = addDays(startDate, 6);
      return { startDate, seconds: sumValues(seconds, startDate, endDate), tasksDone: sumValues(tasksDone, startDate, endDate) };
    }),
  };
};

export const getSkillProgress = async (userId: string): Promise<SkillProgress[]> => {
  const [{ skills }, results, sessions] = await Promise.all([
    getMySkills(userId),
    prisma.assessmentResult.findMany({
      where: { assessment: { userId } },
      orderBy: { createdAt: "asc" },
      select: { skillId: true, score: true, createdAt: true },
    }),
    prisma.studySession.findMany({ where: { userId, taskId: { not: null } }, select: { activeSeconds: true, task: { select: { skillSlugs: true } } } }),
  ]);
  const resultsBySkill = Map.groupBy(results, (result) => result.skillId);
  const secondsBySlug = new Map<string, number>();
  for (const { activeSeconds, task } of sessions) {
    // Time on a task about several skills cannot be divided honestly, so it is left out.
    const [slug, ...others] = task?.skillSlugs ?? [];
    if (slug && others.length === 0) secondsBySlug.set(slug, (secondsBySlug.get(slug) ?? 0) + activeSeconds);
  }
  return skills.map(({ id, slug, name, category, assessedLevel, confidence, requiredLevel, gap }) => ({
    skillId: id,
    name,
    category,
    level: assessedLevel,
    confidence,
    requiredLevel,
    gap,
    scores: (resultsBySkill.get(id) ?? []).map(({ createdAt, score }) => ({ date: createdAt.toISOString(), score })),
    studySeconds: secondsBySlug.get(slug) ?? 0,
  }));
};
