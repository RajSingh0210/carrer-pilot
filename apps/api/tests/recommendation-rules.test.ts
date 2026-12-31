import { describe, expect, it } from "vitest";
import { planCatchUp, planReinforcement, type Pace, type PlanTask } from "../src/modules/recommendations/plan-changes";
import { findRecommendations, type PlanSignals, type Signals, type SkillEvidence } from "../src/modules/recommendations/rules";

/** A Monday. The light day is Sunday. */
const TODAY = "2027-01-04";
const PACE: Pace = { startDate: "2026-12-28", endDate: "2027-01-31", dailyMinutesMax: 300, lightWeekday: 0, lightDayMode: "LIGHT" };

let nextId = 0;
const task = (date: string, slug: string, options: Partial<PlanTask> = {}): PlanTask => ({
  trackingId: `${slug}-${date}-${nextId++}`, weekNumber: date < TODAY ? 1 : date <= "2027-01-10" ? 2 : 3, date, position: 0, kind: "LEARN", minutes: 270, skillSlugs: [slug],
  title: slug, status: "TODO", priority: "MEDIUM", ...options,
});
const planOf = (tasks: PlanTask[], extra: Partial<PlanSignals> = {}): PlanSignals => ({
  ...PACE, id: "plan", plannedLevels: new Map(), tasks: tasks.map((entry) => ({ completedOn: null, actualSeconds: 0, ...entry })), ...extra,
});
const skill = (slug: string, options: Partial<SkillEvidence> = {}): SkillEvidence => ({
  slug, name: slug, isAssessable: true, assessedLevel: null, lastAssessedOn: null, scores: [], struggledOn: [], recentMistakes: [], ...options,
});
const score = (value: number, id = `s${value}`) => ({ id, source: "Practice" as const, date: "2027-01-02", score: value });
const kindsOf = (signals: Omit<Signals, "today">) => findRecommendations({ today: TODAY, ...signals }).map(({ kind }) => kind);

describe("extra practice for a weak skill", () => {
  it("uses free time on the next two study days", () => {
    const changes = planReinforcement([task("2027-01-05", "docker"), task("2027-01-06", "docker")], PACE, TODAY, "embeddings");
    expect(changes).toEqual([
      { type: "ADD", kind: "REVISION", slug: "embeddings", date: "2027-01-05", minutes: 30 },
      { type: "ADD", kind: "PRACTICE", slug: "embeddings", date: "2027-01-06", minutes: 30 },
    ]);
  });

  it("shortens the longest block on a full day, and never exceeds the daily limit", () => {
    const tasks = [task("2027-01-05", "docker", { minutes: 200 }), task("2027-01-05", "aws", { minutes: 100, position: 1 }), task("2027-01-06", "docker", { minutes: 300 })];
    const changes = planReinforcement(tasks, PACE, TODAY, "embeddings");
    expect(changes.filter(({ type }) => type === "SHORTEN")).toMatchObject([{ trackingId: tasks[0]?.trackingId, minutes: 170 }, { minutes: 270 }]);
  });

  it("moves topics that build on it to later in the same week, in their original order", () => {
    const tasks = [
      task("2027-01-05", "rag", { minutes: 150 }), task("2027-01-05", "rag", { minutes: 120, kind: "PRACTICE", position: 1 }),
      task("2027-01-06", "rag", { minutes: 220 }), task("2027-01-06", "dsa", { minutes: 50, kind: "PRACTICE", position: 1 }),
      task("2027-01-07", "docker"), task("2027-01-08", "docker"), task("2027-01-11", "aws"),
    ];
    const moves = planReinforcement(tasks, PACE, TODAY, "embeddings").flatMap((change) => (change.type === "MOVE" ? [change] : []));
    const moved = new Map(moves.map((change) => [change.trackingId, change]));
    expect(tasks.map(({ trackingId, date }) => moved.get(trackingId)?.date ?? date)).toEqual([
      "2027-01-07", "2027-01-07", "2027-01-08", "2027-01-06", "2027-01-05", "2027-01-06", "2027-01-11",
    ]);
    // The 220-minute slot stays a 220-minute slot.
    expect(moved.get(tasks[5]?.trackingId ?? "")?.minutes).toBe(220);
  });

  it("leaves days that have already been started alone", () => {
    const tasks = [task("2027-01-05", "rag", { status: "DONE" }), task("2027-01-06", "docker"), task("2027-01-07", "docker")];
    expect(planReinforcement(tasks, PACE, TODAY, "embeddings").every(({ type }) => type === "ADD")).toBe(true);
  });

  it("offers nothing when the roadmap is over", () => {
    expect(planReinforcement([], { ...PACE, endDate: TODAY }, TODAY, "rag")).toEqual([]);
  });
});

