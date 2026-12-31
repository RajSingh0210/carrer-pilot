import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;
/** Caps hashing cost: without it, a huge password is a cheap denial of service. */
export const PASSWORD_MAX_LENGTH = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Enter an email address under 254 characters")
  .pipe(z.email("Enter a valid email address"));

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use ${PASSWORD_MAX_LENGTH} characters or fewer`);

const existingPassword = z
  .string()
  .min(1, "Enter your password")
  .max(PASSWORD_MAX_LENGTH, `Use ${PASSWORD_MAX_LENGTH} characters or fewer`);

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Enter your name")
    .max(100, "Use 100 characters or fewer"),
  email,
  password: newPassword,
});

/** Login does not repeat the length policy, so changing it never locks anyone out. */
export const loginSchema = z.object({ email, password: existingPassword });

/** From the link in an email. Anything malformed is reported like an expired link. */
const token = z.string().max(100).catch("");

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token, password: newPassword });
export const verifyEmailSchema = z.object({ token });
export const changePasswordSchema = z.object({ currentPassword: existingPassword, newPassword });
export const deleteAccountSchema = z.object({ password: existingPassword });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
