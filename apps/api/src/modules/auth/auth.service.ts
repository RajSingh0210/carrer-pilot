import type { EmailVerification, PublicUser } from "@careerpilot/shared-types";
import type { LoginInput, RegisterInput } from "@careerpilot/validation";
import { isEmailConfigured } from "../../email";
import { Prisma } from "../../generated/prisma/client";
import { dateIn } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { hashPassword, verifyPassword } from "./password";
import type { AuthenticatedUser } from "./session.service";

const UNIQUE_VIOLATION = "P2002";

const getVerification = ({ emailVerifiedAt }: AuthenticatedUser): EmailVerification => {
  if (emailVerifiedAt) return "DONE";
  return isEmailConfigured() ? "PENDING" : "UNAVAILABLE";
};

/** Lists fields explicitly so a new column is private until someone exposes it. */
export const toPublicUser = (user: AuthenticatedUser): PublicUser => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  createdAt: user.createdAt.toISOString(),
  emailVerification: getVerification(user),
  timeZone: user.timeZone,
  today: dateIn(user.timeZone),
});

export const registerUser = async ({ fullName, email, password }: RegisterInput): Promise<AuthenticatedUser> => {
  const passwordHash = await hashPassword(password);
  try {
    return await prisma.user.create({
      data: { fullName, email, passwordHash },
      omit: { passwordHash: true },
    });
  } catch (error) {
    // The unique index decides, so two simultaneous sign-ups cannot both succeed.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
      const message = "An account with this email already exists. Log in instead.";
      throw new AppError(409, "EMAIL_TAKEN", message, { email: [message] });
    }
    throw error;
  }
};

export const updateTimeZone = (userId: string, timeZone: string): Promise<AuthenticatedUser> =>
  prisma.user.update({ where: { id: userId }, data: { timeZone }, omit: { passwordHash: true } });

export const authenticateUser = async ({ email, password }: LoginInput): Promise<AuthenticatedUser> => {
  const user = await prisma.user.findUnique({ where: { email } });
  const isValid = await verifyPassword(user?.passwordHash ?? null, password);
  if (!user || !isValid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "That email and password don't match an account.");
  }
  const { passwordHash, ...safeUser } = user;
  return safeUser;
};
