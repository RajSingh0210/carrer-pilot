import type { StudySession } from "@careerpilot/shared-types";
import { LONG_SESSION_SECONDS } from "@careerpilot/validation";
import { Prisma, type StudySession as SessionRow } from "../../generated/prisma/client";
import { fromIsoDate, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { findTrackableTask } from "../tasks/find-task";

const withTask = { task: { select: { id: true, title: true } } } satisfies Prisma.StudySessionInclude;
type SessionWithTask = Prisma.StudySessionGetPayload<{ include: typeof withTask }>;

const OPEN = { not: "FINISHED" } satisfies Prisma.EnumStudySessionStatusFilter;

const measure = ({ activeSeconds, runningSince }: Pick<SessionRow, "activeSeconds" | "runningSince">, now: Date): number =>
  activeSeconds + (runningSince ? Math.max(0, Math.round((now.getTime() - runningSince.getTime()) / 1000)) : 0);

const toStudySession = (row: SessionWithTask): StudySession => ({
  id: row.id,
  status: row.status,
  task: row.task,
  studyDate: toIsoDate(row.studyDate),
  activeSeconds: measure(row, new Date()),
});

export const getCurrentSession = async (userId: string): Promise<StudySession | null> => {
  const row = await prisma.studySession.findFirst({ where: { userId, status: OPEN }, include: withTask });
  return row && toStudySession(row);
};

export const startSession = async (userId: string, today: string, taskId: string | null): Promise<StudySession> => {
  if (taskId) await findTrackableTask(userId, taskId);
  try {
    const row = await prisma.studySession.create({
      data: { userId, taskId, studyDate: fromIsoDate(today), runningSince: new Date() },
      include: withTask,
    });
    return toStudySession(row);
  } catch (error) {
    // The database allows one open session per user, so two tabs cannot both start one.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(409, "SESSION_OPEN", "A study timer is already open. Stop it before starting another.");
    }
    throw error;
  }
};

const findOwned = async (userId: string, id: string): Promise<SessionRow> => {
  const row = await prisma.studySession.findFirst({ where: { id, userId } });
  if (!row) throw new AppError(404, "NOT_FOUND", "That study session doesn't exist.");
  return row;
};

const closed = () => new AppError(409, "SESSION_CLOSED", "This timer has changed in another tab. Reload the page.");

/** Writes only if nobody changed the session since it was read, so no stretch is counted twice. */
const updateUnchanged = async (row: SessionRow, data: Prisma.StudySessionUpdateManyMutationInput): Promise<StudySession> => {
  const { id, status, runningSince } = row;
  const { count } = await prisma.studySession.updateMany({ where: { id, status, runningSince }, data });
  if (count === 0) throw closed();
  return toStudySession(await prisma.studySession.findUniqueOrThrow({ where: { id }, include: withTask }));
};

export const pauseSession = async (userId: string, id: string): Promise<StudySession> => {
  const row = await findOwned(userId, id);
  if (row.status !== "RUNNING") throw closed();
  return updateUnchanged(row, { status: "PAUSED", runningSince: null, activeSeconds: measure(row, new Date()) });
};

export const resumeSession = async (userId: string, id: string): Promise<StudySession> => {
  const row = await findOwned(userId, id);
  if (row.status !== "PAUSED") throw closed();
  return updateUnchanged(row, { status: "RUNNING", runningSince: new Date() });
};

export const stopSession = async (userId: string, id: string, correctedSeconds?: number): Promise<StudySession> => {
  const row = await findOwned(userId, id);
  if (row.status === "FINISHED") throw closed();
  const now = new Date();
  const activeSeconds = Math.min(measure(row, now), correctedSeconds ?? Infinity);
  return updateUnchanged(row, { status: "FINISHED", runningSince: null, endedAt: now, activeSeconds });
};

/** Removes a timer that was started by mistake. Finished sessions stay as history. */
export const discardSession = async (userId: string, id: string): Promise<void> => {
  const { count } = await prisma.studySession.deleteMany({ where: { id, userId, status: OPEN } });
  if (count > 0) return;
  await findOwned(userId, id);
  throw closed();
};

/**
 * Saves the timer of a task that was just finished. A timer that ran for very long stays open,
 * because only the user knows how much of it was study.
 */
export const finishSessionForTask = async (tx: Prisma.TransactionClient, userId: string, trackingId: string): Promise<void> => {
  const row = await tx.studySession.findFirst({ where: { userId, status: OPEN, task: { trackingId } } });
  if (!row) return;
  const now = new Date();
  const activeSeconds = measure(row, now);
  if (activeSeconds >= LONG_SESSION_SECONDS) return;
  await tx.studySession.updateMany({
    where: { id: row.id, status: row.status, runningSince: row.runningSince },
    data: { status: "FINISHED", runningSince: null, endedAt: now, activeSeconds },
  });
};
