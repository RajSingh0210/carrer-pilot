import type { SkillCategory } from "./profile";
import type { DailyTask } from "./tracking";

export const STUDY_STYLES = ["HANDS_ON", "BALANCED", "THEORY_FIRST"] as const;
export type StudyStyle = (typeof STUDY_STYLES)[number];

export type LightDayMode = "LIGHT" | "OFF";

export type StudyPreferences = {
  studyStyle: StudyStyle;
  /** 0 is Sunday, 6 is Saturday. */
  lightWeekday: number;
  lightDayMode: LightDayMode;
  studyNotes: string;
};

/** GENERATING and PAUSED plans are unfinished. ARCHIVED plans were replaced by a newer version. */
export type StudyPlanStatus = "GENERATING" | "PAUSED" | "ACTIVE" | "ARCHIVED";
export type StudyModuleKind = "SKILL" | "PROJECT" | "INTERVIEW";
export type TaskKind = "LEARN" | "PRACTICE" | "PROJECT" | "INTERVIEW" | "REVISION" | "CHECKPOINT";
export type TaskDifficulty = "EASY" | "MEDIUM" | "HARD";

/** Where a skill's level comes from: an assessment, a self-rating, or nothing. */
export type LevelBasis = "MEASURED" | "ESTIMATED" | "UNKNOWN";
export type SkillFocus = "MORE" | "NORMAL" | "LESS" | "SKIP";

/** How one skill was weighed, and the time the schedule gives it. */
export type SkillPriority = {
  skillId: string;
  slug: string;
  name: string;
  category: SkillCategory;
  level: number;
  levelBasis: LevelBasis;
  requiredLevel: number;
  importance: number;
  gap: number;
  focus: SkillFocus;
  /** Learning and practice time. Zero with a gap means the plan is too short to cover the skill. */
  plannedMinutes: number;
};

export type StudyPlanSummary = {
  id: string;
  version: number;
  status: StudyPlanStatus;
  /** Why this version exists. */
  reason: string;
  startDate: string;
  endDate: string;
  weekCount: number;
  writtenWeekCount: number;
  pauseReason: string | null;
  createdAt: string;
  activatedAt: string | null;
};

export type StudyWeekSummary = {
  number: number;
  startDate: string;
  endDate: string;
  /** Null until the week is written. */
  milestone: string | null;
  plannedMinutes: number;
  skillNames: string[];
  taskCount: number;
  doneTaskCount: number;
};

export type StudyPlan = StudyPlanSummary & {
  targetTitle: string;
  /** The user's request for this version, or empty. */
  instructions: string;
  priorities: SkillPriority[];
  weeks: StudyWeekSummary[];
};

export type StudyModule = {
  id: string;
  kind: StudyModuleKind;
  title: string;
  skillName: string | null;
  objectives: string[];
  completionCriteria: string[];
  /** Weeks with work on this module. */
  weekNumbers: number[];
  plannedMinutes: number;
};

export type StudyPlansResponse = { plans: StudyPlanSummary[] };
export type ActiveStudyPlanResponse = { active: StudyPlan | null; unfinished: StudyPlanSummary | null };
export type StudyPlanResponse = { plan: StudyPlan };
export type StudyPlanCreatedResponse = { plan: StudyPlanSummary };
export type StudyModulesResponse = { modules: StudyModule[] };
export type StudyWeekResponse = { week: StudyWeekSummary & { tasks: DailyTask[] } };

/** The schedule a new roadmap would get now. Calculated without AI and not saved. */
export type StudyPlanPreview = {
  startDate: string;
  endDate: string;
  weekCount: number;
  plannedMinutes: number;
  priorities: SkillPriority[];
};
export type StudyPlanPreviewResponse = { preview: StudyPlanPreview };
