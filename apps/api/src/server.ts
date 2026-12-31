import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { startCleanUp } from "./modules/auth/clean-up";
import { createPlanWorker } from "./modules/study-plan/plan-worker";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const planWorker = createPlanWorker();

const server = createApp({ onPlanQueued: planWorker.wake }).listen(env.API_PORT, (error?: Error) => {
  if (error) {
    logger.fatal({ err: error }, "API failed to start");
    process.exit(1);
  }
  planWorker.start();
  startCleanUp();
  logger.info({ port: env.API_PORT }, "API listening");
});

const shutdown = (signal: NodeJS.Signals): void => {
  logger.info({ signal }, "shutting down");
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  server.close(() => {
    planWorker.stop().then(() => prisma.$disconnect()).then(
      () => process.exit(0),
      (error: unknown) => {
        logger.error({ err: error }, "shutdown failed");
        process.exit(1);
      },
    );
  });
};

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
