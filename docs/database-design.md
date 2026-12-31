# Database design

PostgreSQL 17 with Prisma. Tables are migrated in the phase that first uses them, so the database never contains tables that no code has exercised.

## Conventions

- UUID v7 primary keys, which sort by creation time and index well.
- `snake_case` in the database, `camelCase` in code, `timestamptz` for all times.
- Every table has `created_at`. Tables whose rows change also have `updated_at`.
- Every foreign key is indexed.
- User-owned tables carry `user_id` directly, so ownership can be checked without joins.
- Deleting a user deletes their data. Catalogue rows in use cannot be deleted.
- JSONB is used only for data that is read whole and never filtered on, such as question payloads.

## Implemented (Phase 1)

### users

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | Primary key |
| email | varchar(254) | Unique. A CHECK constraint requires lower case |
| full_name | varchar(100) | |
| password_hash | text | Argon2id. Never returned by the API |
| email_verified_at | timestamptz | Added in Phase 6. Null until the user opens an emailed link |
| created_at, updated_at | timestamptz | |

### sessions

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | Primary key |
| user_id | uuid | References users, cascade delete, indexed |
| token_hash | char(64) | Unique. SHA-256 of the cookie token |
| last_seen_at | timestamptz | Idle expiry. Updated at most every 5 minutes |
| expires_at | timestamptz | Absolute expiry, indexed |
| created_at | timestamptz | |

## Implemented (Phase 2)

`apps/api/prisma/schema.prisma` lists every column. This table covers purpose and rules.

| Table | Purpose | Rules |
| --- | --- | --- |
| skills | Skill catalogue | Unique slug |
| target_roles | Role catalogue | Unique slug |
| role_skills | Level a role needs in a skill | Key (`target_role_id`, `skill_id`); level 0 to 100, importance 1 to 5 |
| career_profiles | One per user, filled in step by step | Unique `user_id`; salaries in whole rupees a year; maximum daily minutes not below the minimum |
| projects | Portfolio projects | Ordered by `position` |
| resumes | Text of the latest resume and unconfirmed suggestions | Unique `user_id`; the PDF is not kept |
| user_skills | Current state of a skill | Key (`user_id`, `skill_id`); `self_rating` and `assessed_level` are separate columns |
| assessments | One attempt: questions, answers and grading as JSONB | A partial unique index allows one unfinished attempt per user |
| assessment_results | Score for one skill in one attempt | Unique (`assessment_id`, `skill_id`); rows are only added |

- `assessment_results` is the permanent history. `user_skills` holds a copy of the newest result for fast reads.
- `assessments.questions` is a snapshot, so later changes to the question bank do not alter old results.
- The question bank is TypeScript in `modules/assessment/question-bank`, reviewed and tested like code. Question ids depend on position, so only append to it.
- CHECK constraints and the partial index are written by hand in the migrations, because Prisma cannot express them.

## Implemented (Phase 3)

| Table | Purpose | Rules |
| --- | --- | --- |
| study_plans | One roadmap version | Unique (`user_id`, `version`); partial unique indexes allow one `ACTIVE` and one unfinished plan per user |
| study_weeks | Dates, milestone and writing progress | Unique (`plan_id`, `number`); `written_at` is null until the AI has written the week |
| study_modules | One skill, the capstone project or interview preparation | Unique (`plan_id`, `position`) |
| daily_tasks | One dated block of work | Unique (`week_id`, `scheduled_for`, `position`); minutes above zero |

- `career_profiles` gained `study_style`, `light_weekday`, `light_day_mode` and `study_notes`.
- `study_plans.inputs` is a snapshot of the goal, preferences and skill priorities, so an old version still explains itself.
- `lease_token` and `lease_expires_at` make the table a work queue. A writer whose lease was lost cannot save.
- Ownership of weeks, modules and tasks follows from their plan.

## Implemented (Phase 4)

| Table | Purpose | Rules |
| --- | --- | --- |
| study_sessions | Timed study | A partial unique index allows one open session per user; `running_since` is set only while running |
| daily_checkins | Daily reflection | Unique (`user_id`, `date`); confidence 1 to 5 |
| progress_snapshots | Roadmap completion by day | Unique (`user_id`, `date`); written when a task changes |

- `users` gained `time_zone`. All tracking dates are calendar dates in that zone.
- `daily_tasks` gained `status`, `completed_on`, `notes` and `tracking_id`. A new roadmap version copies unchanged weeks, and the copies share a `tracking_id`, so progress survives a rewrite and counts once.
- Study minutes and finished tasks are summed from their own tables. Only completion needs snapshots, because its total changes with each roadmap version.

## Implemented (Phase 5)

| Table | Purpose | Rules |
| --- | --- | --- |
| ai_conversations | A mentor thread, optionally about a task | Deleting it deletes its messages |
| ai_messages | One question or answer | A question and its answer are saved in one transaction |
| practice_quizzes | One quiz: questions, answers, grading and score | Separate from assessments, so practice cannot change a measured level |
| recommendation_decisions | What the user applied or dismissed | Unique per user and recommendation key |

- Recommendations are calculated on request and not stored. Only decisions are.
- Applying a recommendation adds a new version to `study_plans` and archives the previous one.

## Implemented (Phase 6)

### account_tokens

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid | Primary key |
| user_id | uuid | References users, cascade delete |
| purpose | enum | `VERIFY_EMAIL` or `RESET_PASSWORD`. Unique with user_id, so a new link replaces the last |
| token_hash | char(64) | Unique. SHA-256 of the token in the link |
| expires_at | timestamptz | Indexed |
| created_at | timestamptz | |

The API deletes expired sessions and tokens when it starts and once a day.

`projects`, `resumes`, `sessions`, `account_tokens` and `recommendation_decisions` are additions to the original model list.
