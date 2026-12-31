import type { DailyTask, SkillPriority, TaskPriority } from "@careerpilot/shared-types";
import type { DailyTask as TaskRow } from "../../generated/prisma/client";
import { toIsoDate } from "../../lib/dates";
import { prisma } from "../../lib/prisma";
import { isAssessable } from "../assessment/question-bank";
import { skillNameOf } from "../study-plan/task-text";

/** Shares of the plan's heaviest skill. */
const HIGH_SHARE = 0.75;
const MEDIUM_SHARE = 0.4;

export type SkillWeights = Pick<SkillPriority, "slug" | "importance" | "gap">[];

/** A task is as important as its most important skill, measured by importance times gap. */
export const rankTask = ({ kind, skillSlugs }: Pick<TaskRow, "kind" | "skillSlugs">, skills: SkillWeights): TaskPriority => {
  // The checkpoint is the only task that produces evidence of progress.
  if (kind === "CHECKPOINT") return "HIGH";
  const weights = new Map(skills.map(({ slug, importance, gap }) => [slug, importance * gap]));
  const heaviest = Math.max(1, ...weights.values());
  const share = Math.max(0, ...skillSlugs.map((slug) => weights.get(slug) ?? 0)) / heaviest;
  if (share >= HIGH_SHARE) return "HIGH";
  return share >= MEDIUM_SHARE ? "MEDIUM" : "LOW";
};

/** Timer time per tracking id, across every version of the roadmap the task was part of. */
const loadActualSeconds = async (trackingIds: string[]): Promise<Map<string, number>> => {
  const sessions = await prisma.studySession.findMany({
    where: { task: { trackingId: { in: trackingIds } } },
    select: { activeSeconds: true, task: { select: { trackingId: true } } },
  });
  const totals = new Map<string, number>();
  for (const { activeSeconds, task } of sessions) {
    if (task) totals.set(task.trackingId, (totals.get(task.trackingId) ?? 0) + activeSeconds);
  }
  return totals;
};

export const toDailyTasks = async (rows: TaskRow[], skills: SkillWeights): Promise<DailyTask[]> => {
  const actualSeconds = await loadActualSeconds(rows.map((row) => row.trackingId));
  return rows.map((row) => ({
    id: row.id,
    moduleId: row.moduleId,
    scheduledFor: toIsoDate(row.scheduledFor),
    kind: row.kind,
    estimatedMinutes: row.estimatedMinutes,
    actualSeconds: actualSeconds.get(row.trackingId) ?? 0,
    skills: row.skillSlugs.map((slug) => ({ slug, name: skillNameOf(slug), isAssessable: isAssessable(slug) })),
    title: row.title,
    objective: row.objective,
    instructions: row.instructions,
    completionCriteria: row.completionCriteria,
    difficulty: row.difficulty,
    priority: rankTask(row, skills),
    status: row.status,
    completedOn: row.completedOn && toIsoDate(row.completedOn),
    notes: row.notes,
  }));
};
