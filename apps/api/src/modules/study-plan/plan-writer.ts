import { randomUUID } from "node:crypto";
import { AiRateLimitError } from "../../ai/provider";
import { writeStudyWeek, type WeekRequest, type WeekText } from "../../ai/write-study-week";
import type { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { planInputsSchema, type PlanInputs } from "./plan-inputs";
import { isWritable, skillNameOf } from "./task-text";

/** Longer than the longest wait plus the longest request, so a live worker never loses its lease. */
const LEASE_MS = 5 * 60_000;
const DEFAULT_WAIT_SECONDS = 60;
/** A longer wait means a daily limit, which is not worth holding a worker for. */
const MAX_WAIT_SECONDS = 120;
const MAX_WAITS_PER_WEEK = 6;
const MAX_ATTEMPTS_PER_WEEK = 3;
const COVERED_TITLES_SENT = 12;

const USAGE_LIMIT_REASON = "The AI service's usage limit was reached. The weeks written so far are saved. Resume later, or tomorrow if this keeps happening.";
const UNEXPECTED_REASON = "Something went wrong while writing your roadmap. The weeks written so far are saved. Try resuming.";

/** One id for the process is enough, because a process writes one plan at a time. */
const WORKER_TOKEN = randomUUID();

/** Waits, and resolves early when the worker is stopping. */
export type Sleep = (milliseconds: number, signal: AbortSignal) => Promise<void>;
export type WriterOptions = { sleep: Sleep; signal: AbortSignal };

/** The plan was discarded, or another worker took it over. */
class LeaseLostError extends Error {}

const leaseExpiry = () => new Date(Date.now() + LEASE_MS);

/** Takes the oldest plan that nobody is writing and returns its id. */
const claimPlan = async (): Promise<string | null> => {
  const claimed = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE study_plans SET lease_token = ${WORKER_TOKEN}::uuid, lease_expires_at = ${leaseExpiry()}
    WHERE id = (
      SELECT id FROM study_plans
      WHERE status = 'GENERATING' AND (lease_expires_at IS NULL OR lease_expires_at < now())
      ORDER BY created_at
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id`;
  return claimed[0]?.id ?? null;
};

/** Updates the plan only while this worker still holds it, and locks the row for the transaction. */
const updateHeldPlan = async (tx: Prisma.TransactionClient, planId: string, data: Prisma.StudyPlanUpdateManyMutationInput): Promise<void> => {
  const { count } = await tx.studyPlan.updateMany({ where: { id: planId, leaseToken: WORKER_TOKEN, status: "GENERATING" }, data });
  if (count === 0) throw new LeaseLostError();
};

const RELEASED = { leaseToken: null, leaseExpiresAt: null };

const loadNextWeek = async (planId: string) => {
  const week = await prisma.studyWeek.findFirst({
    where: { planId, writtenAt: null },
    orderBy: { number: "asc" },
    include: { tasks: { orderBy: [{ scheduledFor: "asc" }, { position: "asc" }], include: { module: true } } },
  });
  return week && { ...week, writtenTasks: week.tasks.filter(isWritable) };
};
type PendingWeek = NonNullable<Awaited<ReturnType<typeof loadNextWeek>>>;

/** Tells the AI how far into a module each of this week's tasks is, such as "session 3 of 8". */
const describeSessions = async (week: PendingWeek): Promise<Map<string, string>> => {
  const moduleIds = week.writtenTasks.flatMap((task) => task.moduleId ?? []);
  const tasks = await prisma.dailyTask.findMany({
    where: { moduleId: { in: moduleIds } },
    orderBy: [{ scheduledFor: "asc" }, { position: "asc" }],
    select: { id: true, moduleId: true },
  });
  const byModule = Map.groupBy(tasks, (task) => task.moduleId);
  return new Map([...byModule.values()].flatMap((group) => group.map((task, index): [string, string] => [task.id, `${index + 1} of ${group.length}`])));
};

const loadCoveredTitles = async (planId: string, week: PendingWeek): Promise<string[]> => {
  const skillSlugs = [...new Set(week.writtenTasks.flatMap((task) => task.skillSlugs))];
  const tasks = await prisma.dailyTask.findMany({
    where: { week: { planId, number: { lt: week.number }, writtenAt: { not: null } }, kind: { notIn: ["REVISION", "CHECKPOINT"] }, skillSlugs: { hasSome: skillSlugs } },
    orderBy: [{ scheduledFor: "desc" }, { position: "desc" }],
    take: COVERED_TITLES_SENT,
    select: { title: true },
  });
  return tasks.map((task) => task.title).reverse();
};

const buildRequest = async (planId: string, inputs: PlanInputs, weekCount: number, week: PendingWeek) => {
  const [sessions, alreadyCovered] = await Promise.all([describeSessions(week), loadCoveredTitles(planId, week)]);
  const priorities = new Map(inputs.priorities.map((priority) => [priority.slug, priority]));
  const modules = new Map(week.writtenTasks.flatMap(({ module }) => (module && module.objectives.length === 0 ? [[module.id, module]] : [])));
  const moduleKeys = new Map([...modules.keys()].map((id, index) => [`m${index + 1}`, id]));
  const taskKeys = new Map(week.writtenTasks.map((task, index) => [`t${index + 1}`, task.id]));
  const skillSlugByModule = new Map(week.writtenTasks.map((task) => [task.moduleId, task.skillSlugs[0]]));

  const request: WeekRequest = {
    candidate: {
      targetJob: inputs.targetTitle,
      currentRole: inputs.currentRole,
      yearsExperience: inputs.yearsExperience,
      studyStyle: inputs.studyStyle,
      notes: inputs.studyNotes,
    },
    request: [inputs.instructions, week.instructions].filter(Boolean).join("\n"),
    week: week.number,
    weekCount,
    modules: [...moduleKeys].flatMap(([id, moduleId]) => {
      const module = modules.get(moduleId);
      if (!module) return [];
      const priority = module.kind === "SKILL" ? priorities.get(skillSlugByModule.get(moduleId) ?? "") : undefined;
      return [{ id, kind: module.kind, name: module.title, currentLevel: priority?.level ?? null, targetLevel: priority?.requiredLevel ?? null }];
    }),
    tasks: week.writtenTasks.map((task, index) => ({
      id: `t${index + 1}`,
      kind: task.kind,
      topics: task.skillSlugs.map(skillNameOf),
      minutes: task.estimatedMinutes,
      session: sessions.get(task.id) ?? null,
      ...(task.objective && { currentTitle: task.title }),
    })),
    alreadyCovered,
  };
  return { request, moduleKeys, taskKeys };
};

/** Repeats a request through rate limits and unusable answers. Rethrows when it is time to give up. */
const writeWithRetries = async (planId: string, request: WeekRequest, { sleep, signal }: WriterOptions): Promise<WeekText> => {
  let waits = 0;
  let attempts = 0;
  for (;;) {
    await updateHeldPlan(prisma, planId, { leaseExpiresAt: leaseExpiry() });
    try {
      return await writeStudyWeek(request);
    } catch (error) {
      if (error instanceof AiRateLimitError) {
        const seconds = error.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS;
        if (seconds > MAX_WAIT_SECONDS || ++waits > MAX_WAITS_PER_WEEK) throw error;
        logger.info({ event: "study_plan.waiting", planId, seconds }, "waiting for the AI usage limit");
        await sleep(Math.ceil(seconds * 1000) + 1000, signal);
        if (signal.aborted) throw new LeaseLostError();
      } else if (!(error instanceof AppError && error.code === "AI_UNAVAILABLE") || ++attempts >= MAX_ATTEMPTS_PER_WEEK) {
        throw error;
      }
    }
  }
};

const writeWeek = async (planId: string, inputs: PlanInputs, weekCount: number, week: PendingWeek, options: WriterOptions): Promise<void> => {
  if (week.writtenTasks.length === 0) {
    // A week keeps its milestone if its last tasks were finished while it waited to be rewritten.
    const milestone = week.milestone || (week.tasks.length === 0 ? "Rest. There is no study planned this week." : "Rest and revise what you have studied so far.");
    await prisma.$transaction(async (tx) => {
      await updateHeldPlan(tx, planId, { leaseExpiresAt: leaseExpiry() });
      await tx.studyWeek.update({ where: { id: week.id }, data: { milestone, writtenAt: new Date() } });
    });
    return;
  }
  const { request, moduleKeys, taskKeys } = await buildRequest(planId, inputs, weekCount, week);
  const text = await writeWithRetries(planId, request, options);

  await prisma.$transaction(async (tx) => {
    await updateHeldPlan(tx, planId, { leaseExpiresAt: leaseExpiry() });
    for (const [key, data] of text.modules) await tx.studyModule.update({ where: { id: moduleKeys.get(key) }, data });
    for (const [key, data] of text.tasks) await tx.dailyTask.update({ where: { id: taskKeys.get(key) }, data });
    await tx.studyWeek.update({ where: { id: week.id }, data: { milestone: text.milestone, writtenAt: new Date() } });
  });
};

/** Switches versions in one step, so the user always has exactly one current roadmap. */
const activatePlan = async (planId: string, userId: string): Promise<void> => {
  await prisma.$transaction(async (tx) => {
    await tx.studyPlan.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "ARCHIVED" } });
    await updateHeldPlan(tx, planId, { ...RELEASED, status: "ACTIVE", activatedAt: new Date() });
  });
  logger.info({ event: "study_plan.activated", planId }, "study plan activated");
};

const writePlan = async (planId: string, options: WriterOptions): Promise<void> => {
  const plan = await prisma.studyPlan.findUniqueOrThrow({ where: { id: planId }, include: { _count: { select: { weeks: true } } } });
  const inputs = planInputsSchema.parse(plan.inputs);
  for (let week = await loadNextWeek(plan.id); week; week = await loadNextWeek(plan.id)) {
    if (options.signal.aborted) throw new LeaseLostError();
    await writeWeek(planId, inputs, plan._count.weeks, week, options);
  }
  await activatePlan(planId, plan.userId);
};

const pausePlan = async (planId: string, error: unknown): Promise<void> => {
  const isExpected = error instanceof AppError;
  if (isExpected) logger.warn({ event: "study_plan.paused", planId, code: error.code }, "study plan paused");
  else logger.error({ event: "study_plan.failed", planId, err: error }, "study plan writing failed");
  const pauseReason = error instanceof AiRateLimitError ? USAGE_LIMIT_REASON : isExpected ? error.message : UNEXPECTED_REASON;
  await prisma.studyPlan.updateMany({
    where: { id: planId, leaseToken: WORKER_TOKEN, status: "GENERATING" },
    data: { ...RELEASED, status: "PAUSED", pauseReason },
  });
};

/** Writes every waiting plan, one after another, because all of them share one AI usage limit. */
export const runPendingPlans = async (options: WriterOptions): Promise<void> => {
  while (!options.signal.aborted) {
    const planId = await claimPlan();
    if (!planId) return;
    try {
      await writePlan(planId, options);
    } catch (error) {
      if (!(error instanceof LeaseLostError)) await pausePlan(planId, error);
    }
  }
};

/** Hands this process's unfinished plan back at shutdown, so the next process can continue at once. */
export const releaseLeases = async (): Promise<void> => {
  await prisma.studyPlan.updateMany({ where: { status: "GENERATING", leaseToken: WORKER_TOKEN }, data: RELEASED });
};
