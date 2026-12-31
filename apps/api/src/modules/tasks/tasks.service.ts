import type { DailyTask, TaskView, TodayResponse } from "@careerpilot/shared-types";
import type { TaskStatusInput } from "@careerpilot/validation";
import type { DailyTask as TaskRow, Prisma } from "../../generated/prisma/client";
import { fromIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { findCheckin } from "../check-in/check-in.service";
import { recordSnapshot } from "../progress/snapshot";
import { planInputsSchema } from "../study-plan/plan-inputs";
import { finishSessionForTask } from "../study-session/study-session.service";
import { findTrackableTask } from "./find-task";
import { toDailyTasks } from "./task-view";

const MAX_TASKS_LISTED = 100;

const activePlanOf = (userId: string) => ({ userId, status: "ACTIVE" }) satisfies Prisma.StudyPlanWhereInput;

const findActivePlan = (userId: string) => prisma.studyPlan.findFirst({ where: activePlanOf(userId), select: { inputs: true } });

const view = async (rows: TaskRow[], inputs: Prisma.JsonValue): Promise<DailyTask[]> =>
  toDailyTasks(rows, planInputsSchema.parse(inputs).priorities);

export const getToday = async (userId: string, today: string): Promise<TodayResponse> => {
  const inPlan = { week: { plan: activePlanOf(userId) } };
  const date = fromIsoDate(today);
  const [plan, rows, overdueCount, checkin] = await Promise.all([
    findActivePlan(userId),
    prisma.dailyTask.findMany({ where: { ...inPlan, scheduledFor: date }, orderBy: { position: "asc" } }),
    prisma.dailyTask.count({ where: { ...inPlan, scheduledFor: { lt: date }, status: "TODO" } }),
    findCheckin(userId, today),
  ]);
  return { today, hasPlan: plan !== null, tasks: plan ? await view(rows, plan.inputs) : [], overdueCount, checkin };
};

const VIEWS: Record<TaskView, (today: Date) => Pick<Prisma.DailyTaskFindManyArgs, "where" | "orderBy">> = {
  overdue: (today) => ({
    where: { status: "TODO", scheduledFor: { lt: today } },
    orderBy: [{ scheduledFor: "asc" }, { position: "asc" }],
  }),
  upcoming: (today) => ({
    where: { status: "TODO", scheduledFor: { gt: today } },
    orderBy: [{ scheduledFor: "asc" }, { position: "asc" }],
  }),
  finished: () => ({
    where: { status: { in: ["DONE", "SKIPPED"] } },
    orderBy: [{ scheduledFor: "desc" }, { position: "asc" }],
  }),
};

export const listTasks = async (userId: string, today: string, name: TaskView): Promise<DailyTask[]> => {
  const plan = await findActivePlan(userId);
  if (!plan) return [];
  const { where, orderBy } = VIEWS[name](fromIsoDate(today));
  const rows = await prisma.dailyTask.findMany({
    where: { ...where, week: { plan: activePlanOf(userId) } },
    orderBy,
    take: MAX_TASKS_LISTED,
  });
  return view(rows, plan.inputs);
};

/** Works for older roadmap versions too, because reading changes nothing. */
export const getTask = async (userId: string, id: string): Promise<DailyTask> => {
  const found = await prisma.dailyTask.findFirst({
    where: { id, week: { plan: { userId } } },
    include: { week: { select: { plan: { select: { inputs: true } } } } },
  });
  const [task] = found ? await view([found], found.week.plan.inputs) : [];
  if (!task) throw new AppError(404, "NOT_FOUND", "That task doesn't exist.");
  return task;
};

/** Updates every copy of the task, so a version that is being written keeps the progress too. */
const updateCopies = (tx: Prisma.TransactionClient, userId: string, trackingId: string, data: Prisma.DailyTaskUpdateManyMutationInput) =>
  tx.dailyTask.updateMany({ where: { trackingId, week: { plan: { userId } } }, data });

const reload = async (userId: string, id: string): Promise<DailyTask> => {
  const { week, ...row } = await findTrackableTask(userId, id);
  const [task] = await view([row], week.plan.inputs);
  if (!task) throw new Error("Task disappeared while it was being loaded");
  return task;
};

export const setTaskStatus = async (userId: string, today: string, id: string, status: TaskStatusInput): Promise<DailyTask> => {
  const { trackingId, status: previous } = await findTrackableTask(userId, id);
  // Repeating a request must not move the completion to another day.
  if (previous !== status) {
    await prisma.$transaction(async (tx) => {
      await updateCopies(tx, userId, trackingId, { status, completedOn: status === "DONE" ? fromIsoDate(today) : null });
      if (status !== "TODO") await finishSessionForTask(tx, userId, trackingId);
      await recordSnapshot(tx, userId, today);
    });
  }
  return reload(userId, id);
};

export const setTaskNotes = async (userId: string, id: string, notes: string): Promise<DailyTask> => {
  const { trackingId } = await findTrackableTask(userId, id);
  await updateCopies(prisma, userId, trackingId, { notes });
  return reload(userId, id);
};
