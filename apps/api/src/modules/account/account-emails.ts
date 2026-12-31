import { env } from "../../config/env";
import type { Email } from "../../email/mailer";

/** From configuration, never from the request, so nobody can make us send links to another site. */
const [siteUrl = ""] = env.WEB_ORIGINS;

/** The token is in the fragment, which browsers do not send to servers or other sites. */
const linkTo = (path: string, token: string): string => `${siteUrl.replace(/\/$/, "")}${path}#${token}`;

// The user's name is left out on purpose. Anyone can register someone else's address,
// so a name could carry a message to a stranger.

export const verificationEmail = (to: string, token: string): Email => ({
  to,
  subject: "Verify your email for CareerPilot",
  text: `Open this link to verify your email address:

${linkTo("/verify-email", token)}

The link works for 24 hours. If you didn't create a CareerPilot account, ignore this email.
`,
});

export const passwordResetEmail = (to: string, token: string): Email => ({
  to,
  subject: "Reset your CareerPilot password",
  text: `Open this link to choose a new password:

${linkTo("/reset-password", token)}

The link works once, for 1 hour. If you didn't ask for it, ignore this email. Your password stays the same.
`,
});

export const passwordChangedEmail = (to: string): Email => ({
  to,
  subject: "Your CareerPilot password was changed",
  text: `Your password was changed, and other devices were signed out.

If this wasn't you, choose a new password right away:

${siteUrl.replace(/\/$/, "")}/forgot-password
`,
});
