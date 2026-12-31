import { createHash, randomBytes } from "node:crypto";
import { env } from "../../config/env";
import type { User } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Avoids a database write on every single request. */
const TOUCH_INTERVAL_MS = 5 * MINUTE_MS;

export type AuthenticatedUser = Omit<User, "passwordHash">;
export type AuthContext = { sessionId: string; user: AuthenticatedUser };

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

const idleCutoff = () => new Date(Date.now() - env.SESSION_IDLE_DAYS * DAY_MS);

/** Matches sessions past their hard end or unused for too long. */
export const expiredSession = () => ({ OR: [{ expiresAt: { lte: new Date() } }, { lastSeenAt: { lte: idleCutoff() } }] });

export const createSession = async (userId: string): Promise<{ token: string; expiresAt: Date }> => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env.SESSION_ABSOLUTE_DAYS * DAY_MS);

  await prisma.$transaction([
    prisma.session.deleteMany({ where: { userId, ...expiredSession() } }),
    prisma.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt } }),
  ]);
  return { token, expiresAt };
};

export const resolveSession = async (token: string): Promise<AuthContext | null> => {
  const session = await prisma.session.findFirst({
    where: {
      tokenHash: hashToken(token),
      expiresAt: { gt: new Date() },
      lastSeenAt: { gt: idleCutoff() },
    },
    include: { user: { omit: { passwordHash: true } } },
  });
  if (!session) return null;

  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    // updateMany: a concurrent logout may already have deleted the row.
    await prisma.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return { sessionId: session.id, user: session.user };
};

export const revokeSession = async (token: string): Promise<void> => {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
};
