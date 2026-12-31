import { describe, expect, it } from "vitest";
import { addDays, weekdayOf } from "../src/lib/dates";
import { ROLE_CATALOGUE, SKILL_CATALOGUE } from "../src/modules/skills/catalogue";
import { allPrerequisites, orderByPrerequisites, PREREQUISITES } from "../src/modules/study-plan/prerequisites";
import { weighSkills, type RequiredSkill } from "../src/modules/study-plan/priorities";
import { buildSchedule, type PlannedTask, type Schedule, type ScheduleInput } from "../src/modules/study-plan/schedule";

const role = ROLE_CATALOGUE.find((entry) => entry.slug === "ai-full-stack-engineer");
const requiredSkills = (levels: Record<string, number | null> = {}): RequiredSkill[] =>
  SKILL_CATALOGUE.flatMap(({ slug, name, category }) => {
    const requirement = role?.skills[slug];
    if (!requirement) return [];
    const [requiredLevel, importance] = requirement;
    return [{ skillId: slug, slug, name, category, requiredLevel, importance, assessedLevel: levels[slug] ?? null, selfRating: null }];
  });

/** The brief's profile: 90 days at 4 to 5 hours, starting on a Friday. */
const input = (overrides: Partial<ScheduleInput> = {}): ScheduleInput => ({
  startDate: "2027-01-01",
  endDate: "2027-03-31",
  dailyMinutesMin: 240,
  dailyMinutesMax: 300,
  studyStyle: "BALANCED",
  lightWeekday: 0,
  lightDayMode: "LIGHT",
  skills: weighSkills(requiredSkills(), new Map()),
  ...overrides,
});

const allTasks = (schedule: Schedule): PlannedTask[] => schedule.weeks.flatMap((week) => week.tasks);
const minutesByDate = (schedule: Schedule): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const task of allTasks(schedule)) totals.set(task.date, (totals.get(task.date) ?? 0) + task.minutes);
  return totals;
};

describe("weighSkills", () => {
  const skill = (slug: string, values: Partial<RequiredSkill>): RequiredSkill => ({
    skillId: slug, slug, name: slug, category: "BACKEND", requiredLevel: 80, importance: 4, assessedLevel: null, selfRating: null, ...values,
  });

  it("prefers a measured level, then an estimate, and says which it used", () => {
    const weighed = weighSkills(
      [skill("measured", { assessedLevel: 30, selfRating: "EXPERT" }), skill("rated", { selfRating: "WORKING" }), skill("unknown", {})],
      new Map(),
    );
    expect(weighed.map(({ slug, level, levelBasis, gap }) => [slug, level, levelBasis, gap])).toEqual([
      ["unknown", 0, "UNKNOWN", 80],
      ["measured", 30, "MEASURED", 50],
      ["rated", 45, "ESTIMATED", 35],
    ]);
  });

  it("weighs by importance and gap, and applies the user's focus", () => {
    const skills = [skill("a", { importance: 5 }), skill("b", { importance: 1 }), skill("met", { assessedLevel: 95 })];
    const weights = (focus: Parameters<typeof weighSkills>[1]) =>
      Object.fromEntries(weighSkills(skills, focus).map(({ slug, weight }) => [slug, weight]));
    expect(weights(new Map())).toEqual({ a: 400, b: 80, met: 0 });
    expect(weights(new Map([["a", "SKIP"], ["b", "MORE"]]))).toEqual({ a: 0, b: 140, met: 0 });
  });
});

describe("prerequisites", () => {
  it("name only catalogue skills and never form a cycle", () => {
    const slugs = new Set(SKILL_CATALOGUE.map((skill) => skill.slug));
    for (const [slug, needs] of Object.entries(PREREQUISITES)) {
      expect(slugs).toContain(slug);
      needs.forEach((need) => expect(slugs).toContain(need));
      expect(allPrerequisites(slug)).not.toContain(slug);
    }
  });

  it("keeps the order through a skill that is not in the plan", () => {
    const ordered = orderByPrerequisites([{ slug: "rag", weight: 400 }, { slug: "embeddings", weight: 10 }]);
    expect(ordered.map((skill) => skill.slug)).toEqual(["embeddings", "rag"]);
  });

  it("starts with what unlocks the most important skill", () => {
    const ordered = orderByPrerequisites([{ slug: "dsa", weight: 100 }, { slug: "postgresql", weight: 50 }, { slug: "database-design", weight: 300 }]);
    expect(ordered.map((skill) => skill.slug)).toEqual(["postgresql", "database-design", "dsa"]);
  });
});

