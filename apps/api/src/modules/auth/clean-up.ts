import { logger } from "../../lib/logger";
import { prisma } from "../../lib/prisma";
import { expiredSession } from "./session.service";

const INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Expired rows already have no effect. Deleting them keeps no more data than needed. */
export const deleteExpired = async (): Promise<void> => {
  await prisma.session.deleteMany({ where: expiredSession() });
  await prisma.accountToken.deleteMany({ where: { expiresAt: { lte: new Date() } } });
};

export const startCleanUp = (): void => {
  const run = () => deleteExpired().catch((error: unknown) => logger.error({ event: "clean_up.failed", err: error }, "clean-up failed"));
  void run();
  setInterval(run, INTERVAL_MS).unref();
};
