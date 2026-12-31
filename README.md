# CareerPilot AI

CareerPilot helps software developers prepare for a specific job. You describe your background, target role, deadline and daily study time. It finds your skill gaps, builds a study plan and adjusts the plan to your results.

## Status

The project is built in six phases. **All six phases are complete.** See [docs/requirements.md](docs/requirements.md) for the full checklist.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Monorepo, web app, API, database, authentication | Done |
| 2 | Career onboarding, skill catalogue, resume upload, assessment | Done |
| 3 | Skill-gap engine, roadmap generation | Done |
| 4 | Dashboard, daily tasks, study sessions, progress | Done |
| 5 | AI mentor, practice, adaptive recommendations | Done |
| 6 | Security review, end-to-end tests, deployment setup | Done |

What works today:

- Accounts with email verification, password reset, and settings to change your password, sign out other devices or delete everything
- Five-step onboarding: resume, background, skills, projects and goal. Each step is saved as you go
- Resume upload (PDF), with suggestions you review before anything is added to your profile
- A catalogue of 28 skills and 3 target roles
- Skill assessments with autosave, scores by skill, explanations and history
- A dated roadmap with a week-by-week plan, versions, and rewrites on request
- Daily tasks with a study timer, notes and a daily check-in
- Analytics: study time, finished tasks, streak, roadmap completion and assessed skill levels
- An AI mentor that knows your goal, current task, measured levels and recent mistakes, with saved conversations
- Practice quizzes on any skill or topic, with feedback, a score history and topics to revise
- Recommendations that show their evidence and the exact roadmap changes, and change nothing until you accept
- A dashboard with today's tasks, your progress, the next milestone and your largest skill gaps

## Architecture

A modular monolith in an npm workspaces monorepo:

```
apps/web                Next.js App Router, Tailwind CSS, shadcn-style components
apps/api                Express REST API, Prisma, PostgreSQL
packages/validation     Zod schemas used by both the forms and the API
packages/shared-types   API response types
e2e                     Browser tests with accessibility checks
infrastructure          Dockerfiles, HTTPS proxy settings, database backups
docs                    Requirements, architecture, database, API, security, deployment
```

The browser talks only to the Next.js server, which forwards `/api/v1/*` to the API. Details are in [docs/architecture.md](docs/architecture.md).

## Prerequisites

- Node.js 22.12 or later. An LTS release (22 or 24) is recommended.
- Docker with Docker Compose

## Set up

```bash
cp .env.example .env     # defaults work for local development
npm install              # also generates the Prisma client
npm run db:up            # starts PostgreSQL on port 5433
npm run db:deploy        # applies migrations
npm run db:seed          # adds the skill and role catalogue
npm run dev              # web on 3001, API on 4000
```

Open <http://localhost:3001>.

Ports 3001 and 5433 are used instead of 3000 and 5432 to avoid clashing with other local projects.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the web app and API together |
| `npm run dev:web`, `npm run dev:api` | Runs one of them |
| `npm run build` | Builds both for production |
| `npm run typecheck` | Checks types in every workspace |
| `npm run lint` | Lints every workspace |
| `npm run test` | Runs every test suite. Needs `npm run db:up` |
| `npm run test:e2e` | Builds the app and tests it in a browser. See below |
| `npm run db:migrate` | Creates and applies a migration after a schema change |
| `npm run db:deploy` | Applies existing migrations |
| `npm run db:seed` | Adds or updates the skill and role catalogue |
| `npm run db:studio` | Opens Prisma Studio |

Run `npm run db:seed` after every update. It is safe to repeat, and it never changes user data.

## Browser tests

`npm run test:e2e` makes production builds and runs them on ports 3101, 4100 and 4200 to 4202, with a separate `careerpilot_e2e` database. Local stand-ins replace Groq and the mail server, so no real key is used and no email is sent. Your development servers can stay running.

Download the test browser once with `npx playwright install chromium`, or use an installed one by setting `PLAYWRIGHT_CHANNEL` to `chrome` or `msedge`.

## Email

Set `SMTP_URL` and `EMAIL_FROM` in `.env` to send password reset and verification emails. Without them, development prints each email in the API's log, and production tells the user that password reset is not available.

## AI features

AI is optional and runs on [Groq](https://console.groq.com/keys). To turn it on, set `GROQ_API_KEY` in `.env` and restart the API.

The default model is `openai/gpt-oss-120b`, an open model that Groq hosts. Despite its name, it does not use OpenAI's service. Another `GROQ_MODEL` must support strict Structured Outputs.

| | With a key | Without a key |
| --- | --- | --- |
| Resume | AI suggests your role, experience, skills and projects | Skills are found by keyword |
| Assessment | Up to five written and coding questions, graded against a rubric | Multiple choice only |
| Roadmap | Written for you, week by week | A preview of hours for each skill |
| Mentor, practice | Available | Off. Earlier conversations and results stay readable |

Recommendations follow fixed rules and don't use AI.

Creating a roadmap sends Groq your target job, current role, experience, skill levels and study notes, but not your name, email, resume or salary. Groq's lowest plan has a small limit per minute, so a 90-day roadmap takes roughly 13 minutes. It is written in the background and continues after a restart.

The mentor receives your messages, target job, experience, current tasks, assessed levels and recent mistakes. Practice sends the skill, your level, recent mistakes, earlier questions and your written answers. Neither sends your name, email, salary or resume.

Groq also limits requests per day. On the plan used for testing, the limit was 100, one of which comes back about every 14 minutes. A mentor answer uses one request, a practice quiz one or two, and a 90-day roadmap 13. Your limits are listed in the [Groq console](https://console.groq.com/settings/limits).

Resume text is sent to Groq only when you choose AI analysis. Email addresses and phone numbers are removed first, but your name is not.

API tests run against a separate `careerpilot_test` database, which is created automatically and wiped by the tests. They refuse to run if the database name does not end in `_test`.

## Run everything in containers

```bash
docker compose --profile app up --build
```

This builds both apps, applies migrations, seeds the catalogue and serves the site on <http://localhost:3001>. Stop `npm run dev` first, because both use port 3001. Keep several GB free on the drive that holds Docker's data: a full drive can damage running databases.

To run the site on a server with HTTPS and daily backups, follow [docs/deployment.md](docs/deployment.md).

## Environment variables

[.env.example](.env.example) documents every variable. [.env.production.example](.env.production.example) lists the ones a server needs. The API refuses to start if its configuration is invalid.
