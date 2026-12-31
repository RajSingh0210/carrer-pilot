import type {
  ConfidenceLevel,
  LevelBasis,
  PracticeFormat,
  QuestionType,
  SelfRating,
  SkillCategory,
  SkillFocus,
  StudyStyle,
  TaskDifficulty,
  TaskKind,
  TaskPriority,
} from "@careerpilot/shared-types";
import type { BadgeTone } from "@/components/ui/status-badge";

export const CATEGORY_LABELS: Record<SkillCategory, string> = {
  PROGRAMMING_LANGUAGES: "Programming languages",
  FRONTEND: "Frontend",
  BACKEND: "Backend",
  DATABASES: "Databases",
  CLOUD_DEVOPS: "Cloud and DevOps",
  AI_ML: "AI and machine learning",
  FUNDAMENTALS: "Fundamentals",
};

export const RATING_LABELS: Record<SelfRating, string> = {
  NOVICE: "Just starting",
  BASIC: "Basic",
  WORKING: "Use it at work",
  ADVANCED: "Advanced",
  EXPERT: "Expert",
};

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  LOW: "Low confidence",
  MEDIUM: "Medium confidence",
  HIGH: "High confidence",
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: "Multiple choice",
  SHORT_ANSWER: "Short answer",
  CODING: "Coding",
  PROJECT: "Project design",
};

export const STUDY_STYLE_LABELS: Record<StudyStyle, string> = {
  HANDS_ON: "Mostly building and exercises",
  BALANCED: "Half theory, half practice",
  THEORY_FIRST: "Mostly theory, then practice",
};

/** Indexed by weekday number. 0 is Sunday. */
export const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const LEVEL_BASIS_LABELS: Record<LevelBasis, string> = {
  MEASURED: "measured",
  ESTIMATED: "estimated from your rating",
  UNKNOWN: "not rated, so counted as zero",
};

export const FOCUS_LABELS: Record<SkillFocus, string> = {
  MORE: "More time",
  NORMAL: "By gap",
  LESS: "Less time",
  SKIP: "Leave out",
};

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  LEARN: "Learn",
  PRACTICE: "Practise",
  PROJECT: "Build",
  INTERVIEW: "Interview",
  REVISION: "Revise",
  CHECKPOINT: "Checkpoint",
};

export const DIFFICULTY_TONES: Record<TaskDifficulty, BadgeTone> = { EASY: "success", MEDIUM: "info", HARD: "danger" };
export const DIFFICULTY_LABELS: Record<TaskDifficulty, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };

export const PRACTICE_FORMAT_LABELS: Record<PracticeFormat, string> = {
  MIXED: "Mixed: 3 multiple choice, 1 written, 1 coding",
  MULTIPLE_CHOICE: "5 multiple choice",
  SHORT_ANSWER: "3 written answers",
  CODING: "2 coding exercises",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = { HIGH: "High", MEDIUM: "Medium", LOW: "Low" };

/** Indexed by the answer, from 1 to 5. */
export const CONFIDENCE_ANSWERS = ["", "Not at all", "A little", "Fairly", "Mostly", "Very"];
