-- CURRENT_ROLE is a reserved word: unquoted, it returns the database user instead of this column.
ALTER TABLE "career_profiles" RENAME COLUMN "current_role" TO "current_job_title";
