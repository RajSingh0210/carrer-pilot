import type { StudyPreferences } from "./study-plan";

export const SKILL_CATEGORIES = [
  "PROGRAMMING_LANGUAGES",
  "FRONTEND",
  "BACKEND",
  "DATABASES",
  "CLOUD_DEVOPS",
  "AI_ML",
  "FUNDAMENTALS",
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SELF_RATINGS = ["NOVICE", "BASIC", "WORKING", "ADVANCED", "EXPERT"] as const;
export type SelfRating = (typeof SELF_RATINGS)[number];

export type ConfidenceLevel = "LOW" | "MEDIUM" | "HIGH";

export type Skill = {
  id: string;
  slug: string;
  name: string;
  category: SkillCategory;
  /** False when the question bank has nothing for this skill yet. */
  isAssessable: boolean;
};

export type SkillsResponse = { skills: Skill[] };

export type MySkill = Skill & {
  selfRating: SelfRating | null;
  /** 0 to 100, from assessments only. */
  assessedLevel: number | null;
  confidence: ConfidenceLevel | null;
  lastAssessedAt: string | null;
  /** 0 to 100, or null when the target role does not need this skill. */
  requiredLevel: number | null;
  /** 1 to 5. */
  importance: number | null;
  /** Null until the skill is assessed, because a self-rating is not evidence. */
  gap: number | null;
};

export type MySkillsResponse = { skills: MySkill[]; otherSkills: string[] };

export type TargetRole = { id: string; slug: string; title: string };
export type TargetRolesResponse = { targetRoles: TargetRole[] };

export type Project = {
  name: string;
  description: string;
  technologies: string[];
  responsibilities: string;
  url: string | null;
};

export type ProfileSection = "personal" | "skills" | "objective";

export type CareerProfile = {
  fullName: string;
  email: string;
  currentRole: string | null;
  yearsExperience: number | null;
  currentSalary: number | null;
  targetRole: TargetRole | null;
  targetTitle: string | null;
  targetSalary: number | null;
  startDate: string | null;
  durationDays: number | null;
  dailyMinutesMin: number | null;
  dailyMinutesMax: number | null;
  preferences: StudyPreferences;
  projects: Project[];
  /** Sections still needed before onboarding can be completed. */
  missingSections: ProfileSection[];
  completedAt: string | null;
};

export type CareerProfileResponse = { profile: CareerProfile };

export type ResumeAnalysisMethod = "AI" | "KEYWORD";

export type ResumeSuggestions = {
  currentRole: string | null;
  yearsExperience: number | null;
  /** `evidence` is the resume text the skill was found in. */
  skills: { skillId: string; name: string; evidence: string }[];
  otherSkills: string[];
  projects: Project[];
};

export type Resume = {
  fileName: string;
  pageCount: number;
  text: string;
  analysisMethod: ResumeAnalysisMethod | null;
  suggestions: ResumeSuggestions | null;
  uploadedAt: string;
  confirmedAt: string | null;
};

export type ResumeResponse = { resume: Resume | null };

export type AiStatusResponse = { configured: boolean };
