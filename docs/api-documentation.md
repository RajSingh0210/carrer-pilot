# API reference

Base path: `/api/v1`. Requests and responses are JSON. This page lists only endpoints that exist.

## Authentication

The API uses an `HttpOnly` cookie named `careerpilot_session`. Registering or logging in sets it, and browsers then send it automatically.

State-changing requests whose `Origin` header is not listed in `WEB_ORIGINS` are rejected.

## Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the highlighted fields.",
    "fields": { "email": ["Enter a valid email address"] },
    "requestId": "7b0c4b0e-8a5e-4e0e-9f0a-0f6f5f1f7a11"
  }
}
```

`fields` appears only when the error concerns specific fields. `requestId` matches the `X-Request-Id` response header and the server logs.

| Status | Code |
| --- | --- |
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `BAD_REQUEST`, `LINK_INVALID` |
| 401 | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` |
| 403 | `ORIGIN_NOT_ALLOWED`, `REGISTRATION_CLOSED` |
| 404 | `NOT_FOUND`. Also used for records that belong to another user |
| 409 | `EMAIL_TAKEN`, `PROFILE_INCOMPLETE`, `RESUME_NOT_ANALYSED`, `ASSESSMENT_IN_PROGRESS`, `ASSESSMENT_CLOSED`, `PRACTICE_IN_PROGRESS`, `PRACTICE_CLOSED`, `RECOMMENDATION_CHANGED`, `PLAN_CLOSED`, `SESSION_OPEN`, `SESSION_CLOSED` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 422 | `FILE_REJECTED` |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` |
| 502 | `AI_UNAVAILABLE` |
| 503 | `AI_NOT_CONFIGURED`, `AI_RATE_LIMITED`, `EMAIL_NOT_CONFIGURED` |

## Endpoints

Everything needs a session except `/auth/register`, `/auth/login`, `/auth/logout`, `/health` and the first three account endpoints. Request schemas are in `packages/validation`, and response types are in `packages/shared-types`.

### POST /auth/register

Creates an account, signs in and sends a verification email if email is set up.

```json
{ "fullName": "Ada Lovelace", "email": "ada@example.com", "password": "at least 10 characters" }
```

Returns `201`:

```json
{
  "user": {
    "id": "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11",
    "email": "ada@example.com",
    "fullName": "Ada Lovelace",
    "createdAt": "2026-12-29T12:00:00.000Z",
    "timeZone": "UTC",
    "today": "2026-12-29",
    "emailVerification": "PENDING"
  }
}
```

`emailVerification` is `DONE`, `PENDING`, or `UNAVAILABLE` when the site cannot send email. An unverified user can use everything.

Errors: `VALIDATION_ERROR`, `EMAIL_TAKEN`, `REGISTRATION_CLOSED`, `RATE_LIMITED`.

### POST /auth/login

Takes `email` and `password`. Returns `200` with the same body as registration. Any session the browser already had is ended.

Errors: `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `RATE_LIMITED`.

### POST /auth/logout

Ends the current session and clears the cookie. Returns `204`, including when no one is signed in. Sessions on other devices are not affected.

### GET /auth/me

Returns `200` with the signed-in user, in the same shape as registration. Returns `UNAUTHENTICATED` if there is no valid session.

### PATCH /auth/me

`{ "timeZone": "Asia/Kolkata" }`. Returns the user. `today` is the date in that zone, and every tracking endpoint uses it.

### Account

All of these start with `/account` and use `POST`.

| Endpoint | Body | Result |
| --- | --- | --- |
| `/password/forgot` | `email` | `204`, whether or not the account exists. Emails a link that works for 1 hour |
| `/password/reset` | `token`, `password` | `200` with the user. Ends every session, signs in here and marks the email as verified |
| `/email/verify` | `token` | `204` |
| `/email/resend` | none | `204`. Emails a new link that works for 24 hours |
| `/password/change` | `currentPassword`, `newPassword` | `204`. Ends the user's other sessions |
| `/sign-out-others` | none | `204` |
| `/delete` | `password` | `204`. Deletes the account and all its data at once |

A link works once, and a new one replaces the last. Used, expired and unknown links all return `LINK_INVALID`.

### GET /health

Returns `200` with `{ "status": "ok" }` when the API can reach the database, and `503` with `{ "status": "unavailable" }` when it cannot.

