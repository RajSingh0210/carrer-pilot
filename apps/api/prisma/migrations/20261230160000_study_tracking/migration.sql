-- CreateEnum
CREATE TYPE "task_status" AS ENUM ('TODO', 'DONE', 'SKIPPED');

-- CreateEnum
CREATE TYPE "study_session_status" AS ENUM ('RUNNING', 'PAUSED', 'FINISHED');

-- AlterTable
ALTER TABLE "daily_tasks" ADD COLUMN     "completed_on" DATE,
ADD COLUMN     "notes" VARCHAR(2000) NOT NULL DEFAULT '',
ADD COLUMN     "status" "task_status" NOT NULL DEFAULT 'TODO',
ADD COLUMN     "tracking_id" UUID NOT NULL DEFAULT gen_random_uuid();

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "time_zone" VARCHAR(64) NOT NULL DEFAULT 'UTC';

-- CreateTable
CREATE TABLE "study_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "task_id" UUID,
    "status" "study_session_status" NOT NULL DEFAULT 'RUNNING',
    "study_date" DATE NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "running_since" TIMESTAMPTZ(3),
    "active_seconds" INTEGER NOT NULL DEFAULT 0,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "study_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_checkins" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "studied" VARCHAR(1000) NOT NULL,
    "completed" VARCHAR(1000) NOT NULL,
    "difficult" VARCHAR(1000) NOT NULL,
    "confidence" INTEGER NOT NULL,
    "needs_revision" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progress_snapshots" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "tasks_done" INTEGER NOT NULL,
    "tasks_total" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "progress_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_sessions_user_id_study_date_idx" ON "study_sessions"("user_id", "study_date");

-- CreateIndex
CREATE INDEX "study_sessions_task_id_idx" ON "study_sessions"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_checkins_user_id_date_key" ON "daily_checkins"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "progress_snapshots_user_id_date_key" ON "progress_snapshots"("user_id", "date");

-- CreateIndex
CREATE INDEX "daily_tasks_tracking_id_idx" ON "daily_tasks"("tracking_id");

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "daily_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progress_snapshots" ADD CONSTRAINT "progress_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The default only filled in existing rows. The application sets the value from now on.
ALTER TABLE "daily_tasks" ALTER COLUMN "tracking_id" DROP DEFAULT;

-- Constraints Prisma cannot express.
ALTER TABLE "daily_tasks"
  ADD CONSTRAINT "daily_tasks_completed_on_matches_status" CHECK (("status" = 'DONE') = ("completed_on" IS NOT NULL));
ALTER TABLE "study_sessions"
  ADD CONSTRAINT "study_sessions_active_seconds_positive" CHECK ("active_seconds" >= 0),
  ADD CONSTRAINT "study_sessions_running_since_matches_status" CHECK (("status" = 'RUNNING') = ("running_since" IS NOT NULL)),
  ADD CONSTRAINT "study_sessions_ended_at_matches_status" CHECK (("status" = 'FINISHED') = ("ended_at" IS NOT NULL));
ALTER TABLE "daily_checkins"
  ADD CONSTRAINT "daily_checkins_confidence_range" CHECK ("confidence" BETWEEN 1 AND 5);
ALTER TABLE "progress_snapshots"
  ADD CONSTRAINT "progress_snapshots_done_within_total" CHECK ("tasks_done" BETWEEN 0 AND "tasks_total");

-- One timer per user, even if two tabs start one at the same moment.
CREATE UNIQUE INDEX "study_sessions_one_open_per_user" ON "study_sessions" ("user_id") WHERE "status" <> 'FINISHED';
