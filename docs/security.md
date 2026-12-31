# Security

## How the app is protected

- **Passwords:** Argon2id with OWASP's recommended parameters. Unknown emails take the same path as wrong passwords, so response time does not reveal which accounts exist. Registration does reveal that an email is taken; the IP limit slows down abuse of this.
- **CSRF:** `SameSite=Lax` cookies, plus an `Origin` check on every state-changing request.
- **Rate limits:** per 15 minutes, 50 requests per IP to register and log in, 10 failed logins per account, and 5 emails per address.
- **Proxy trust:** `TRUST_PROXY_HOPS` is 1 in every supported setup. Next.js passes on an `X-Forwarded-For` header that a visitor sends, so whatever faces the internet must replace it. Caddy does. With faked addresses, the rate limit still applied.
- **Uploads:** 5 MB and 15 pages at most, checked by content rather than by name or type, and limited to 20 per user every 15 minutes. AI analysis, assessment submission and practice have the same limit, and the mentor allows 40.
- **Answer keys:** questions are stored with their answers but sent through an explicit list of visible fields until the assessment is submitted.
- **AI logs:** record the model, token counts and duration, never prompts or answers.
- **Ownership:** services take the user ID from the session, never from the request. Every query for user-owned data must filter by it, and another user's record returns 404.
- **Errors:** unexpected errors are logged with a request ID, and the client receives a generic message with the same ID.
- **Page protection:** the Next.js server asks the API who the user is before rendering a protected page. The API checks again on every request.
- **Emailed links:** 256-bit tokens, stored only as hashes, usable once. Password reset links last 1 hour and verification links 24 hours. A reset ends every session. The answer to a reset request is the same for unknown addresses.
- **Scripts:** a content security policy with a new nonce for each page lets the browser run only scripts the server rendered. AI output is shown without raw HTML or images.
- **Production settings:** the API refuses to start if a production site uses HTTPS without secure cookies, or plain HTTP on anything but localhost.
- **Containers:** only Caddy accepts outside connections. The API and web app run as an unprivileged user without Linux capabilities.
- **Account deletion:** needs the password and removes all of the user's data at once. Backups keep a copy until they expire.

## Phase 6 review

The review covered every API route, database query, use of AI output and log statement, as well as dependencies.

| Finding | Result |
| --- | --- |
| No content security policy | Added, and tested by injecting a script into a page |
| Production could start with insecure cookies | The API now refuses to start |
| No way to recover an account or end other sessions | Password reset and settings added |
| Expired sessions stayed in the database | Deleted daily |
| Two reported vulnerabilities in Prisma's command-line dependencies | Fixed versions set in `overrides`; `npm audit` reports none |
| Queries without an owner check, unsafe SQL, secrets in logs or browser code | None found |

This was an internal review, not an independent penetration test.

## Known risks

- **One API instance only.** Rate limits are counted in memory. They reset on restart, and would need a shared store such as Redis before running several instances.
- **Shared AI quota.** Every user shares one Groq key. Limits are per user, so many accounts together can use up the daily quota. `ALLOW_REGISTRATION=false` closes sign-ups.
- **Registration reveals whether an email has an account.** The IP limit slows down abuse.
- **No two-factor authentication.**
- **Backups are not encrypted** and stay on the server unless you copy them elsewhere.
