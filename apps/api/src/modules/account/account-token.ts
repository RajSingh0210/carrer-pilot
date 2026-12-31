import { randomBytes } from "node:crypto";
import type { AccountTokenPurpose, Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { hashToken } from "../auth/session.service";

const HOUR_MS = 60 * 60 * 1000;
const LIFETIME_MS: Record<AccountTokenPurpose, number> = { VERIFY_EMAIL: 24 * HOUR_MS, RESET_PASSWORD: HOUR_MS };

/** Replaces any earlier token for the same purpose, so only the newest link works. */
export const issueToken = async (userId: string, purpose: AccountTokenPurpose): Promise<string> => {
  const token = randomBytes(32).toString("base64url");
  const data = { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]) };
  await prisma.accountToken.upsert({
    where: { userId_purpose: { userId, purpose } },
    create: { userId, purpose, ...data },
    update: data,
  });
  return token;
};

/** Deletes the token and returns its owner. The delete decides, so a link works once even when used twice at the same time. */
export const redeemToken = async (tx: Prisma.TransactionClient, token: string, purpose: AccountTokenPurpose): Promise<string> => {
  const where = { tokenHash: hashToken(token), purpose, expiresAt: { gt: new Date() } };
  const found = await tx.accountToken.findFirst({ where, select: { userId: true } });
  const { count } = found ? await tx.accountToken.deleteMany({ where }) : { count: 0 };
  if (!found || count === 0) throw new AppError(400, "LINK_INVALID", "This link has expired or was already used. Request a new one.");
  return found.userId;
};
