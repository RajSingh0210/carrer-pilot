import type { LightDayMode, StudyModuleKind, StudyStyle, TaskKind } from "@careerpilot/shared-types";
import { addDays, daysBetween, weekdayOf } from "../../lib/dates";
import { allPrerequisites, orderByPrerequisites } from "./prerequisites";
import type { WeighedSkill } from "./priorities";

export const MIN_PLAN_DAYS = 7;

const DAYS_PER_WEEK = 7;
/** A block shorter than this is not worth switching to. */
const MIN_BLOCK_MINUTES = 15;
const MIN_SIDE_BLOCK_MINUTES = 20;
const SIDE_BLOCK_SHARE = 0.2;
const CHECKPOINT_MINUTES = 45;
const MIN_STUDY_DAYS_FOR_CHECKPOINT = 3;
const MAX_LIGHT_DAY_MINUTES = 90;
const MAX_REVISED_SKILLS = 3;
const REVISION_DELAY_DAYS = 3;
const MAX_DAYS_PER_SKILL = 8;
const GAP_POINTS_PER_DAY = 10;
const CAPSTONE_SHARE = 0.1;
const MAX_RESERVED_CAPSTONE_DAYS = 8;
const CAPSTONE_BUILD_SHARE = 0.6;
/** Better practised a little and often than in one stretch. */
const STEADY_PRACTICE_SKILL = "dsa";

const LEARN_SHARE: Record<StudyStyle, number> = { HANDS_ON: 0.35, BALANCED: 0.5, THEORY_FIRST: 0.6 };

export type ScheduleInput = {
  startDate: string;
  endDate: string;
  dailyMinutesMin: number;
  dailyMinutesMax: number;
  studyStyle: StudyStyle;
  lightWeekday: number;
  lightDayMode: LightDayMode;
  skills: WeighedSkill[];
};

export type PlannedModule = { kind: StudyModuleKind; skillSlug: string | null; title: string };
export type PlannedTask = {
  date: string;
  position: number;
  kind: TaskKind;
  minutes: number;
  skillSlugs: string[];
  /** Index into `modules`. Null for work that spans several modules. */
  moduleIndex: number | null;
};
export type PlannedWeek = { number: number; startDate: string; endDate: string; tasks: PlannedTask[] };
export type Schedule = { modules: PlannedModule[]; weeks: PlannedWeek[]; minutesBySkill: Map<string, number> };

type DayRole = "MAIN" | "CHECKPOINT" | "LIGHT";
type Day = { date: string; role: DayRole };
type Block = Omit<PlannedTask, "date" | "position">;

const roundDownToFive = (minutes: number): number => Math.floor(minutes / 5) * 5;

const planWeekDays = ({ startDate, endDate, lightWeekday }: ScheduleInput): Day[][] => {
  const dayCount = daysBetween(startDate, endDate) + 1;
  const dates = Array.from({ length: dayCount }, (_, index) => addDays(startDate, index));
  return Array.from({ length: Math.ceil(dayCount / DAYS_PER_WEEK) }, (_, week) => {
    const days = dates
      .slice(week * DAYS_PER_WEEK, (week + 1) * DAYS_PER_WEEK)
      .map((date): Day => ({ date, role: weekdayOf(date) === lightWeekday ? "LIGHT" : "MAIN" }));
    const studyDays = days.filter((day) => day.role === "MAIN");
    const last = studyDays.at(-1);
    if (last && studyDays.length >= MIN_STUDY_DAYS_FOR_CHECKPOINT) last.role = "CHECKPOINT";
    return days;
  });
};

/** Drops the least valuable skills that nothing else depends on until each one can have a day. */
const fitToDays = (skills: WeighedSkill[], dayCount: number): WeighedSkill[] => {
  const kept = [...skills];
  while (kept.length > dayCount) {
    const removable = kept.findLastIndex(({ slug }) => !kept.some((other) => allPrerequisites(other.slug).has(slug)));
    kept.splice(removable, 1);
  }
  return kept;
};

const maxDaysFor = ({ gap, focus }: WeighedSkill): number => {
  const days = Math.min(MAX_DAYS_PER_SKILL, Math.ceil(gap / GAP_POINTS_PER_DAY));
  return focus === "MORE" ? Math.ceil(days * 1.5) : days;
};