describe("buildSchedule", () => {
  it.each([
    ["the brief's profile", {}],
    ["very short days", { dailyMinutesMin: 15, dailyMinutesMax: 15 }],
    ["one hour a day", { dailyMinutesMin: 45, dailyMinutesMax: 60 }],
    ["the shortest plan", { endDate: "2027-01-07" }],
    ["a full year", { endDate: "2027-12-31" }],
    ["no gaps left", { skills: weighSkills(requiredSkills(Object.fromEntries(SKILL_CATALOGUE.map((skill) => [skill.slug, 100]))), new Map()) }],
    ["days off", { lightDayMode: "OFF" as const, lightWeekday: 3 }],
  ])("never exceeds the daily time and stays inside the dates: %s", (_name, overrides) => {
    const plan = input(overrides);
    const schedule = buildSchedule(plan);
    for (const [date, minutes] of minutesByDate(schedule)) {
      expect(minutes).toBeLessThanOrEqual(plan.dailyMinutesMax);
      expect(date >= plan.startDate && date <= plan.endDate).toBe(true);
      if (weekdayOf(date) === plan.lightWeekday) expect(minutes).toBeLessThanOrEqual(Math.min(90, plan.dailyMinutesMin));
    }
    for (const task of allTasks(schedule)) expect(task.minutes).toBeGreaterThanOrEqual(15);
    expect(schedule.weeks[0]?.startDate).toBe(plan.startDate);
    expect(schedule.weeks.at(-1)?.endDate).toBe(plan.endDate);
    schedule.weeks.slice(1).forEach((week, index) => expect(week.startDate).toBe(addDays(schedule.weeks[index]?.endDate ?? "", 1)));
  });

  it("covers every needed skill, prerequisites first, with practical work, revision and weekly checkpoints", () => {
    const schedule = buildSchedule(input());
    expect(schedule.weeks).toHaveLength(13);
    expect(schedule.minutesBySkill.size).toBe(25);
    const tasks = allTasks(schedule);
    const learnDates = (slug: string) => tasks.filter((task) => task.kind === "LEARN" && task.skillSlugs[0] === slug).map((task) => task.date);
    for (const slug of Object.keys(role?.skills ?? {})) {
      for (const prerequisite of allPrerequisites(slug)) {
        const before = learnDates(prerequisite).at(-1);
        const first = learnDates(slug)[0];
        if (before && first) expect(before < first).toBe(true);
      }
    }
    for (const week of schedule.weeks.slice(0, 12)) {
      const kinds = week.tasks.map((task) => task.kind);
      expect(kinds.filter((kind) => kind === "CHECKPOINT")).toHaveLength(1);
      expect(kinds).toEqual(expect.arrayContaining(["PRACTICE", "PROJECT", "REVISION"]));
    }
    expect(tasks.filter((task) => task.kind === "INTERVIEW").length).toBeGreaterThanOrEqual(6);
  });

  it("gives larger gaps more time, never equal shares", () => {
    const { minutesBySkill } = buildSchedule(input({ skills: weighSkills(requiredSkills({ javascript: 70, react: 70 }), new Map()) }));
    const minutes = (slug: string) => minutesBySkill.get(slug) ?? 0;
    expect(minutes("rag")).toBeGreaterThan(minutes("redis"));
    expect(minutes("rag")).toBeGreaterThan(minutes("dsa"));
    expect(minutes("dsa")).toBeGreaterThan(minutes("ci-cd"));
    expect(minutes("llm-apis")).toBeGreaterThan(2 * minutes("javascript"));
  });

  it("leaves out the least valuable skills when time is short, but keeps prerequisites", () => {
    const { minutesBySkill } = buildSchedule(input({ endDate: "2027-01-14" }));
    expect(minutesBySkill.size).toBeLessThan(25);
    for (const slug of minutesBySkill.keys()) {
      for (const prerequisite of allPrerequisites(slug)) if (role?.skills[prerequisite]) expect(minutesBySkill.has(prerequisite)).toBe(true);
    }
  });

  it("follows the study style and the user's focus", () => {
    const learnMinutes = (studyStyle: ScheduleInput["studyStyle"]) =>
      allTasks(buildSchedule(input({ studyStyle }))).reduce((sum, task) => sum + (task.kind === "LEARN" ? task.minutes : 0), 0);
    expect(learnMinutes("HANDS_ON")).toBeLessThan(learnMinutes("BALANCED"));
    expect(learnMinutes("BALANCED")).toBeLessThan(learnMinutes("THEORY_FIRST"));
    const focused = buildSchedule(input({ skills: weighSkills(requiredSkills(), new Map([["rag", "MORE"], ["redis", "SKIP"]])) }));
    expect(focused.minutesBySkill.has("redis")).toBe(false);
    expect(focused.minutesBySkill.get("rag")).toBeGreaterThan(buildSchedule(input()).minutesBySkill.get("rag") ?? 0);
  });
});
