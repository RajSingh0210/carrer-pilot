# Architecture

## Overview

```
Browser ──> Next.js server (3001) ──/api/v1/*──> Express API (4000) ──> PostgreSQL
```

One API process, one web process and one database. Features are modules inside the API, not separate services.

## API structure

```
src/config        environment parsing; invalid configuration stops startup
src/ai            provider interface, Groq client, prompts and output schemas
src/seed          reference data for the skill and role catalogue
src/lib           Prisma client, logger, error type
src/email         mail transport and message templates
src/middleware    auth, origin check, rate limits, validation, error handling
src/modules/*     one folder per feature
```

Within a module, `*.routes.ts` handles HTTP only, and `*.service.ts` holds the business logic and data access. Feature services call `src/ai` and decide what to do with the result. Only `groq-provider.ts` knows about Groq.

## Decisions

### Database sessions rather than JWTs

The cookie holds a random 256-bit token, and the database stores only its SHA-256 hash. Logging out deletes the row, so a copied cookie stops working immediately. The cost is one indexed lookup per request.

Sessions end after 7 days without use, or 30 days in total. Both limits are configurable. A user can be signed in on several devices.

### One browser origin

Next.js forwards `/api/v1/*` to the API, so the session cookie is first-party and CORS is not needed. Rewrites are fixed when the web app is built, so `API_INTERNAL_URL` must be set at build time as well as at runtime.

### Email links keep their token after the `#`

Browsers never send that part of an address to a server, so tokens cannot end up in access logs or `Referer` headers. The page reads the token and posts it when the user presses a button, so mail scanners that open links do not use them up. Links are built from `WEB_ORIGINS`, never from the request.

Verifying an email unlocks nothing. It only confirms that password resets will reach the user.

### AI output is a suggestion or an observation, never a decision

- Every response must match a strict JSON schema and is checked again with Zod. Refusals, cut-off answers and invalid data all become the same `AI_UNAVAILABLE` error.
- Groq's lowest limit is about 8,000 tokens a minute, and the allowed output counts towards it. Requests are sized to fit: AI reads the first 12,000 characters of a resume, and all written answers are graded in one call. Rate limits are reported at once as `AI_RATE_LIMITED` rather than retried.
- Resume findings are stored as suggestions. The profile changes only through the confirm endpoint, with what the user kept.
- For written answers, the model says which rubric points are met. Our code calculates the score.
- Resumes and answers are untrusted. They are sent as input, apart from the instructions, and the model has no tools, so injected text can at most distort that user's own result.

### Our code plans the roadmap, and the AI words it

Groq's lowest limit cannot fit a 90-day plan in one request, and a language model does not reliably add up hours. So the work is split:

- `priorities.ts` weighs each skill by importance times gap. A missing measurement is replaced by an estimate from the self-rating, and shown as such.
- `schedule.ts` is a pure function. It sets dates, minutes, prerequisites, the easier day, revision, weekly checkpoints and the final capstone days.
- The AI writes titles, objectives, steps and completion criteria, one week per request. It must return exactly the ids it was given, or the answer is rejected.

Writing happens in the background of the API process, with `study_plans` as the queue. Each week is saved when it is ready, so a restart continues from the next one. Rate limits are waited out for up to two minutes at a time; longer ones pause the plan. A new version replaces the current roadmap only when it is complete.

### Tracking

- **Dates:** the browser reports its time zone, and the API works out "today" from it. The client never sends the date for tasks, timers or check-ins.
- **Timer:** the server measures time from its own timestamps, so closing the tab loses nothing. After 4 hours the user is asked how long they studied. A correction can only shorten the measured time.
- **Streak:** counts days with at least a minute of study or a finished task. A planned day off neither counts nor ends it.
- **Levels:** only assessments change a skill level. Study time is shown next to it.
- **Rewrites:** finished tasks are never rewritten.

### Mentor

- Answers are streamed as one JSON object per line. The response is marked `no-transform`, because compression in the Next.js server would hold it back.
- A failure before the first text is a normal HTTP error. A later one is sent as the last line. Nothing is saved in either case, and the question returns to the input box.
- If the browser disconnects, the answer is still finished and saved.
- Answers are Markdown. The browser shows HTML as text, removes unsafe links and does not load images, so an answer cannot run code or send data to another site.

### Practice is not measurement

The AI writes both the questions and the answer key for practice, so its scores are kept apart from assessments. They feed recommendations and the topics to revise, never a skill level. A quiz with missing or duplicate options is rejected.

### Recommendations are rules, not AI

Rules read scores, check-ins, finished and overdue tasks, time spent and the end date. The same evidence always gives the same advice, and every recommendation lists that evidence.

| Kind | When | What it offers |
| --- | --- | --- |
| Reinforce | A skill keeps scoring below 60 or causing trouble | A short revision and an exercise. Dependent work moves later in the same week |
| Catch up | Two or more unfinished tasks from earlier days | New dates in the next two weeks, using free time first |
| Rebuild | The backlog does not fit, or measured levels differ a lot from the plan | A link to the rebuild page |
| Pace | Tasks regularly take much longer than planned | A link to the rebuild page |
| Measure | A skill's sessions are finished but it was not assessed again | A link to the assessment |

A recommendation's id is a hash of its evidence and changes. Applying it recalculates both, so the user gets exactly what they saw or a `RECOMMENDATION_CHANGED` error. The result is a new roadmap version, and no AI is needed.

### Scoring

A multiple-choice question is worth 1 to 3 points by difficulty, and a written one is worth 3. A skill's score is the points earned out of the points available. Blank answers earn nothing. Written answers that were not graded are left out.

Confidence depends on how many questions were new to the user: low below 3, medium from 3, high from 6.

Grading runs before anything is saved. If AI grading fails, the assessment stays open with its answers, and the user can retry or submit without it.

### Resumes are kept as text

The PDF is parsed in memory and discarded. This avoids file storage and keeps less personal data. The user can delete the text at any time.

### Types without a build step

The shared packages export TypeScript source. Next.js, tsx and Vitest read it directly, and esbuild bundles it into the API's production build.

### Pinned major versions

As of December 2026 the newest releases do not all work together, so some packages are held back:

| Package | Held at | Reason |
| --- | --- | --- |
| TypeScript | 6.0 | `typescript-eslint` and Next's lint config support versions below 6.1 |
| Prisma | 7.10 | The Prisma CLI has a version 8, but `@prisma/client` does not |
| ESLint | 9 | Plugins used by Next's config have not all declared ESLint 10 support |
| Vitest, jsdom | 4, 27 | Newer versions do not support Node 25 |

## Security

See [security.md](security.md).

## Testing

- **API tests** call the real Express app against a real PostgreSQL database with the real migrations applied. The Groq client is tested against a local HTTP server, and tests never use a real key.
- **Component tests** cover form validation, API errors and an unreachable API.
- **Browser tests** (`e2e/`) run the production builds. Any script error or blocked resource fails the test, and each page is checked with axe against WCAG 2.1 A and AA.
