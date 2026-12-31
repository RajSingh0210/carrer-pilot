-- CreateEnum
CREATE TYPE "study_style" AS ENUM ('HANDS_ON', 'BALANCED', 'THEORY_FIRST');

-- CreateEnum
CREATE TYPE "light_day_mode" AS ENUM ('LIGHT', 'OFF');

-- CreateEnum
CREATE TYPE "study_plan_status" AS ENUM ('GENERATING', 'PAUSED', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "study_module_kind" AS ENUM ('SKILL', 'PROJECT', 'INTERVIEW');

-- CreateEnum
CREATE TYPE "task_kind" AS ENUM ('LEARN', 'PRACTICE', 'PROJECT', 'INTERVIEW', 'REVISION', 'CHECKPOINT');

-- CreateEnum
CREATE TYPE "task_difficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- AlterTable
ALTER TABLE "career_profiles" ADD COLUMN     "light_day_mode" "light_day_mode" NOT NULL DEFAULT 'LIGHT',
ADD COLUMN     "light_weekday" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "study_notes" VARCHAR(500) NOT NULL DEFAULT '',
ADD COLUMN     "study_style" "study_style" NOT NULL DEFAULT 'BALANCED';

-- CreateTable
CREATE TABLE "study_plans" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "study_plan_status" NOT NULL DEFAULT 'GENERATING',
    "reason" VARCHAR(200) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "inputs" JSONB NOT NULL,
    "pause_reason" VARCHAR(300),
    "lease_token" UUID,
    "lease_expires_at" TIMESTAMPTZ(3),
    "activated_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_weeks" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "milestone" VARCHAR(400) NOT NULL DEFAULT '',
    "instructions" VARCHAR(500),
    "written_at" TIMESTAMPTZ(3),

    CONSTRAINT "study_weeks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_modules" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "skill_id" UUID,
    "kind" "study_module_kind" NOT NULL,
    "position" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "completion_criteria" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "study_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_tasks" (
    "id" UUID NOT NULL,
    "week_id" UUID NOT NULL,
    "module_id" UUID,
    "scheduled_for" DATE NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "task_kind" NOT NULL,
    "estimated_minutes" INTEGER NOT NULL,
    "skill_slugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "title" VARCHAR(160) NOT NULL,
    "objective" VARCHAR(400) NOT NULL DEFAULT '',
    "instructions" VARCHAR(2000) NOT NULL DEFAULT '',
    "completion_criteria" VARCHAR(400) NOT NULL DEFAULT '',
    "difficulty" "task_difficulty",

    CONSTRAINT "daily_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_plans_user_id_version_key" ON "study_plans"("user_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "study_weeks_plan_id_number_key" ON "study_weeks"("plan_id", "number");

-- CreateIndex
CREATE INDEX "study_modules_skill_id_idx" ON "study_modules"("skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "study_modules_plan_id_position_key" ON "study_modules"("plan_id", "position");

-- CreateIndex
CREATE INDEX "daily_tasks_module_id_idx" ON "daily_tasks"("module_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_tasks_week_id_scheduled_for_position_key" ON "daily_tasks"("week_id", "scheduled_for", "position");

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_weeks" ADD CONSTRAINT "study_weeks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_modules" ADD CONSTRAINT "study_modules_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_modules" ADD CONSTRAINT "study_modules_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_tasks" ADD CONSTRAINT "daily_tasks_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "study_weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_tasks" ADD CONSTRAINT "daily_tasks_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "study_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Constraints Prisma cannot express.
ALTER TABLE "career_profiles"
  ADD CONSTRAINT "career_profiles_light_weekday_range" CHECK ("light_weekday" BETWEEN 0 AND 6);
ALTER TABLE "study_plans"
  ADD CONSTRAINT "study_plans_date_order" CHECK ("end_date" >= "start_date");
ALTER TABLE "daily_tasks"
  ADD CONSTRAINT "daily_tasks_minutes_positive" CHECK ("estimated_minutes" > 0);

-- One current roadmap and one being written per user, even if two requests arrive together.
CREATE UNIQUE INDEX "study_plans_one_active_per_user" ON "study_plans" ("user_id") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "study_plans_one_unfinished_per_user" ON "study_plans" ("user_id") WHERE "status" IN ('GENERATING', 'PAUSED');
