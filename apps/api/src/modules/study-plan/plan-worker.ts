import { setTimeout as delay } from "node:timers/promises";
import { isAiConfigured } from "../../ai";
import { logger } from "../../lib/logger";
import { releaseLeases, runPendingPlans, type Sleep } from "./plan-writer";

/** Picks up plans that a stopped process left behind. New plans wake the worker at once. */
const SCAN_INTERVAL_MS = 30_000;

const sleep: Sleep = (milliseconds, signal) => delay(milliseconds, undefined, { signal }).catch(() => undefined);

/** Writes roadmaps in the background of the API process. The queue is the study_plans table. */
export const createPlanWorker = () => {
  const abort = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  let isRunning = false;
  let isWakePending = false;

  const run = async (): Promise<void> => {
    if (abort.signal.aborted || !isAiConfigured()) return;
    if (isRunning) {
      isWakePending = true;
      return;
    }
    isRunning = true;
    try {
      do {
        isWakePending = false;
        await runPendingPlans({ sleep, signal: abort.signal });
      } while (isWakePending);
    } catch (error) {
      // Usually the database being away. The next scan tries again.
      logger.error({ event: "study_plan.worker_failed", err: error }, "study plan worker failed");
    } finally {
      isRunning = false;
    }
  };

  const wake = (): void => void run();

  return {
    wake,
    start: (): void => {
      timer = setInterval(wake, SCAN_INTERVAL_MS);
      wake();
    },
    stop: async (): Promise<void> => {
      clearInterval(timer);
      abort.abort();
      await releaseLeases();
    },
  };
};