describe("catching up", () => {
  it("prefers free time, then replaces less important work, but never a checkpoint", () => {
    const late = task("2026-12-30", "rag", { minutes: 110, priority: "HIGH" });
    expect(planCatchUp([late, task(TODAY, "docker"), task("2027-01-05", "docker", { minutes: 150 })], PACE, TODAY).changes).toMatchObject([
      { type: "MOVE", date: "2027-01-05" },
    ]);
    const days = Array.from({ length: 14 }, (_, index) => `2027-01-${String(4 + index).padStart(2, "0")}`);
    const full = days.map((date) => task(date, "react", { minutes: 300, priority: "HIGH" }));
    const low = task("2027-01-06", "redis", { minutes: 120, priority: "LOW" });
    const checkpoint = task("2027-01-05", "react", { minutes: 120, kind: "CHECKPOINT", priority: "HIGH" });
    const result = planCatchUp([late, low, checkpoint, ...full.map((entry) => (["2027-01-05", "2027-01-06"].includes(entry.date) ? { ...entry, minutes: 180 } : entry))], PACE, TODAY);
    expect(result.changes).toEqual([
      { type: "SKIP", trackingId: low.trackingId, date: "2027-01-06" },
      { type: "MOVE", trackingId: late.trackingId, fromDate: "2026-12-30", date: "2027-01-06", minutes: 110 },
    ]);
    expect(planCatchUp([late, ...full], PACE, TODAY)).toMatchObject({ changes: [], unplaced: [{ trackingId: late.trackingId }] });
  });

  it("keeps days off free", () => {
    const late = task("2027-01-02", "rag", { minutes: 60, priority: "HIGH" });
    const full = ["04", "05", "06", "07", "08", "09"].map((day) => task(`2027-01-${day}`, "react", { minutes: 300, priority: "HIGH" }));
    const dateWith = (lightDayMode: Pace["lightDayMode"]) => planCatchUp([late, ...full], { ...PACE, lightDayMode }, TODAY).changes[0]?.date;
    expect([dateWith("LIGHT"), dateWith("OFF")]).toEqual(["2027-01-10", "2027-01-11"]);
  });
});

