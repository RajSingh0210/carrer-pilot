import type { ConfidenceLevel, SkillCategory } from "./profile";
import type { TaskDifficulty, TaskKind } from "./study-plan";

export type TaskStatus = "TODO" | "DONE" | "SKIPPED";
export type TaskPriority = "HIGH" | "MEDIUM" | "LOW";

export type DailyTask = {
  id: string;
  moduleId: string | null;
  scheduledFor: string;
  kind: TaskKind;
  estimatedMinutes: number;
  /** From the finished stretches of the study timer. */
  actualSeconds: number;
  skills: { slug: string; name: string; isAssessable: boolean }[];
  title: string;
  objective: string;
  instructions: string;
  completionCriteria: string;
  difficulty: TaskDifficulty | null;
  /** From the importance and gap of the task's skills. */
  priority: TaskPriority;
  status: TaskStatus;
  completedOn: string | null;
  notes: string;
};

export type StudySession = {
  id: string;
  status: "RUNNING" | "PAUSED" | "FINISHED";
  task: { id: string; title: string } | null;
  studyDate: string;
  /** Time studied without pauses, measured when this response was sent. */
  activeSeconds: number;
};

export type Checkin = {
  date: string;
  studied: string;
  completed: string;
  difficult: string;
  confidence: number;
  needsRevision: boolean;
};

export type TaskView = "overdue" | "upcoming" | "finished";
export type TasksResponse = { tasks: DailyTask[] };
export type TaskResponse = { task: DailyTask };
export type TodayResponse = {
  today: string;
  /** False when there is no current roadmap, so an empty day is not mistaken for a rest day. */
  hasPlan: boolean;
  tasks: DailyTask[];
  overdueCount: number;
  checkin: Checkin | null;
};

export type StudySessionResponse = { session: StudySession };
export type CurrentStudySessionResponse = { session: StudySession | null };
export type CheckinResponse = { checkin: Checkin };
export type CheckinsResponse = { checkins: Checkin[] };

export type ProgressDashboard = {
  todaySeconds: number;
  todayPlannedMinutes: number;
  /** From Monday to Sunday. */
  weekSeconds: number;
  weekPlannedMinutes: number;
  /** The part of the week's plan from Monday to today, today included. */
  weekPlannedToDateMinutes: number;
  /** Days in a row with study. A planned day off does not end it. */
  streakDays: number;
  /** Tasks in the current roadmap. Null without one. */
  roadmap: { tasksDone: number; tasksTotal: number } | null;
  milestone: { planId: string; weekNumber: number; date: string; text: string } | null;
};

export type ProgressHistory = {
  totalSeconds: number;
  totalTasksDone: number;
  /** The last 30 days, oldest first. `completion` is a percentage, or null before the first record. */
  days: { date: string; seconds: number; tasksDone: number; completion: number | null }[];
  /** The last 12 weeks, oldest first. Each starts on the given Monday. */
  weeks: { startDate: string; seconds: number; tasksDone: number }[];
};

export type SkillProgress = {
  skillId: string;
  name: string;
  category: SkillCategory;
  /** From assessments only, never from time or completed tasks. */
  level: number | null;
  confidence: ConfidenceLevel | null;
  requiredLevel: number | null;
  gap: number | null;
  /** Every score, oldest first. */
  scores: { date: string; score: number }[];
  /** Timer time on tasks about this skill alone. */
  studySeconds: number;
};
export type SkillProgressResponse = { skills: SkillProgress[] };