### Career profile

| Endpoint | Purpose |
| --- | --- |
| `GET /career-profile` | The profile, its projects, and which sections are missing |
| `PUT /career-profile` | Replaces any of `personal`, `objective`, `preferences` and `projects`. Sections left out are unchanged |
| `POST /career-profile/complete` | Finishes onboarding. `PROFILE_INCOMPLETE` if a section is missing |

```json
{
  "objective": {
    "targetRoleId": "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11",
    "targetTitle": "AI Full Stack Engineer",
    "targetSalary": 1500000,
    "startDate": "2027-01-01",
    "durationDays": 90,
    "dailyMinutesMin": 240,
    "dailyMinutesMax": 300
  }
}
```

Salaries are whole rupees a year.

### Resume

| Endpoint | Purpose |
| --- | --- |
| `GET /career-profile/resume` | The latest resume, or `null` |
| `POST /career-profile/resume` | Uploads a PDF as multipart form data, in the field `resume`. Replaces the previous one |
| `DELETE /career-profile/resume` | Deletes the stored text and suggestions |
| `POST /career-profile/analyse` | `{ "method": "AI" }` or `{ "method": "KEYWORD" }`. Stores suggestions and leaves the profile unchanged |
| `POST /career-profile/resume/confirm` | Adds the reviewed details to the profile. Existing skills and projects are kept |

### Skills

| Endpoint | Purpose |
| --- | --- |
| `GET /skills` | The catalogue |
| `GET /target-roles` | Roles to choose from |
| `GET /skills/me` | Self-rating, measured level, required level and gap for each relevant skill. `gap` is `null` until the skill is assessed |
| `PUT /skills/me` | Replaces all self-ratings and other skills. Measured levels are kept |

### Assessments

| Endpoint | Purpose |
| --- | --- |
| `GET /assessments` | The latest 50, newest first, without discarded ones |
| `POST /assessments` | `{ "skillIds": [...], "includeWritten": false }`. `ASSESSMENT_IN_PROGRESS` if one is unfinished |
| `GET /assessments/:id` | Questions and saved answers, without the answer key |
| `PUT /assessments/:id/answers` | `{ "answers": { "react-1": "option-2" } }`. Merged with the saved answers |
| `POST /assessments/:id/submit` | Grades it and returns the results. `{ "skipWritten": true }` leaves written answers ungraded |
| `POST /assessments/:id/abandon` | Discards an unfinished assessment |
| `GET /assessments/:id/results` | Scores by skill, the answer key and explanations |

### GET /ai/status

Returns `{ "configured": true }` when a Groq key is set.

### Study plans

| Endpoint | Purpose |
| --- | --- |
| `GET /study-plans` | All versions, newest first |
| `GET /study-plans/active` | The current roadmap and the one being written. Either can be `null` |
| `GET /study-plans/preview?today=2027-01-01` | Hours for each skill, without AI and without saving |
| `POST /study-plans/generate` | `{ "today": "2027-01-01" }`. Returns `202` and writes the roadmap in the background |
| `GET /study-plans/:id` | Priorities and weeks |
| `GET /study-plans/:id/modules` | Modules with objectives and completion criteria |
| `GET /study-plans/:id/weeks/:number` | One week's daily tasks |
| `POST /study-plans/:id/revise` | Creates a new version. Returns `202` |
| `POST /study-plans/:id/resume` | Continues a paused roadmap |
| `POST /study-plans/:id/discard` | Deletes an unfinished roadmap |

`today` is the user's own calendar date. A revision is one of:

```json
{ "type": "REWRITE_WEEK", "weekNumber": 3, "instructions": "Make the exercises harder" }
```

```json
{ "type": "REBUILD", "today": "2027-01-20", "instructions": "", "focus": [{ "skillId": "019b...", "focus": "MORE" }] }
```

`focus` is `MORE`, `LESS` or `SKIP`. Errors: `PROFILE_INCOMPLETE`, `PLAN_TOO_SHORT` (under 7 days left), `PLAN_IN_PROGRESS`, `PLAN_CLOSED` (wrong status for the action) and `AI_NOT_CONFIGURED`.

### Daily tasks

