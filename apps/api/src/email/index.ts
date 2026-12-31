import { env } from "../config/env";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";
import { createSmtpMailer, logMailer, type Email, type Mailer } from "./mailer";

const createMailer = (): Mailer | null => {
  if (env.SMTP_URL && env.EMAIL_FROM) return createSmtpMailer({ url: env.SMTP_URL, from: env.EMAIL_FROM });
  return env.NODE_ENV === "development" ? logMailer : null;
};

let mailer = createMailer();

export const isEmailConfigured = (): boolean => mailer !== null;

export const requireEmail = (): void => {
  if (!mailer) throw new AppError(503, "EMAIL_NOT_CONFIGURED", "This site can't send email yet. Ask whoever runs it to set SMTP_URL.");
};

/**
 * Sends without making the request wait, so the response time does not reveal whether an address
 * has an account. The log never contains the address or the link.
 */
export const sendInBackground = (kind: string, prepare: () => Promise<Email | null>): void => {
  const send = mailer;
  if (!send) return;
  prepare()
    .then(async (email) => {
      if (!email) return;
      await send(email);
      logger.info({ event: "email.sent", kind }, "email sent");
    })
    .catch((error: unknown) => {
      const { name, code } = error instanceof Error ? (error as Error & { code?: unknown }) : { name: "Unknown", code: undefined };
      logger.error({ event: "email.failed", kind, reason: name, code }, "email could not be sent");
    });
};

/** Lets tests read what would be sent. */
export const setMailerForTesting = (replacement: Mailer | null): void => {
  mailer = replacement;
};
