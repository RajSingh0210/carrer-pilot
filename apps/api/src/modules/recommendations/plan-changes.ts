import type { LightDayMode, TaskKind, TaskPriority, TaskStatus } from "@careerpilot/shared-types";
import { addDays, weekdayOf } from "../../lib/dates";
import { allPrerequisites } from "../study-plan/prerequisites";

/** Pure functions that work out small roadmap changes. Nothing here reads or writes the database. */

export type PlanTask = {
  trackingId: string;
  weekNumber: number;
  date: string;
  position: number;
  kind: TaskKind;
  minutes: number;
  skillSlugs: string[];
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
};

export type Pace = { startDate: string; endDate: string; dailyMinutesMax: number; lightWeekday: number; lightDayMode: LightDayMode };

export type AddedTask = { type: "ADD"; kind: "REVISION" | "PRACTICE"; slug: string; date: string; minutes: number };
export type PlanChange =
  | AddedTask
  | { type: "MOVE"; trackingId: string; fromDate: string; date: string; minutes: number }
  | { type: "SHORTEN"; trackingId: string; date: string; minutes: number }
  | { type: "SKIP"; trackingId: string; date: string };

const EXTRA_BLOCK_MINUTES = 30;
const MIN_REMAINING_MINUTES = 40;
const REINFORCE_WITHIN_DAYS = 7;
const CATCH_UP_WITHIN_DAYS = 14;
const RANK: Record<TaskPriority, number> = { LOW: 0, MEDIUM: 1, HIGH: 2 };

const isLightDay = ({ lightWeekday }: Pace, date: string): boolean => weekdayOf(date) === lightWeekday;

/** Light days keep at least half of the time free, and days off stay free. */
const limitOf = (pace: Pace, date: string): number => {
  if (!isLightDay(pace, date)) return pace.dailyMinutesMax;
  return pace.lightDayMode === "OFF" ? 0 : pace.dailyMinutesMax / 2;
};

const minutesOn = (tasks: PlanTask[], date: string): number =>
  tasks.reduce((sum, task) => (task.date === date && task.status !== "SKIPPED" ? sum + task.minutes : sum), 0);

const daysFrom = (from: string, count: number, { startDate, endDate }: Pace): string[] => {
  const first = from > startDate ? from : startDate;
  return Array.from({ length: count }, (_, index) => addDays(first, index)).filter((date) => date <= endDate);
};

const isSession = ({ kind }: PlanTask): boolean => kind === "LEARN" || kind === "PRACTICE";
const covers = (task: PlanTask, slug: string): boolean => task.skillSlugs.includes(slug);

/** The next session on a skill that the roadmap still has. */
export const findNextSession = (tasks: PlanTask[], slug: string, today: string): PlanTask | undefined =>
  tasks.find((task) => isSession(task) && task.status === "TODO" && task.date >= today && covers(task, slug));

/** Adds a short revision and a short exercise on the next two suitable days. */
const addPractice = (tasks: PlanTask[], pace: Pace, today: string, slug: string): PlanChange[] => {
  const changes: PlanChange[] = [];
  const kinds: AddedTask["kind"][] = ["REVISION", "PRACTICE"];
  for (const date of daysFrom(addDays(today, 1), REINFORCE_WITHIN_DAYS, pace)) {
    const kind = kinds[0];
    if (!kind) break;
    if (isLightDay(pace, date)) continue;
    const added: AddedTask = { type: "ADD", kind, slug, date, minutes: EXTRA_BLOCK_MINUTES };
    if (minutesOn(tasks, date) + EXTRA_BLOCK_MINUTES > pace.dailyMinutesMax) {
      // The day is full, so its longest block gives up the time.
      const longest = tasks
        .filter((task) => task.date === date && task.status === "TODO" && task.kind !== "CHECKPOINT" && task.minutes - EXTRA_BLOCK_MINUTES >= MIN_REMAINING_MINUTES)
        .sort((a, b) => b.minutes - a.minutes)[0];
      if (!longest) continue;
      changes.push({ type: "SHORTEN", trackingId: longest.trackingId, date, minutes: longest.minutes - EXTRA_BLOCK_MINUTES });
    }
    changes.push(added);
    kinds.shift();
  }
  return changes;
};

type StudyDay = { date: string; tasks: PlanTask[]; minutes: number };

/** The LEARN and PRACTICE blocks of the day's main skill. They move together. */
const findStudyDays = (tasks: PlanTask[], isInRange: (task: PlanTask) => boolean): StudyDay[] => {
  const byDate = Map.groupBy(tasks.filter((task) => isInRange(task) && isSession(task)), (task) => task.date);
  return [...byDate].flatMap(([date, sessions]) => {
    const [main] = sessions.toSorted((a, b) => b.minutes - a.minutes);
    const day = sessions.filter((task) => task.skillSlugs[0] === main?.skillSlugs[0]);
    // A day that is partly finished stays as it is.
    return day.every((task) => task.status === "TODO") ? [{ date, tasks: day, minutes: day.reduce((sum, task) => sum + task.minutes, 0) }] : [];
  });
};

/** Fits a day's blocks into another day's time, in steps of five minutes. */
const fitMinutes = (tasks: PlanTask[], available: number): number[] => {
  const total = tasks.reduce((sum, task) => sum + task.minutes, 0);
  const minutes = tasks.map((task) => Math.max(5, Math.floor((task.minutes * available) / total / 5) * 5));
  const rest = available - minutes.reduce((sum, value) => sum + value, 0);
  return minutes.map((value, index) => (index === 0 ? value + rest : value));
};

