import { createTransport } from "nodemailer";
import { logger } from "../lib/logger";

export type Email = { to: string; subject: string; text: string };
export type Mailer = (email: Email) => Promise<void>;

const TIMEOUT_MS = 15_000;
const SMTPS_PORT = 465;

export const createSmtpMailer = ({ url, from }: { url: string; from: string }): Mailer => {
  const { protocol, hostname, port, username, password } = new URL(url);
  const isImplicitTls = protocol === "smtps:";
  const transport = createTransport({
    host: hostname,
    port: port ? Number(port) : isImplicitTls ? SMTPS_PORT : undefined,
    secure: isImplicitTls,
    // Never send a password over a connection that is not encrypted.
    requireTLS: !isImplicitTls && username !== "",
    auth: username ? { user: decodeURIComponent(username), pass: decodeURIComponent(password) } : undefined,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  return async (email) => {
    await transport.sendMail({ from, ...email });
  };
};

/** For development without a mail server: the link can be copied from the terminal. */
export const logMailer: Mailer = async ({ to, subject, text }) => {
  logger.info({ event: "email.printed", to, subject }, `Email not sent, because SMTP_URL is not set:\n${text}`);
};
