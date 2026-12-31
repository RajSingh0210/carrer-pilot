import type { ChangePasswordInput, ResetPasswordInput } from "@careerpilot/validation";
import { sendInBackground } from "../../email";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { hashPassword, verifyPassword } from "../auth/password";
import type { AuthContext, AuthenticatedUser } from "../auth/session.service";
import { passwordChangedEmail, passwordResetEmail, verificationEmail } from "./account-emails";
import { issueToken, redeemToken } from "./account-token";

export const sendVerification = ({ id, email, emailVerifiedAt }: AuthenticatedUser): void => {
  if (emailVerifiedAt) return;
  sendInBackground("verify_email", async () => verificationEmail(email, await issueToken(id, "VERIFY_EMAIL")));
};

export const verifyEmail = (token: string): Promise<void> =>
  prisma.$transaction(async (tx) => {
    const userId = await redeemToken(tx, token, "VERIFY_EMAIL");
    await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
  });

/** The caller learns nothing about whether the account exists. */
export const requestPasswordReset = (email: string): void =>
  sendInBackground("reset_password", async () => {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    return user && passwordResetEmail(email, await issueToken(user.id, "RESET_PASSWORD"));
  });

/** Signs out every device, because someone else may have known the old password. */
export const resetPassword = async ({ token, password }: ResetPasswordInput): Promise<AuthenticatedUser> => {
  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (tx) => {
    const userId = await redeemToken(tx, token, "RESET_PASSWORD");
    await tx.session.deleteMany({ where: { userId } });
    await tx.accountToken.deleteMany({ where: { userId } });
    // The link reached this address, which also proves that the address is theirs.
    await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
    return tx.user.update({ where: { id: userId }, data: { passwordHash }, omit: { passwordHash: true } });
  });
  sendInBackground("password_changed", async () => passwordChangedEmail(user.email));
  return user;
};

/** A signed-in browser may be unattended, so sensitive actions ask for the password again. */
const confirmPassword = async (userId: string, password: string, field: string): Promise<void> => {
  const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (await verifyPassword(passwordHash, password)) return;
  const message = "That's not your current password.";
  throw new AppError(400, "VALIDATION_ERROR", message, { [field]: [message] });
};

export const signOutOtherDevices = async ({ user, sessionId }: AuthContext): Promise<void> => {
  await prisma.session.deleteMany({ where: { userId: user.id, id: { not: sessionId } } });
};

export const changePassword = async ({ user, sessionId }: AuthContext, input: ChangePasswordInput): Promise<void> => {
  await confirmPassword(user.id, input.currentPassword, "currentPassword");
  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.session.deleteMany({ where: { userId: user.id, id: { not: sessionId } } }),
    // A reset link that is still open would undo the change.
    prisma.accountToken.deleteMany({ where: { userId: user.id, purpose: "RESET_PASSWORD" } }),
  ]);
  sendInBackground("password_changed", async () => passwordChangedEmail(user.email));
};

/** Every table that belongs to a user is deleted with it. */
export const deleteAccount = async (userId: string, password: string): Promise<void> => {
  await confirmPassword(userId, password, "password");
  await prisma.user.deleteMany({ where: { id: userId } });
};
