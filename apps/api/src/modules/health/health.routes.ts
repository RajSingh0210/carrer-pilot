import { Router } from "express";
import { prisma } from "../../lib/prisma";

export const healthRouter = Router();

/** Healthy means the API can reach its database, not only that the process is up. */
healthRouter.get("/", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  } catch (error) {
    req.log.error({ err: error }, "health check failed");
    res.status(503).json({ status: "unavailable" });
  }
});
