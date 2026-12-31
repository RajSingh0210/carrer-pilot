import { prisma } from "../../lib/prisma";
import { addDays, daysBetween, fromIsoDate, toIsoDate } from "../../lib/dates";
import { loadRecentMistakes } from "../practice/recent-mistakes";
import { getMySkills } from "../skills/skills.service";
import { skillNameOf } from "../study-plan/task-text";

const MAX_SKILLS = 8;
const MAX_MISTAKES = 6;

export type MentorTask = { title: string; objective: string; instructions: string; completionCriteria: string; skillSlugs: string[] };

const describeTask = ({ title, objective, instructions, completionCriteria, skillSlugs }: MentorTask) => ({
  title,
  objective,
  instructions,
  completionCriteria,
  skills: skillSlugs.map(skillNameOf),
});

const loadWeek = async (userId: string, today: string) => {
  const date = fromIsoDate(today);
  return prisma.studyWeek.findFirst({
    where: { plan: { userId, status: "ACTIVE" }, startDate: { lte: date }, endDate: { gte: date } },
    select: {
      number: true,
      milestone: true,
      plan: { select: { _count: { select: { weeks: true } } } },
      tasks: { where: { scheduledFor: date }, orderBy: { position: "asc" } },
    },
  });
};

/** What the mentor may know. Never the user's name, email, salary or resume. */
export const loadBackground = async (userId: string, today: string, task: MentorTask | null) => {
  const [profile, { skills }, week, openSession, mistakes] = await Promise.all([
    prisma.careerProfile.findUnique({ where: { userId } }),
    getMySkills(userId),
    loadWeek(userId, today),
    prisma.studySession.findFirst({ where: { userId, status: { not: "FINISHED" } }, select: { task: true } }),
    loadRecentMistakes(userId),
  ]);
  const endDate = profile?.startDate && profile.durationDays ? addDays(toIsoDate(profile.startDate), profile.durationDays - 1) : null;
  const measured = skills.flatMap(({ name, assessedLevel, requiredLevel, gap }) =>
    assessedLevel === null ? [] : [{ name, level: assessedLevel, needed: requiredLevel, gap: gap ?? 0 }],
  );
  const currentTask = task ?? openSession?.task ?? week?.tasks.find((entry) => entry.status === "TODO") ?? null;

  return {
    targetJob: profile?.targetTitle ?? null,
    currentRole: profile?.currentRole ?? null,
    yearsExperience: profile?.yearsExperience?.toNumber() ?? null,
    daysLeft: endDate && Math.max(0, daysBetween(today, endDate) + 1),
    roadmap: week && { week: week.number, of: week.plan._count.weeks, milestone: week.milestone, today: week.tasks.map((entry) => entry.title) },
    currentTask: currentTask && describeTask(currentTask),
    skillLevels: "0 to 100, from assessments",
    weakAreas: measured
      .filter(({ gap }) => gap > 0)
      .sort((a, b) => b.gap - a.gap)
      .slice(0, MAX_SKILLS)
      .map(({ name, level, needed }) => ({ name, level, needed })),
    strongAreas: measured
      .filter(({ gap }) => gap === 0)
      .slice(0, MAX_SKILLS)
      .map(({ name, level }) => ({ name, level })),
    recentMistakes: mistakes.slice(0, MAX_MISTAKES).map(({ skillName, topic }) => `${skillName}: ${topic}`),
  };
};
