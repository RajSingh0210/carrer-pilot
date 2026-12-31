import type { Prisma } from "../../generated/prisma/client";
import { fromIsoDate } from "../../lib/dates";

export type RoadmapProgress = { tasksDone: number; tasksTotal: number };

/** Completion of the current roadmap, or null without one. */
export const countRoadmapTasks = async (tx: Prisma.TransactionClient, userId: string): Promise<RoadmapProgress | null> => {
  const where = { week: { plan: { userId, status: "ACTIVE" } } } satisfies Prisma.DailyTaskWhereInput;
  const [tasksTotal, tasksDone] = await Promise.all([
    tx.dailyTask.count({ where }),
    tx.dailyTask.count({ where: { ...where, status: "DONE" } }),
  ]);
  return tasksTotal === 0 ? null : { tasksDone, tasksTotal };
};

/** Keeps today's completion up to date. The last value of a day becomes its history. */
export const recordSnapshot = async (tx: Prisma.TransactionClient, userId: string, today: string): Promise<void> => {
  const progress = await countRoadmapTasks(tx, userId);
  if (!progress) return;
  const date = fromIsoDate(today);
  await tx.progressSnapshot.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, ...progress },
    update: progress,
  });
};