| Endpoint | Purpose |
| --- | --- |
| `GET /tasks/today` | Today's tasks and check-in, and the number of overdue tasks |
| `GET /tasks?view=overdue` | `overdue`, `upcoming` or `finished`, at most 100 |
| `GET /tasks/:id` | One task, also from an older roadmap |
| `PATCH /tasks/:id/status` | `{ "status": "DONE" }`, or `TODO` or `SKIPPED`. Finishing or skipping a task saves its open timer, unless it ran for 4 hours or more |
| `PUT /tasks/:id/notes` | `{ "notes": "..." }` |

Only tasks of the current roadmap can change. Others return `PLAN_CLOSED`.

### Study sessions

| Endpoint | Purpose |
| --- | --- |
| `GET /study-sessions/current` | The open timer, or `null` |
| `POST /study-sessions/start` | `{ "taskId": "019b..." }`, or `null` for other study. `SESSION_OPEN` if one is open |
| `POST /study-sessions/:id/pause`, `/resume` | `SESSION_CLOSED` if the timer is not in the matching state |
| `POST /study-sessions/:id/stop` | Saves the time. Optional `{ "activeSeconds": 5400 }` shortens it |
| `DELETE /study-sessions/:id` | Discards an open timer |

### Check-ins

| Endpoint | Purpose |
| --- | --- |
| `GET /check-ins` | Recent check-ins, newest first |
| `PUT /check-ins/today` | Creates or replaces today's |

```json
{ "studied": "React hooks", "completed": "", "difficult": "Effects", "confidence": 3, "needsRevision": true }
```

### Progress

| Endpoint | Purpose |
| --- | --- |
| `GET /progress/dashboard` | Study time and plan for today and this week (in full, and up to today), streak, completion and next milestone |
| `GET /progress/weekly` | Totals, the last 30 days and the last 12 weeks |
| `GET /progress/skills` | Level, target, assessment scores and study time by skill |

### AI mentor

| Endpoint | Purpose |
| --- | --- |
| `POST /ai/mentor/chat` | Answers `message`, at most 4,000 characters |
| `POST /ai/mentor/explain` | Explains `topic`, at most 200 characters |
| `POST /ai/mentor/exercise` | Writes an exercise on `topic` |
| `GET /ai/mentor/conversations` | The latest 50 |
| `GET /ai/mentor/conversations/:id` | One conversation with its messages |
| `DELETE /ai/mentor/conversations/:id` | Deletes it |
| `POST /ai/evaluate` | Checks one answer against a rubric. Saves nothing |

```json
{ "conversationId": null, "taskId": null, "message": "Why does this effect run twice?" }
```

`conversationId: null` starts a conversation, and `taskId` makes it about a task. The answer is `application/x-ndjson`, one object per line:

```
{"type":"delta","text":"React runs "}
{"type":"done","conversationId":"019b...","messages":[...]}
```

If it fails midway, the last line is `{"type":"error","error":{...}}` instead, and nothing is saved.

`POST /ai/evaluate` takes one to eight rubric points:

```json
{ "question": "Why use an index?", "code": null, "rubric": ["Mentions faster reads"], "answer": "..." }
```

### Practice

| Endpoint | Purpose |
| --- | --- |
| `GET /practice` | Quizzes and scores, newest first |
| `POST /practice` | Writes a quiz with AI |
| `GET /practice/:id` | Questions and saved answers, without the answer key |
| `PUT /practice/:id/answers` | Same format as for assessments |
| `POST /practice/:id/submit` | Grades it. `{ "skipWritten": true }` leaves written answers ungraded |
| `GET /practice/:id/results` | Score, explanations, concepts and topics to revise |
| `DELETE /practice/:id` | Discards an unfinished quiz |

```json
{ "skillId": "019b...", "topic": "chunking", "difficulty": "MEDIUM", "format": "MIXED" }
```

`format` is `MIXED`, `MULTIPLE_CHOICE`, `SHORT_ANSWER` or `CODING`.

### Recommendations

| Endpoint | Purpose |
| --- | --- |
| `GET /recommendations` | Current advice with its reason, evidence and proposed task changes |
| `POST /recommendations/:id/apply` | Saves the changes as a new roadmap version. `RECOMMENDATION_CHANGED` if the evidence is no longer the same |
| `POST /recommendations/:id/dismiss` | Hides it. Returns `204` |
