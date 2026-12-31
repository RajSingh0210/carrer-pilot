# Requirements

## Product

CareerPilot helps a developer prepare for a target role by a deadline. It supports many users: every record belongs to one user, and no user can reach another's data.

The first user's starting profile, all editable: AI Full Stack Engineer, ₹15 LPA, 90 days, 4 to 5 hours a day. Listed skills are self-reported until an assessment confirms them.

## Rules that apply throughout

- Self-reported skill and assessed skill are stored separately. Only assessment evidence changes measured proficiency; study time never does.
- Text extracted from a resume is a suggestion until the user confirms it.
- AI output is untrusted. It must pass a Zod schema before it is saved, and it is never executed.
- Without an AI key, AI features report that they are not configured. They never return invented results.
- An AI score for a coding answer is labelled as AI feedback, not as a verified test result.
- Assessment results and roadmap versions are never overwritten.
- Modules appear in the navigation only once they work.

## Checklist

### Phase 1: foundation (done)

- [x] npm workspaces monorepo with strict TypeScript and linting
- [x] Next.js app with design tokens, app shell, and loading and error states
- [x] Express API with validation, a consistent error format, logging and a health check
- [x] PostgreSQL in Docker, Prisma, first migration
- [x] Register, log in, log out, current user, protected pages
- [x] CSRF, rate limiting and session expiry
- [x] API integration, database and form component tests
- [x] Container images for both apps

### Phase 2: profile and assessment (done)

- [x] Career profile: background, objective, study availability, projects
- [x] Onboarding flow and profile page
- [x] Skill catalogue, target roles and role requirements, with seed data
- [x] Self-rated skills, stored apart from measured levels
- [x] Resume PDF upload with file validation, text extraction and user confirmation
- [x] Assessments with stored history: multiple choice scored by rules, written answers graded by AI against a rubric
- [x] Skill gap for each skill
- [x] Provider interface with a Groq implementation (brought forward from Phase 3)

Known limits:

- The question bank has three multiple-choice questions per skill. A retake shows the same ones, so its result is marked as low confidence. Practice quizzes offer new questions, but do not measure a level.
- Role requirements are editorial judgements, not data from job adverts.
- AI resume analysis was tested against a local stand-in, not the live Groq service.

### Phase 3: roadmap (done)

- [x] Skill priorities based on gap and importance
- [x] Learning preferences
- [x] Generate the roadmap in parts, because one 90-day plan exceeds Groq's lowest tokens-per-minute limit
- [x] Roadmap generation with schema and rule validation (daily hours, dependencies, rest days)
- [x] Roadmap versions and controlled revisions

Known limits:

- A 14-day roadmap was written with the live Groq service. Longer ones, rewrites and rebuilds were tested against a local stand-in.
- On Groq's lowest plan, expect about a minute a week of roadmap. A daily limit pauses the work until the user resumes it.
- A rebuild uses measured levels. Finished tasks do not raise them, so take an assessment before rebuilding.
- Skill prerequisites are editorial judgements, like the role requirements.

### Phase 4: tracking (done)

- [x] Today's, overdue, upcoming and finished tasks, with priority, estimated and actual time, difficulty, notes and completion criteria
- [x] Study timer: start, pause, resume, stop and save, discard
- [x] Daily check-in
- [x] Analytics with 30-day and 12-week history, streak, milestones, weak areas and progress by skill
- [x] Dashboard with today's tasks, study time, weekly progress and the next milestone

Known limits:

- Study time counts only what the timer measured. Time cannot be added by hand.
- Overdue tasks stay on their original date until the user accepts a recommendation to reschedule them.
- Time on a task that covers several skills is not credited to any one skill.

### Phase 5: mentor and practice (done)

- [x] Mentor chat with saved history and streamed answers
- [x] Topic explanations in a fixed teaching structure, and exercises with hints instead of solutions
- [x] Practice quizzes: multiple choice, short answers and coding, with rubric-based feedback, topics to revise and score history
- [x] Adaptive recommendations that state their reason and change only affected tasks

Known limits:

- AI writes the practice questions and their answer key, so either can be wrong. That is why practice never changes a measured level.
- Coding answers are read, not run.
- Recommendations follow fixed rules. Their thresholds are editorial judgements.
- The mentor sees only the latest part of a long conversation.
- A mentor answer, a practice quiz and its grading were checked with the live Groq service. The other tests use a local stand-in.

### Phase 6: release readiness (done)

- [x] Password reset and email verification (not in the original brief, but needed before a public launch)
- [x] Settings: change password, sign out other devices, delete the account and its data
- [x] Security review, content security policy, and startup checks that reject unsafe production settings
- [x] Browser tests of the main journeys, with accessibility checks on every page
- [x] CI workflow
- [x] Production setup with HTTPS and daily backups, and a [deployment guide](deployment.md)

Known limits:

- The CI workflow has not run on GitHub yet. Its install, type, lint and test steps passed in a clean copy of the project.
- Email was tested against a local mail server, not a real provider.
- The production setup was tested on one computer with a local certificate, not with a public domain.
- Someone who loses access to their email cannot recover the account.

Sandboxed execution of coding answers is deferred until after the MVP.
