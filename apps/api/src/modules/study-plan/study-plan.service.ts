import type {
  ActiveStudyPlanResponse,
  SkillFocus,
  StudyModule,
  StudyPlan,
  StudyPlanPreview,
  StudyPlanSummary,
  StudyWeekResponse,
  StudyWeekSummary,
} from "@careerpilot/shared-types";
import type { RevisePlanInput } from "@careerpilot/validation";
import { Prisma } from "../../generated/prisma/client";
import { getAiProvider } from "../../ai";
import { toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { toDailyTasks } from "../tasks/task-view";
import { copyPlanForRewrite, savePlanDraft } from "./create-version";
import { draftPlan } from "./draft-plan";
import { planInputsSchema } from "./plan-inputs";
import { skillNameOf } from "./task-text";

const UNFINISHED = { in: ["GENERATING", "PAUSED"] } satisfies Prisma.EnumStudyPlanStatusFilter;

const notFound = () => new AppError(404, "NOT_FOUND", "That roadmap doesn't exist.");
const alreadyInProgress = () =>
  new AppError(409, "PLAN_IN_PROGRESS", "A roadmap is already being written. Wait for it to finish, or discard it first.");

const summaryInclude = { weeks: { select: { writtenAt: true } } } satisfies Prisma.StudyPlanInclude;
type PlanWithProgress = Prisma.StudyPlanGetPayload<{ include: typeof summaryInclude }>;

const toSummary = (plan: PlanWithProgress): StudyPlanSummary => ({
  id: plan.id,
  version: plan.version,
  status: plan.status,
  reason: plan.reason,
  startDate: toIsoDate(plan.startDate),
  endDate: toIsoDate(plan.endDate),
  weekCount: plan.weeks.length,
  writtenWeekCount: plan.weeks.filter((week) => week.writtenAt).length,
  pauseReason: plan.pauseReason,
  createdAt: plan.createdAt.toISOString(),
  activatedAt: plan.activatedAt?.toISOString() ?? null,
});

const weekTasks = {
  orderBy: [{ scheduledFor: "asc" }, { position: "asc" }],
} satisfies Prisma.StudyWeek$tasksArgs;
type WeekWithTasks = Prisma.StudyWeekGetPayload<{ include: { tasks: typeof weekTasks } }>;

const toWeekSummary = ({ number, startDate, endDate, milestone, writtenAt, tasks }: WeekWithTasks): StudyWeekSummary => ({
  number,
  startDate: toIsoDate(startDate),
  endDate: toIsoDate(endDate),
  milestone: writtenAt ? milestone : null,
  taskCount: tasks.length,
  doneTaskCount: tasks.filter((task) => task.status === "DONE").length,
  plannedMinutes: tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0),
  skillNames: [
    ...new Set(tasks.filter((task) => task.kind === "LEARN" || task.kind === "PRACTICE").flatMap((task) => task.skillSlugs)),
  ].map(skillNameOf),
});

const loadPlan = async (where: Prisma.StudyPlanWhereInput): Promise<StudyPlan | null> => {
  const plan = await prisma.studyPlan.findFirst({
    where,
    include: { weeks: { orderBy: { number: "asc" }, include: { tasks: weekTasks } } },
  });
  if (!plan) return null;
  const { targetTitle, instructions, priorities } = planInputsSchema.parse(plan.inputs);
  return { ...toSummary(plan), targetTitle, instructions, priorities, weeks: plan.weeks.map(toWeekSummary) };
};

export const getPlan = async (userId: string, id: string): Promise<StudyPlan> => {
  const plan = await loadPlan({ id, userId });
  if (!plan) throw notFound();
  return plan;
};

export const listPlans = async (userId: string): Promise<StudyPlanSummary[]> =>
  (await prisma.studyPlan.findMany({ where: { userId }, orderBy: { version: "desc" }, include: summaryInclude })).map(toSummary);

export const getActivePlan = async (userId: string): Promise<ActiveStudyPlanResponse> => {
  const [active, unfinished] = await Promise.all([
    loadPlan({ userId, status: "ACTIVE" }),
    prisma.studyPlan.findFirst({ where: { userId, status: UNFINISHED }, include: summaryInclude }),
  ]);
  return { active, unfinished: unfinished && toSummary(unfinished) };
};

