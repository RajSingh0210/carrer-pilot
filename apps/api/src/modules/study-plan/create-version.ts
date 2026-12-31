import type { Prisma } from "../../generated/prisma/client";
import { fromIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { PlanDraft } from "./draft-plan";
import { initialTaskText, isWritable } from "./task-text";

const nextVersion = async (tx: Prisma.TransactionClient, userId: string): Promise<number> => {
  const { _max } = await tx.studyPlan.aggregate({ where: { userId }, _max: { version: true } });
  return (_max.version ?? 0) + 1;
};

const idFrom = <Key>(ids: Map<Key, string>, key: Key): string => {
  const id = ids.get(key);
  if (!id) throw new Error("Roadmap row was not created");
  return id;
};

/** Saves the whole schedule at once. The AI then fills in the text, one week at a time. */
export const savePlanDraft = (userId: string, { startDate, endDate, inputs, schedule }: PlanDraft, reason: string): Promise<string> =>
  prisma.$transaction(async (tx) => {
    const { id: planId } = await tx.studyPlan.create({
      data: { userId, version: await nextVersion(tx, userId), reason, startDate: fromIsoDate(startDate), endDate: fromIsoDate(endDate), inputs },
    });
    const usedModules = new Set(schedule.weeks.flatMap((week) => week.tasks.map((task) => task.moduleIndex)));
    const skillIds = new Map(inputs.priorities.map(({ slug, skillId }) => [slug, skillId]));
    const modules = await tx.studyModule.createManyAndReturn({
      data: schedule.modules.flatMap(({ kind, skillSlug, title }, position) =>
        usedModules.has(position) ? [{ planId, kind, title, position, skillId: skillSlug === null ? null : idFrom(skillIds, skillSlug) }] : [],
      ),
    });
    const weeks = await tx.studyWeek.createManyAndReturn({
      data: schedule.weeks.map((week) => ({ planId, number: week.number, startDate: fromIsoDate(week.startDate), endDate: fromIsoDate(week.endDate) })),
    });
    const moduleIds = new Map(modules.map((module) => [module.position, module.id]));
    const weekIds = new Map(weeks.map((week) => [week.number, week.id]));
    await tx.dailyTask.createMany({
      data: schedule.weeks.flatMap((week) =>
        week.tasks.map((task) => ({
          weekId: idFrom(weekIds, week.number),
          moduleId: task.moduleIndex === null ? null : idFrom(moduleIds, task.moduleIndex),
          scheduledFor: fromIsoDate(task.date),
          position: task.position,
          kind: task.kind,
          estimatedMinutes: task.minutes,
          skillSlugs: task.skillSlugs,
          ...initialTaskText(task.kind, task.skillSlugs),
        })),
      ),
    });
    return planId;
  });

const withContent = { modules: true, weeks: { include: { tasks: true } } } satisfies Prisma.StudyPlanInclude;
type PlanWithContent = Prisma.StudyPlanGetPayload<{ include: typeof withContent }>;
export type SourceTask = PlanWithContent["weeks"][number]["tasks"][number];
/** `weekId` and `moduleId` are those of the source plan. */
export type CopiedTask = Omit<Prisma.DailyTaskCreateManyInput, "id">;

export const loadPlanContent = (tx: Prisma.TransactionClient, planId: string): Promise<PlanWithContent> =>
  tx.studyPlan.findUniqueOrThrow({ where: { id: planId }, include: withContent });

type CopyOptions = {
  plan: Pick<Prisma.StudyPlanUncheckedCreateInput, "reason"> & Partial<Pick<Prisma.StudyPlanUncheckedCreateInput, "inputs" | "status" | "activatedAt">>;
  /** The week the AI has to write again. */
  rewrite?: { weekNumber: number; instructions: string };
  tasks: CopiedTask[];
};

/** Creates the next version with the source's modules and weeks, and the given tasks. */
export const insertCopy = async (tx: Prisma.TransactionClient, source: PlanWithContent, { plan, rewrite, tasks }: CopyOptions): Promise<string> => {
  const { userId, startDate, endDate, inputs } = source;
  const copy = await tx.studyPlan.create({
    data: { userId, version: await nextVersion(tx, userId), startDate, endDate, inputs: inputs ?? {}, ...plan },
  });
  const modules = await tx.studyModule.createManyAndReturn({
    data: source.modules.map(({ id: _id, ...module }) => ({ ...module, planId: copy.id })),
  });
  const weeks = await tx.studyWeek.createManyAndReturn({
    data: source.weeks.map(({ id: _id, tasks: _tasks, ...week }) => ({
      ...week,
      planId: copy.id,
      ...(week.number === rewrite?.weekNumber && { writtenAt: null, instructions: rewrite.instructions }),
    })),
  });
  const moduleIdByPosition = new Map(modules.map((module) => [module.position, module.id]));
  const newModuleIds = new Map(source.modules.map((module) => [module.id, idFrom(moduleIdByPosition, module.position)]));
  const weekIdByNumber = new Map(weeks.map((week) => [week.number, week.id]));
  const newWeekIds = new Map(source.weeks.map((week) => [week.id, idFrom(weekIdByNumber, week.number)]));
  await tx.dailyTask.createMany({
    data: tasks.map((task) => ({ ...task, weekId: idFrom(newWeekIds, task.weekId), moduleId: task.moduleId ? idFrom(newModuleIds, task.moduleId) : null })),
  });
  return copy.id;
};

export const withoutId = ({ id: _id, ...task }: SourceTask): CopiedTask => task;

/** Copies a finished plan into a new version in which only one week still has to be written. */
export const copyPlanForRewrite = (planId: string, weekNumber: number, instructions: string): Promise<string> =>
  prisma.$transaction(async (tx) => {
    const source = await loadPlanContent(tx, planId);
    const target = source.weeks.find((week) => week.number === weekNumber);
    if (!target) throw new AppError(404, "NOT_FOUND", "That week isn't part of this roadmap.");
    if (target.tasks.every((task) => !isWritable(task))) {
      throw new AppError(400, "VALIDATION_ERROR", "Everything in this week is finished or is revision, so there is nothing to rewrite.");
    }
    return insertCopy(tx, source, {
      plan: { reason: `Week ${weekNumber} rewritten` },
      rewrite: { weekNumber, instructions },
      tasks: source.weeks.flatMap((week) => week.tasks.map(withoutId)),
    });
  });