/**
 * Moves skills that build on `slug` behind the other study days of the same week, if they would
 * come before the extra practice. Keeping the order within both groups cannot break a prerequisite:
 * whatever builds on a postponed skill builds on `slug` too, so it is postponed as well. Staying in
 * the week keeps the milestone and the checkpoint correct.
 */
const postponeDependents = (tasks: PlanTask[], today: string, slug: string, practiceEnds: string): PlanChange[] => {
  const dependsOnSlug = (day: StudyDay) => day.tasks.some((task) => task.skillSlugs.some((other) => allPrerequisites(other).has(slug)));
  const weekNumbers = new Set(tasks.filter((task) => task.date > today && task.date <= practiceEnds).map((task) => task.weekNumber));

  return [...weekNumbers].flatMap((weekNumber) => {
    const days = findStudyDays(tasks, (task) => task.weekNumber === weekNumber && task.date > today);
    if (!days.some((day) => dependsOnSlug(day) && day.date <= practiceEnds)) return [];
    const order = [...days.filter((day) => !dependsOnSlug(day)), ...days.filter(dependsOnSlug)];
    return order.flatMap((day, index): PlanChange[] => {
      const slot = days[index];
      if (!slot || slot.date === day.date) return [];
      const minutes = fitMinutes(day.tasks, slot.minutes);
      return day.tasks.map((task, position) => ({
        type: "MOVE",
        trackingId: task.trackingId,
        fromDate: task.date,
        date: slot.date,
        minutes: minutes[position] ?? task.minutes,
      }));
    });
  });
};

export const planReinforcement = (tasks: PlanTask[], pace: Pace, today: string, slug: string): PlanChange[] => {
  const lastPractice = addPractice(tasks, pace, today, slug).findLast((change) => change.type === "ADD");
  if (!lastPractice) return [];
  const moves = postponeDependents(tasks, today, slug, lastPractice.date);
  const target = new Map(moves.flatMap((change) => (change.type === "MOVE" ? [[change.trackingId, change]] : [])));
  const reordered = tasks.map((task) => {
    const move = target.get(task.trackingId);
    return move ? { ...task, date: move.date, minutes: move.minutes } : task;
  });
  // Time is taken from the blocks each day has after the moves.
  const additions = addPractice(reordered, pace, today, slug);
  const shortened = new Map(additions.flatMap((change) => (change.type === "SHORTEN" ? [[change.trackingId, change.minutes]] : [])));
  return [
    ...additions.filter((change) => change.type !== "SHORTEN" || !target.has(change.trackingId)),
    ...moves.map((change) => (change.type === "MOVE" ? { ...change, minutes: shortened.get(change.trackingId) ?? change.minutes } : change)),
  ];
};

const isMissed = (task: PlanTask, today: string): boolean => task.status === "TODO" && task.date < today;

export const countMissedRevision = (tasks: PlanTask[], today: string): number =>
  tasks.filter((task) => isMissed(task, today) && task.kind === "REVISION").length;

/** Unfinished work from earlier days. Missed revision is left out, because later sessions repeat it. */
export const findOverdue = (tasks: PlanTask[], today: string): PlanTask[] =>
  tasks
    .filter((task) => isMissed(task, today) && task.kind !== "REVISION")
    .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position);

/** Revision gives way first, then the least important work. Checkpoints and interviews never do. */
const sacrificeRank = (task: PlanTask): number => (task.kind === "REVISION" ? -1 : RANK[task.priority]);

/**
 * Finds room for overdue tasks in the next two weeks: free time first, then the time of less
 * important tasks. Unimportant ones without room are skipped. `unplaced` is what is left.
 */
export const planCatchUp = (tasks: PlanTask[], pace: Pace, today: string): { changes: PlanChange[]; unplaced: PlanTask[] } => {
  const state = tasks.map((task) => ({ ...task }));
  const days = daysFrom(today, CATCH_UP_WITHIN_DAYS, pace);
  const changes: PlanChange[] = [];
  const unplaced: PlanTask[] = [];
  const moved = new Set<string>();

  for (const { trackingId } of findOverdue(tasks, today)) {
    const task = state.find((entry) => entry.trackingId === trackingId);
    if (!task) continue;
    const roomOn = (date: string) => limitOf(pace, date) - minutesOn(state, date);
    let date = days.find((day) => roomOn(day) >= task.minutes);

    if (!date) {
      for (const day of days.filter((candidate) => !isLightDay(pace, candidate))) {
        const dropped: PlanTask[] = [];
        let room = roomOn(day);
        const candidates = state
          .filter((other) => other.date === day && other.status === "TODO" && !moved.has(other.trackingId))
          .filter((other) => other.kind !== "CHECKPOINT" && other.kind !== "INTERVIEW" && sacrificeRank(other) < RANK[task.priority])
          .sort((a, b) => sacrificeRank(a) - sacrificeRank(b));
        for (const other of candidates) {
          if (room >= task.minutes) break;
          dropped.push(other);
          room += other.minutes;
        }
        if (room < task.minutes) continue;
        for (const other of dropped) {
          other.status = "SKIPPED";
          changes.push({ type: "SKIP", trackingId: other.trackingId, date: day });
        }
        date = day;
        break;
      }
    }

    if (date) {
      changes.push({ type: "MOVE", trackingId, fromDate: task.date, date, minutes: task.minutes });
      task.date = date;
      moved.add(trackingId);
    } else if (task.priority === "LOW") {
      changes.push({ type: "SKIP", trackingId, date: task.date });
      task.status = "SKIPPED";
    } else {
      unplaced.push(task);
    }
  }
  return { changes, unplaced };
};