/** Gives every kept skill one day, then each further day to the skill that needs it most. */
const allocateDays = (skills: WeighedSkill[], dayCount: number): Map<string, number> => {
  const kept = fitToDays(skills, dayCount);
  const days = new Map(kept.map(({ slug }) => [slug, 1]));
  const daysOf = (slug: string) => days.get(slug) ?? 0;
  const need = (skill: WeighedSkill) => skill.weight / (daysOf(skill.slug) + 1);

  for (let left = dayCount - kept.length; left > 0; left--) {
    const open = kept.filter((skill) => daysOf(skill.slug) < maxDaysFor(skill));
    if (open.length === 0) break;
    const neediest = open.reduce((best, skill) => (need(skill) > need(best) ? skill : best));
    days.set(neediest.slug, daysOf(neediest.slug) + 1);
  }
  return days;
};

/** Short sessions that add up to the skill's fair share of study time, by weight. */
const countSteadySessions = (steady: WeighedSkill, needed: WeighedSkill[], studyMinutes: number, sessionMinutes: number): number => {
  const totalWeight = needed.reduce((sum, skill) => sum + skill.weight, 0);
  return Math.max(1, Math.round((studyMinutes * steady.weight) / totalWeight / sessionMinutes));
};

/** Splits a day between two kinds of work, or alternates between them when time is short. */
const splitMinutes = (minutes: number, share: number, dayIndex: number): [first: number, second: number] => {
  if (minutes < 2 * MIN_BLOCK_MINUTES) return dayIndex % 2 === 0 ? [minutes, 0] : [0, minutes];
  const first = Math.max(MIN_BLOCK_MINUTES, roundDownToFive(minutes * share));
  return [first, minutes - first];
};

/** Remembers when each skill was last studied, to choose what to revise. */
const createRevisionTracker = () => {
  const lastTouched = new Map<string, string>();
  return {
    touch: (slugs: string[], date: string) => slugs.forEach((slug) => lastTouched.set(slug, date)),
    /** Skills studied at least `minAgeDays` ago, longest ago first. */
    due: (date: string, minAgeDays: number): string[] =>
      [...lastTouched]
        .filter(([, touched]) => daysBetween(touched, date) >= minAgeDays)
        .sort(([, a], [, b]) => a.localeCompare(b))
        .map(([slug]) => slug),
  };
};

/**
 * Turns weighed skills into dated study blocks. Pure and deterministic: the AI writes what a
 * block says, but never when it happens or how long it takes.
 */
