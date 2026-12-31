import type { DailyTask, StudyModule, StudyModuleKind, StudyWeekSummary } from "@careerpilot/shared-types";
import type { BadgeTone } from "@/components/ui/status-badge";
import { daysBetween } from "./format";

/** ENDED means that the week is over with tasks left undone. */
export type WeekStatus = "COMPLETED" | "ACTIVE" | "ENDED" | "UPCOMING";

/** `marker` styles the week's stop on a line. It is solid, so that the line does not show through. */
export const WEEK_STATUS: Record<WeekStatus, { label: string; tone: BadgeTone; marker: string }> = {
  COMPLETED: { label: "Completed", tone: "info", marker: "border-progress/60 bg-[#1b2129] text-highlight" },
  ACTIVE: { label: "This week", tone: "active", marker: "border-lamp bg-lamp text-lamp-foreground" },
  ENDED: { label: "Ended", tone: "warning", marker: "border-warning/45 bg-[#2a2114] text-warning" },
  UPCOMING: { label: "Upcoming", tone: "neutral", marker: "border-input bg-popover text-muted-foreground" },
};

type WeekFacts = Pick<StudyWeekSummary, "startDate" | "endDate" | "taskCount" | "doneTaskCount">;

export const weekStatus = ({ startDate, endDate, taskCount, doneTaskCount }: WeekFacts, today: string): WeekStatus => {
  if (startDate <= today && today <= endDate) return "ACTIVE";
  if (taskCount > 0 && doneTaskCount === taskCount) return "COMPLETED";
  return endDate < today ? "ENDED" : "UPCOMING";
};

export type Phase = {
  kind: StudyModuleKind;
  firstWeek: number;
  lastWeek: number;
  /** The weeks with work on it. There can be gaps. */
  weekNumbers: number[];
  plannedMinutes: number;
  titles: string[];
  status: "PAST" | "ACTIVE" | "UPCOMING";
};

const PHASE_KINDS: StudyModuleKind[] = ["SKILL", "PROJECT", "INTERVIEW"];

/** Groups the roadmap's modules by the kind of work. `currentWeek` is 0 before the start, and past the end after it. */
export const listPhases = (modules: StudyModule[], currentWeek: number): Phase[] =>
  PHASE_KINDS.flatMap((kind) => {
    const own = modules.filter((module) => module.kind === kind && module.weekNumbers.length > 0);
    const weekNumbers = [...new Set(own.flatMap((module) => module.weekNumbers))].sort((a, b) => a - b);
    const [firstWeek] = weekNumbers;
    const lastWeek = weekNumbers.at(-1);
    if (firstWeek === undefined || lastWeek === undefined) return [];
    return {
      kind,
      firstWeek,
      lastWeek,
      weekNumbers,
      plannedMinutes: own.reduce((sum, module) => sum + module.plannedMinutes, 0),
      titles: own.map((module) => module.title),
      status: currentWeek > lastWeek ? "PAST" : currentWeek >= firstWeek ? "ACTIVE" : "UPCOMING",
    };
  });

export type WorkState = "Done" | "Skipped" | "Unfinished" | "In progress" | "Today" | "Coming up";

/** Work on one subject over days in a row. */
export type WorkRun = {
  key: string;
  title: string;
  /** Days since the start of the week. */
  firstDay: number;
  lastDay: number;
  /** Runs that share a day are in different rows. */
  row: number;
  state: WorkState;
};

const workState = (tasks: DailyTask[], today: string): WorkState => {
  const dates = tasks.map((task) => task.scheduledFor).sort();
  const [from = today] = dates;
  const to = dates.at(-1) ?? today;
  if (tasks.every((task) => task.status === "SKIPPED")) return "Skipped";
  if (tasks.every((task) => task.status !== "TODO")) return "Done";
  if (to < today) return "Unfinished";
  if (from < today || tasks.some((task) => task.status === "DONE" || task.actualSeconds > 0)) return "In progress";
  return from === today ? "Today" : "Coming up";
};

/** Joins a week's tasks into runs, one for each subject and stretch of days. Tasks outside a module stand alone. */
export const groupWork = (tasks: DailyTask[], moduleTitles: Record<string, string>, weekStart: string, today: string): WorkRun[] => {
  const subjects = new Map<string, DailyTask[]>();
  for (const task of tasks) {
    const subject = task.moduleId ?? task.id;
    subjects.set(subject, [...(subjects.get(subject) ?? []), task]);
  }
  const dayOf = (task: DailyTask) => daysBetween(weekStart, task.scheduledFor);
  const stretches = [...subjects.values()].flatMap((own) => {
    const found: DailyTask[][] = [];
    for (const task of [...own].sort((a, b) => dayOf(a) - dayOf(b))) {
      const current = found.at(-1);
      const previous = current?.at(-1);
      if (current && previous && dayOf(task) - dayOf(previous) <= 1) current.push(task);
      else found.push([task]);
    }
    return found;
  });
  const runs = stretches.flatMap((own) => {
    const [first] = own;
    const last = own.at(-1);
    if (!first || !last) return [];
    const title = (first.moduleId && moduleTitles[first.moduleId]) || first.title;
    return { key: first.id, title, firstDay: dayOf(first), lastDay: dayOf(last), state: workState(own, today) };
  });
  // The last day taken in each row. A run goes into the first row that is free.
  const rowEnds: number[] = [];
  return runs
    .sort((a, b) => a.firstDay - b.firstDay || b.lastDay - a.lastDay)
    .map((run) => {
      const free = rowEnds.findIndex((end) => end < run.firstDay);
      const row = free === -1 ? rowEnds.length : free;
      rowEnds[row] = run.lastDay;
      return { ...run, row };
    });
};
