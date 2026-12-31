import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";
import { seedReferenceData } from "./reference-data";

try {
  logger.info(await seedReferenceData(), "reference data seeded");
} catch (error) {
  logger.fatal({ err: error }, "seeding failed");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