export const buildSchedule = (input: ScheduleInput): Schedule => {
  const weekDays = planWeekDays(input);
  const capacity = roundDownToFive((input.dailyMinutesMin + input.dailyMinutesMax) / 2);
  const sideMinutes = roundDownToFive(capacity * SIDE_BLOCK_SHARE);
  const hasSideBlock = sideMinutes >= MIN_SIDE_BLOCK_MINUTES;

  const needed = input.skills.filter((skill) => skill.weight > 0);
  const steady = hasSideBlock ? needed.find((skill) => skill.slug === STEADY_PRACTICE_SKILL) : undefined;
  const mainDayCount = weekDays.flat().filter((day) => day.role === "MAIN").length;
  const reservedDays = Math.min(MAX_RESERVED_CAPSTONE_DAYS, Math.max(1, Math.round(mainDayCount * CAPSTONE_SHARE)));
  const daysBySkill = allocateDays(needed.filter((skill) => skill !== steady), mainDayCount - reservedDays);
  const steadySessions = steady ? Math.min(mainDayCount, countSteadySessions(steady, needed, (mainDayCount - reservedDays) * capacity, sideMinutes)) : 0;
  const mainSkills = orderByPrerequisites(needed.filter((skill) => daysBySkill.has(skill.slug)));

  const modules: PlannedModule[] = [...(steady ? [steady] : []), ...mainSkills].map(({ slug, name }) => ({
    kind: "SKILL",
    skillSlug: slug,
    title: name,
  }));
  const moduleIndexOf = (slug: string) => modules.findIndex((module) => module.skillSlug === slug);
  const capstoneIndex = modules.push({ kind: "PROJECT", skillSlug: null, title: "Capstone project" }) - 1;
  const interviewIndex = modules.push({ kind: "INTERVIEW", skillSlug: null, title: "Interview preparation" }) - 1;

  const skillDays = mainSkills.flatMap(({ slug }) =>
    Array.from({ length: daysBySkill.get(slug) ?? 0 }, (_, dayOfSkill) => ({ slug, dayOfSkill })),
  );
  const topSkills = [...mainSkills].sort((a, b) => b.weight - a.weight).slice(0, 5).map(({ slug }) => slug);
  const revision = createRevisionTracker();
  let mainDayIndex = 0;
  let steadyDone = 0;
  let revisedLast = false;

  const sideBlock = (date: string, todaysSlug: string | undefined): Block | null => {
    if (!hasSideBlock) return null;
    // Spreads the sessions evenly from the first day to the last.
    if (steady && steadyDone * mainDayCount < steadySessions * mainDayIndex) {
      steadyDone++;
      return { kind: "PRACTICE", minutes: sideMinutes, skillSlugs: [steady.slug], moduleIndex: moduleIndexOf(steady.slug) };
    }
    const toRevise = revision.due(date, REVISION_DELAY_DAYS).find((slug) => slug !== todaysSlug);
    // Every second free slot goes back to the main skill, so revision does not crowd it out.
    revisedLast = !revisedLast && toRevise !== undefined;
    return toRevise && revisedLast ? { kind: "REVISION", minutes: sideMinutes, skillSlugs: [toRevise], moduleIndex: null } : null;
  };

  const mainDay = (date: string): Block[] => {
    const today = skillDays[mainDayIndex];
    const capstoneDay = mainDayIndex - skillDays.length;
    mainDayIndex++;
    const side = sideBlock(date, today?.slug);
    const mainMinutes = capacity - (side?.minutes ?? 0);
    const blocks: Block[] = [];
    if (today) {
      const [learn, practice] = splitMinutes(mainMinutes, LEARN_SHARE[input.studyStyle], today.dayOfSkill);
      const shared = { skillSlugs: [today.slug], moduleIndex: moduleIndexOf(today.slug) };
      blocks.push({ kind: "LEARN", minutes: learn, ...shared }, { kind: "PRACTICE", minutes: practice, ...shared });
      revision.touch([today.slug], date);
    } else {
      const [build, interview] = splitMinutes(mainMinutes, CAPSTONE_BUILD_SHARE, capstoneDay);
      blocks.push(
        { kind: "PROJECT", minutes: build, skillSlugs: topSkills, moduleIndex: capstoneIndex },
        { kind: "INTERVIEW", minutes: interview, skillSlugs: topSkills, moduleIndex: interviewIndex },
      );
    }
    if (side) {
      blocks.push(side);
      if (side.kind === "REVISION") revision.touch(side.skillSlugs, date);
    }
    return blocks.filter((block) => block.minutes > 0);
  };

  const checkpointDay = (weekSkills: string[]): Block[] => {
    const skillSlugs = weekSkills.length > 0 ? weekSkills : topSkills;
    const buildMinutes = capacity - Math.min(CHECKPOINT_MINUTES, capacity);
    if (buildMinutes < MIN_BLOCK_MINUTES) return [{ kind: "CHECKPOINT", minutes: capacity, skillSlugs, moduleIndex: null }];
    return [
      { kind: "PROJECT", minutes: buildMinutes, skillSlugs, moduleIndex: null },
      { kind: "CHECKPOINT", minutes: CHECKPOINT_MINUTES, skillSlugs, moduleIndex: null },
    ];
  };

  const lightDay = (date: string): Block[] => {
    const skillSlugs = revision.due(date, 1).slice(0, MAX_REVISED_SKILLS);
    if (input.lightDayMode === "OFF" || skillSlugs.length === 0) return [];
    const minutes = Math.max(MIN_BLOCK_MINUTES, Math.min(MAX_LIGHT_DAY_MINUTES, roundDownToFive(input.dailyMinutesMin / 2)));
    revision.touch(skillSlugs, date);
    return [{ kind: "REVISION", minutes, skillSlugs, moduleIndex: null }];
  };

  const weeks = weekDays.map((days, index): PlannedWeek => {
    const tasks: PlannedTask[] = [];
    const studiedThisWeek = () => [
      ...new Set(tasks.filter((task) => task.moduleIndex !== null && task.kind !== "PROJECT" && task.kind !== "INTERVIEW").flatMap((task) => task.skillSlugs)),
    ];
    for (const { date, role } of days) {
      const blocks = role === "MAIN" ? mainDay(date) : role === "LIGHT" ? lightDay(date) : checkpointDay(studiedThisWeek());
      tasks.push(...blocks.map((block, position) => ({ ...block, date, position })));
    }
    return { number: index + 1, startDate: days[0]?.date ?? input.startDate, endDate: days.at(-1)?.date ?? input.endDate, tasks };
  });

  const minutesBySkill = new Map<string, number>();
  for (const task of weeks.flatMap((week) => week.tasks)) {
    const slug = task.moduleIndex === null ? null : modules[task.moduleIndex]?.skillSlug;
    if (slug) minutesBySkill.set(slug, (minutesBySkill.get(slug) ?? 0) + task.minutes);
  }
  return { modules, weeks, minutesBySkill };
};
