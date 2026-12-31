-- CreateEnum
CREATE TYPE "skill_category" AS ENUM ('PROGRAMMING_LANGUAGES', 'FRONTEND', 'BACKEND', 'DATABASES', 'CLOUD_DEVOPS', 'AI_ML', 'FUNDAMENTALS');

-- CreateEnum
CREATE TYPE "self_rating" AS ENUM ('NOVICE', 'BASIC', 'WORKING', 'ADVANCED', 'EXPERT');

-- CreateEnum
CREATE TYPE "confidence_level" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "assessment_status" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "graded_by" AS ENUM ('RULES', 'AI', 'MIXED');

-- CreateEnum
CREATE TYPE "resume_analysis_method" AS ENUM ('AI', 'KEYWORD');

-- CreateTable
CREATE TABLE "skills" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "category" "skill_category" NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "target_roles" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "target_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_skills" (
    "target_role_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "required_level" INTEGER NOT NULL,
    "importance" INTEGER NOT NULL,

    CONSTRAINT "role_skills_pkey" PRIMARY KEY ("target_role_id","skill_id")
);

-- CreateTable
CREATE TABLE "career_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "current_role" VARCHAR(100),
    "years_experience" DECIMAL(3,1),
    "current_salary" INTEGER,
    "target_role_id" UUID,
    "target_title" VARCHAR(100),
    "target_salary" INTEGER,
    "start_date" DATE,
    "duration_days" INTEGER,
    "daily_minutes_min" INTEGER,
    "daily_minutes_max" INTEGER,
    "other_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "career_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "technologies" TEXT[],
    "responsibilities" VARCHAR(2000) NOT NULL,
    "url" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resumes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "page_count" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "analysis_method" "resume_analysis_method",
    "suggestions" JSONB,
    "analysed_at" TIMESTAMPTZ(3),
    "confirmed_at" TIMESTAMPTZ(3),
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resumes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_skills" (
    "user_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "self_rating" "self_rating",
    "assessed_level" INTEGER,
    "confidence" "confidence_level",
    "last_assessed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_skills_pkey" PRIMARY KEY ("user_id","skill_id")
);

-- CreateTable
CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "assessment_status" NOT NULL DEFAULT 'IN_PROGRESS',
    "questions" JSONB NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "grading" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "submitted_at" TIMESTAMPTZ(3),

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_results" (
    "id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "confidence" "confidence_level" NOT NULL,
    "graded_by" "graded_by" NOT NULL,
    "questions_graded" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skills_slug_key" ON "skills"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "target_roles_slug_key" ON "target_roles"("slug");

-- CreateIndex
CREATE INDEX "role_skills_skill_id_idx" ON "role_skills"("skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "career_profiles_user_id_key" ON "career_profiles"("user_id");

-- CreateIndex
CREATE INDEX "career_profiles_target_role_id_idx" ON "career_profiles"("target_role_id");

-- CreateIndex
CREATE INDEX "projects_user_id_position_idx" ON "projects"("user_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "resumes_user_id_key" ON "resumes"("user_id");

-- CreateIndex
CREATE INDEX "user_skills_skill_id_idx" ON "user_skills"("skill_id");

-- CreateIndex
CREATE INDEX "assessments_user_id_created_at_idx" ON "assessments"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "assessment_results_skill_id_idx" ON "assessment_results"("skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_results_assessment_id_skill_id_key" ON "assessment_results"("assessment_id", "skill_id");

-- AddForeignKey
ALTER TABLE "role_skills" ADD CONSTRAINT "role_skills_target_role_id_fkey" FOREIGN KEY ("target_role_id") REFERENCES "target_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_skills" ADD CONSTRAINT "role_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_profiles" ADD CONSTRAINT "career_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_profiles" ADD CONSTRAINT "career_profiles_target_role_id_fkey" FOREIGN KEY ("target_role_id") REFERENCES "target_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resumes" ADD CONSTRAINT "resumes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Constraints Prisma cannot express.
ALTER TABLE "role_skills"
  ADD CONSTRAINT "role_skills_required_level_range" CHECK ("required_level" BETWEEN 0 AND 100),
  ADD CONSTRAINT "role_skills_importance_range" CHECK ("importance" BETWEEN 1 AND 5);
ALTER TABLE "career_profiles"
  ADD CONSTRAINT "career_profiles_daily_minutes_order" CHECK ("daily_minutes_max" >= "daily_minutes_min"),
  ADD CONSTRAINT "career_profiles_duration_positive" CHECK ("duration_days" > 0);
ALTER TABLE "user_skills"
  ADD CONSTRAINT "user_skills_assessed_level_range" CHECK ("assessed_level" BETWEEN 0 AND 100);
ALTER TABLE "assessment_results"
  ADD CONSTRAINT "assessment_results_score_range" CHECK ("score" BETWEEN 0 AND 100);

-- One unfinished assessment per user, even if two tabs start one at the same moment.
CREATE UNIQUE INDEX "assessments_one_in_progress_per_user" ON "assessments" ("user_id") WHERE "status" = 'IN_PROGRESS';
