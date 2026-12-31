import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";

/** Older versions are history, so only tasks of the current roadmap can change. */
export const findTrackableTask = async (userId: string, id: string) => {
  const task = await prisma.dailyTask.findFirst({
    where: { id, week: { plan: { userId } } },
    include: { week: { select: { plan: { select: { status: true, inputs: true } } } } },
  });
  if (!task) throw new AppError(404, "NOT_FOUND", "That task doesn't exist.");
  if (task.week.plan.status !== "ACTIVE") {
    throw new AppError(409, "PLAN_CLOSED", "This task belongs to an older roadmap. Open your current one.");
  }
  return task;
};