describe("rules", () => {
  it("needs repeated evidence before calling a skill weak", () => {
    expect(kindsOf({ plan: null, skills: [skill("rag", { scores: [score(30)] })] })).toEqual([]);
    expect(kindsOf({ plan: null, skills: [skill("rag", { scores: [score(90), score(30), score(20)] })] })).toEqual([]);
    expect(kindsOf({ plan: null, skills: [skill("rag", { scores: [score(30), score(40)] })] })).toEqual(["REINFORCE"]);
    expect(kindsOf({ plan: null, skills: [skill("rag", { scores: [score(30)], struggledOn: ["2027-01-03"] })] })).toEqual(["REINFORCE"]);
    expect(kindsOf({ plan: null, skills: [skill("rag", { struggledOn: ["2027-01-03", "2027-01-02"] })] })).toEqual([]);
  });

  it("explains itself, and gets a new key with new evidence", () => {
    const run = (id: string) => findRecommendations({ today: TODAY, plan: null, skills: [skill("rag", { scores: [score(30, id), score(40)], recentMistakes: ["Chunk size"] })] })[0];
    expect(run("a")).toMatchObject({ evidence: ["Practice on 2 Jan: 30 out of 100", "Practice on 2 Jan: 40 out of 100", "Recent mistakes: Chunk size"], changes: [] });
    expect(run("a")?.key).not.toBe(run("b")?.key);
  });

  it("changes nothing while the roadmap still covers the skill", () => {
    const plan = planOf([task("2027-01-12", "rag")]);
    expect(findRecommendations({ today: TODAY, plan, skills: [skill("rag", { scores: [score(30), score(40)] })] })[0]).toMatchObject({
      changes: [], reason: expect.stringContaining("returns to it on 12 Jan"),
    });
  });

  it("puts foundations first", () => {
    const weak = { scores: [score(30), score(40)] };
    const found = findRecommendations({ today: TODAY, plan: null, skills: [skill("rag", { scores: [score(10), score(10)] }), skill("embeddings", weak)] });
    expect(found.map(({ slugs }) => slugs)).toEqual([["embeddings"], ["rag"]]);
  });

  it("asks for a rebuild only when a backlog does not fit or the levels were wrong", () => {
    const late = ["2026-12-29", "2026-12-30"].map((date) => task(date, "react", { minutes: 100 }));
    expect(kindsOf({ skills: [], plan: planOf(late.slice(0, 1)) })).toEqual([]);
    expect(kindsOf({ skills: [], plan: planOf(late) })).toEqual(["CATCH_UP"]);
    const [withRevision] = findRecommendations({ today: TODAY, skills: [], plan: planOf([...late, task("2026-12-29", "react", { kind: "REVISION" })]) });
    expect(withRevision?.evidence).toContain("1 missed revision session left out, because later sessions repeat them");
    expect(kindsOf({ skills: [], plan: planOf(late, { dailyMinutesMax: 60 }) })).toEqual(["REBUILD"]);
    // One of two fits: the rest is less than a day of work.
    const roomForOne = [task(TODAY, "react", { minutes: 150 }), ...Array.from({ length: 13 }, (_, index) => task(`2027-01-${String(5 + index).padStart(2, "0")}`, "react", { minutes: 300 }))];
    expect(kindsOf({ skills: [], plan: planOf([...late, ...roomForOne]) })).toEqual(["CATCH_UP"]);
    const slugs = ["react", "redis", "docker"];
    const measured = slugs.map((slug) => skill(slug, { assessedLevel: 70 }));
    expect(kindsOf({ skills: measured, plan: planOf([], { plannedLevels: new Map(slugs.map((slug) => [slug, 40])) }) })).toEqual(["REBUILD"]);
    expect(kindsOf({ skills: measured, plan: planOf([], { plannedLevels: new Map(slugs.map((slug) => [slug, 60])) }) })).toEqual([]);
  });

  it("suggests an assessment after the last session, and notices slow work", () => {
    const done = (index: number, actualSeconds = 0) => ({ ...task("2027-01-02", "react", { status: "DONE", minutes: 60 }), trackingId: `d${index}`, completedOn: "2027-01-02", actualSeconds });
    const sessions = [done(1), done(2)];
    expect(kindsOf({ skills: [skill("react", { lastAssessedOn: "2026-12-28" })], plan: planOf(sessions) })).toEqual(["MEASURE"]);
    expect(kindsOf({ skills: [skill("react", { lastAssessedOn: "2027-01-03" })], plan: planOf(sessions) })).toEqual([]);
    expect(kindsOf({ skills: [skill("react")], plan: planOf([...sessions, task("2027-01-09", "react")]) })).toEqual([]);
    expect(kindsOf({ skills: [], plan: planOf([1, 2, 3, 4, 5].map((index) => done(index, 6000))) })).toEqual(["PACE"]);
    expect(kindsOf({ skills: [], plan: planOf([1, 2, 3, 4, 5].map((index) => done(index, 3600))) })).toEqual([]);
  });
});