export const getModules = async (userId: string, planId: string): Promise<StudyModule[]> => {
  const plan = await prisma.studyPlan.findFirst({
    where: { id: planId, userId },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: { skill: { select: { name: true } }, tasks: { select: { estimatedMinutes: true, week: { select: { number: true } } } } },
      },
    },
  });
  if (!plan) throw notFound();
  return plan.modules.map(({ id, kind, title, skill, objectives, completionCriteria, tasks }) => ({
    id,
    kind,
    title,
    skillName: skill?.name ?? null,
    objectives,
    completionCriteria,
    weekNumbers: [...new Set(tasks.map((task) => task.week.number))].sort((a, b) => a - b),
    plannedMinutes: tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0),
  }));
};

export const getWeek = async (userId: string, planId: string, number: number): Promise<StudyWeekResponse["week"]> => {
  const week = await prisma.studyWeek.findFirst({
    where: { number, plan: { id: planId, userId } },
    include: { tasks: weekTasks, plan: { select: { inputs: true } } },
  });
  if (!week) throw new AppError(404, "NOT_FOUND", "That week isn't part of this roadmap.");
  return {
    ...toWeekSummary(week),
    tasks: await toDailyTasks(week.tasks, planInputsSchema.parse(week.plan.inputs).priorities),
  };
};

export const previewPlan = async (userId: string, today: string): Promise<StudyPlanPreview> => {
  const { startDate, endDate, schedule, inputs } = await draftPlan(userId, { today });
  const tasks = schedule.weeks.flatMap((week) => week.tasks);
  return {
    startDate,
    endDate,
    weekCount: schedule.weeks.length,
    plannedMinutes: tasks.reduce((sum, task) => sum + task.minutes, 0),
    priorities: inputs.priorities,
  };
};

/** The database allows one unfinished plan per user, so a second request loses even in a race. */
const refuseSecondDraft = (error: unknown): never => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw alreadyInProgress();
  throw error;
};

const assertCanStart = async (userId: string): Promise<void> => {
  getAiProvider();
  if (await prisma.studyPlan.findFirst({ where: { userId, status: UNFINISHED }, select: { id: true } })) throw alreadyInProgress();
};

const summarise = async (id: string): Promise<StudyPlanSummary> =>
  toSummary(await prisma.studyPlan.findUniqueOrThrow({ where: { id }, include: summaryInclude }));

export const generatePlan = async (userId: string, today: string): Promise<StudyPlanSummary> => {
  const draft = await draftPlan(userId, { today });
  await assertCanStart(userId);
  if (await prisma.studyPlan.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true } })) {
    throw new AppError(409, "PLAN_CLOSED", "You already have a roadmap. Change it instead of starting again.");
  }
  return summarise(await savePlanDraft(userId, draft, "First roadmap").catch(refuseSecondDraft));
};

/** Every change creates a new version. The current roadmap stays active until the new one is written. */
export const revisePlan = async (userId: string, planId: string, input: RevisePlanInput): Promise<StudyPlanSummary> => {
  const plan = await prisma.studyPlan.findFirst({ where: { id: planId, userId }, select: { status: true } });
  if (!plan) throw notFound();
  if (plan.status !== "ACTIVE") throw new AppError(409, "PLAN_CLOSED", "Only your current roadmap can be changed.");

  if (input.type === "REWRITE_WEEK") {
    await assertCanStart(userId);
    return summarise(await copyPlanForRewrite(planId, input.weekNumber, input.instructions).catch(refuseSecondDraft));
  }
  const focusBySkillId = new Map<string, SkillFocus>(input.focus.map(({ skillId, focus }) => [skillId, focus]));
  const draft = await draftPlan(userId, { today: input.today, instructions: input.instructions, focusBySkillId });
  await assertCanStart(userId);
  return summarise(await savePlanDraft(userId, draft, "Rebuilt from your current profile").catch(refuseSecondDraft));
};

export const resumePlan = async (userId: string, id: string): Promise<StudyPlanSummary> => {
  getAiProvider();
  const { count } = await prisma.studyPlan.updateMany({
    where: { id, userId, status: "PAUSED" },
    data: { status: "GENERATING", pauseReason: null },
  });
  if (count === 0) await refuseUnlessOwned(userId, id, "This roadmap isn't paused.");
  return summarise(id);
};

/** Deletes a roadmap that was never finished. Finished versions are kept as history. */
export const discardPlan = async (userId: string, id: string): Promise<void> => {
  const { count } = await prisma.studyPlan.deleteMany({ where: { id, userId, status: UNFINISHED } });
  if (count === 0) await refuseUnlessOwned(userId, id, "This roadmap is finished, so it can't be discarded.");
};

const refuseUnlessOwned = async (userId: string, id: string, message: string): Promise<never> => {
  const plan = await prisma.studyPlan.findFirst({ where: { id, userId }, select: { id: true } });
  throw plan ? new AppError(409, "PLAN_CLOSED", message) : notFound();
};
