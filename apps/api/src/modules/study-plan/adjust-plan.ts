import type { Prisma } from "../../generated/prisma/client";
import { fromIsoDate, toIsoDate } from "../../lib/dates";
import type { AddedTask, PlanChange } from "../recommendations/plan-changes";
import { insertCopy, loadPlanContent, withoutId, type CopiedTask, type SourceTask } from "./create-version";
import { planInputsSchema, type PlanInputs } from "./plan-inputs";
import { initialTaskText, skillNameOf } from "./task-text";

/** Text for a task that a recommendation adds. It needs no AI. */
export const extraTaskText = (kind: AddedTask["kind"], slug: string, mistakes: string[]) => {
  const name = skillNameOf(slug);
  const focus = mistakes.length > 0 ? ` Pay attention to: ${mistakes.join("; ")}.` : "";
  if (kind === "REVISION") {
    const text = initialTaskText("REVISION", [slug]);
    return { ...text, title: `Revise ${name} again`, instructions: `${text.instructions}${focus}`.slice(0, 2000) };
  }
  return {
    title: `Extra practice: ${name}`,
    objective: `Solve new ${name} problems without help.`,
    instructions: `Take a practice quiz in ${name}.${focus} Then explain each wrong answer to yourself, and ask the mentor about anything that is still unclear.`.slice(0, 2000),
    completionCriteria: "You score at least 60, or can explain every mistake.",
  };
};

type Placed = { task: CopiedTask; date: string; order: number };
type Adjustment = { reason: string; changes: PlanChange[]; mistakes: Map<string, string[]> };

/**
 * Updates the priority of the skills that get extra work. Other levels stay as planned, so that a
 * large difference still leads to the advice to rebuild.
 */
const refreshLevels = async (tx: Prisma.TransactionClient, userId: string, inputs: PlanInputs, slugs: Set<string>): Promise<PlanInputs> => {
  const measured = await tx.userSkill.findMany({ where: { userId, assessedLevel: { not: null } }, select: { skillId: true, assessedLevel: true } });
  const levels = new Map(measured.map(({ skillId, assessedLevel }) => [skillId, assessedLevel]));
  return {
    ...inputs,
    priorities: inputs.priorities.map((priority) => {
      const level = levels.get(priority.skillId);
      return level == null || !slugs.has(priority.slug) ? priority : { ...priority, level, levelBasis: "MEASURED" as const, gap: Math.max(0, priority.requiredLevel - level) };
    }),
  };
};

const applyChange = (task: SourceTask, change: PlanChange | undefined): Placed => {
  const placed = { task: withoutId(task), date: toIsoDate(task.scheduledFor), order: task.position };
  switch (change?.type) {
    case "MOVE":
      return { task: { ...placed.task, estimatedMinutes: change.minutes }, date: change.date, order: task.position };
    case "SHORTEN":
      return { ...placed, task: { ...placed.task, estimatedMinutes: change.minutes } };
    case "SKIP":
      return { ...placed, task: { ...placed.task, status: "SKIPPED" } };
    default:
      return placed;
  }
};

/**
 * Replaces the current roadmap with a copy that has only these changes. Returns false if it is no
 * longer the current one, or if a new version is being written.
 */
export const copyPlanWithChanges = async (tx: Prisma.TransactionClient, userId: string, planId: string, { reason, changes, mistakes }: Adjustment): Promise<boolean> => {
  const { count } = await tx.studyPlan.updateMany({ where: { id: planId, userId, status: "ACTIVE" }, data: { status: "ARCHIVED" } });
  const unfinished = await tx.studyPlan.count({ where: { userId, status: { in: ["GENERATING", "PAUSED"] } } });
  if (count === 0 || unfinished > 0) return false;

  const source = await loadPlanContent(tx, planId);
  const byTask = new Map(changes.flatMap((change) => (change.type === "ADD" ? [] : [[change.trackingId, change]])));
  const rows = source.weeks.flatMap((week) => week.tasks);
  // The plan was read before this transaction, so a task may have been finished since.
  if (rows.some((task) => byTask.has(task.trackingId) && task.status !== "TODO")) return false;

  const moduleIdBySkill = new Map(source.modules.map((module) => [module.skillId, module.id]));
  const inputs = planInputsSchema.parse(source.inputs);
  const skillIds = new Map(inputs.priorities.map(({ slug, skillId }) => [slug, skillId]));
  const added = changes.flatMap((change): Placed[] => {
    if (change.type !== "ADD") return [];
    const { kind, slug, date, minutes } = change;
    const moduleId = kind === "PRACTICE" ? (moduleIdBySkill.get(skillIds.get(slug) ?? "") ?? null) : null;
    const text = extraTaskText(kind, slug, mistakes.get(slug) ?? []);
    return [{ task: { ...text, weekId: "", moduleId, scheduledFor: fromIsoDate(date), position: 0, kind, estimatedMinutes: minutes, skillSlugs: [slug] }, date, order: Number.MAX_SAFE_INTEGER }];
  });

  const weekOn = (date: string): string => {
    const week = source.weeks.find(({ startDate, endDate }) => toIsoDate(startDate) <= date && date <= toIsoDate(endDate));
    if (!week) throw new Error(`No week of the roadmap contains ${date}`);
    return week.id;
  };
  const byDate = Map.groupBy([...rows.map((task) => applyChange(task, byTask.get(task.trackingId))), ...added], (placed) => placed.date);
  const tasks = [...byDate].flatMap(([date, placed]) =>
    placed
      .sort((a, b) => a.order - b.order)
      .map(({ task }, position): CopiedTask => ({ ...task, weekId: weekOn(date), scheduledFor: fromIsoDate(date), position })),
  );
  await insertCopy(tx, source, {
    plan: { reason, inputs: await refreshLevels(tx, userId, inputs, new Set(added.flatMap(({ task }) => task.skillSlugs as string[]))), status: "ACTIVE", activatedAt: new Date() },
    tasks,
  });
  return true;
};
