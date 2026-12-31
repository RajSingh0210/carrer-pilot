import type { DailyTask, ProgressDashboard, ProgressHistory, SkillProgress, StudySession, TodayResponse } from "@careerpilot/shared-types";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiProviderForTesting } from "../src/ai";
import type { AiProvider } from "../src/ai/provider";
import type { WeekRequest } from "../src/ai/write-study-week";
import { createApp } from "../src/app";
import { addDays, dateIn, mondayOf } from "../src/lib/dates";
import { prisma } from "../src/lib/prisma";
import { calculateStreak } from "../src/modules/progress/streak";
import { runPendingPlans } from "../src/modules/study-plan/plan-writer";
import { rankTask } from "../src/modules/tasks/task-view";
import { resetDatabase, signUp, signUpLearner, skillIdsBySlug, writeWeek, type Client } from "./helpers";

const app = createApp();
/** A Monday, so the first day has tasks. */
const START = "2027-01-04";

const setClock = (time: string) => vi.setSystemTime(new Date(time));
const passMinutes = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);

const requests: WeekRequest[] = [];
beforeEach(async () => {
  await resetDatabase();
  requests.length = 0;
  vi.useFakeTimers({ toFake: ["Date"] });
  setClock(`${START}T09:00:00Z`);
  setAiProviderForTesting({
    generateStructured: async ({ input }: { input: string }) => {
      const request = JSON.parse(input) as WeekRequest;
      requests.push(request);
      return writeWeek(request);
    },
  } as unknown as AiProvider);
});
afterEach(() => {
  vi.useRealTimers();
  setAiProviderForTesting(null);
});
afterAll(() => prisma.$disconnect());

const runWorker = () => runPendingPlans({ sleep: async () => {}, signal: new AbortController().signal });
const learnerWithPlan = async (email?: string): Promise<Client> => {
  const client = await signUpLearner(app, email);
  await client.post("/study-plans/generate").send({ today: START }).expect(202);
  await runWorker();
  return client;
};

const getToday = async (client: Client): Promise<TodayResponse> => (await client.get("/tasks/today").expect(200)).body;
const firstTask = async (client: Client): Promise<DailyTask> => {
  const [task] = (await getToday(client)).tasks;
  if (!task) throw new Error("No task today");
  return task;
};
const setStatus = async (client: Client, id: string, status: string): Promise<DailyTask> =>
  (await client.patch(`/tasks/${id}/status`).send({ status }).expect(200)).body.task;
const start = async (client: Client, taskId: string | null = null): Promise<StudySession> =>
  (await client.post("/study-sessions/start").send({ taskId }).expect(201)).body.session;
const act = async (client: Client, id: string, action: string, body?: object): Promise<StudySession> =>
  (await client.post(`/study-sessions/${id}/${action}`).send(body).expect(200)).body.session;
const getDashboard = async (client: Client): Promise<ProgressDashboard> => (await client.get("/progress/dashboard").expect(200)).body;
const getHistory = async (client: Client): Promise<ProgressHistory> => (await client.get("/progress/weekly").expect(200)).body;

describe("time zones", () => {
  it("knows the user's date, and refuses an unknown zone", async () => {
    const client = await signUp(app);
    setClock("2027-01-04T20:00:00Z");
    expect((await client.get("/auth/me")).body.user).toMatchObject({ timeZone: "UTC", today: "2027-01-04" });
    const { user } = (await client.patch("/auth/me").send({ timeZone: "Asia/Kolkata", email: "x@example.com" }).expect(200)).body;
    expect(user).toMatchObject({ timeZone: "Asia/Kolkata", today: "2027-01-05", email: "ada@example.com" });
    expect((await getToday(client)).today).toBe("2027-01-05");
    await client.patch("/auth/me").send({ timeZone: "Mars/Base" }).expect(400);
  });

  it("starts weeks on Monday", () => {
    expect(["2027-01-04", "2027-01-10", "2027-01-11"].map(mondayOf)).toEqual(["2027-01-04", "2027-01-04", "2027-01-11"]);
  });
});

describe("daily tasks", () => {
  it("separates today, overdue, upcoming and finished", async () => {
    const client = await learnerWithPlan();
    const today = await getToday(client);
    expect(today).toMatchObject({ today: START, hasPlan: true, overdueCount: 0, checkin: null });
    expect(today.tasks.length).toBeGreaterThan(1);
    const [first, second] = today.tasks;
    await setStatus(client, first?.id ?? "", "DONE");
    await setStatus(client, second?.id ?? "", "SKIPPED");

    setClock("2027-01-05T09:00:00Z");
    const list = async (view: string): Promise<DailyTask[]> => (await client.get(`/tasks?view=${view}`).expect(200)).body.tasks;
    expect((await list("finished")).map((task) => task.status).sort()).toEqual(["DONE", "SKIPPED"]);
    expect(await list("overdue")).toHaveLength(today.tasks.length - 2);
    expect((await getToday(client)).overdueCount).toBe(today.tasks.length - 2);
    expect((await list("upcoming")).every((task) => task.scheduledFor > "2027-01-05")).toBe(true);
    await client.get("/tasks?view=everything").expect(400);
  });

  it("is empty without a roadmap", async () => {
    const client = await signUp(app);
    expect(await getToday(client)).toMatchObject({ hasPlan: false, tasks: [] });
    expect((await client.get("/tasks?view=upcoming")).body.tasks).toEqual([]);
  });

  it("records the first day of completion and clears it when reopened", async () => {
    const client = await learnerWithPlan();
    const { id } = await firstTask(client);
    expect(await setStatus(client, id, "DONE")).toMatchObject({ status: "DONE", completedOn: START });
    setClock("2027-01-06T09:00:00Z");
    expect(await setStatus(client, id, "DONE")).toMatchObject({ completedOn: START });
    expect(await setStatus(client, id, "TODO")).toMatchObject({ status: "TODO", completedOn: null });
    await client.patch(`/tasks/${id}/status`).send({ status: "LATER" }).expect(400);
  });

  it("saves notes", async () => {
    const client = await learnerWithPlan();
    const { id } = await firstTask(client);
    expect((await client.put(`/tasks/${id}/notes`).send({ notes: " Read again " }).expect(200)).body.task.notes).toBe("Read again");
    await client.put(`/tasks/${id}/notes`).send({ notes: "x".repeat(2001) }).expect(400);
  });

  it("ranks tasks by their most important gap", () => {
    const skills = [{ slug: "rag", importance: 5, gap: 80 }, { slug: "aws", importance: 3, gap: 60 }, { slug: "redis", importance: 2, gap: 10 }];
    const rank = (kind: "LEARN" | "CHECKPOINT", ...skillSlugs: string[]) => rankTask({ kind, skillSlugs }, skills);
    expect([rank("LEARN", "rag"), rank("LEARN", "aws", "redis"), rank("LEARN", "redis"), rank("CHECKPOINT")]).toEqual(["HIGH", "MEDIUM", "LOW", "HIGH"]);
  });
});

describe("study timer", () => {
  it("counts running time without pauses", async () => {
    const client = await learnerWithPlan();
    const task = await firstTask(client);
    const { id } = await start(client, task.id);
    passMinutes(10);
    expect(await act(client, id, "pause")).toMatchObject({ status: "PAUSED", activeSeconds: 600 });
    passMinutes(30);
    expect((await client.get("/study-sessions/current")).body.session).toMatchObject({ activeSeconds: 600, task: { id: task.id } });
    await act(client, id, "resume");
    passMinutes(5);
    expect(await act(client, id, "stop")).toMatchObject({ status: "FINISHED", activeSeconds: 900 });
    expect((await client.get("/study-sessions/current")).body.session).toBeNull();
    expect((await firstTask(client)).actualSeconds).toBe(900);
  });

  it("allows one open timer, also when two start together", async () => {
    const client = await signUp(app);
    const begin = () => client.post("/study-sessions/start").send({ taskId: null });
    const responses = await Promise.all([begin(), begin()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await begin()).body.error.code).toBe("SESSION_OPEN");
  });

  it("rejects steps that do not fit the state", async () => {
    const client = await signUp(app);
    const { id } = await start(client);
    await client.post(`/study-sessions/${id}/resume`).expect(409);
    await act(client, id, "stop");
    for (const action of ["pause", "resume", "stop"]) await client.post(`/study-sessions/${id}/${action}`).expect(409);
    await client.delete(`/study-sessions/${id}`).expect(409);
    const second = await start(client);
    await client.delete(`/study-sessions/${second.id}`).expect(204);
    expect(await prisma.studySession.count()).toBe(1);
  });

  it("lets the user shorten a forgotten timer but never extend it", async () => {
    const client = await signUp(app);
    const forgotten = await start(client);
    passMinutes(600);
    expect((await act(client, forgotten.id, "stop", { activeSeconds: 3600 })).activeSeconds).toBe(3600);
    const short = await start(client);
    passMinutes(1);
    expect((await act(client, short.id, "stop", { activeSeconds: 99_999 })).activeSeconds).toBe(60);
  });

  it("counts a session for the day it started", async () => {
    const client = await signUp(app);
    setClock("2027-01-04T23:50:00Z");
    const { id } = await start(client);
    passMinutes(20);
    expect((await act(client, id, "stop")).studyDate).toBe("2027-01-04");
  });

  it("saves the timer when its task is finished, unless it ran for hours", async () => {
    const client = await learnerWithPlan();
    const [first, second] = (await getToday(client)).tasks;
    await start(client, first?.id);
    passMinutes(20);
    expect(await setStatus(client, first?.id ?? "", "DONE")).toMatchObject({ actualSeconds: 1200 });
    await start(client, second?.id);
    passMinutes(300);
    await setStatus(client, second?.id ?? "", "DONE");
    expect((await client.get("/study-sessions/current")).body.session).toMatchObject({ status: "RUNNING" });
  });
});

describe("check-in", () => {
  const checkin = { studied: "Closures", completed: "Two exercises", difficult: "", confidence: 3, needsRevision: true };

  it("keeps one a day, editable until the day ends", async () => {
    const client = await signUp(app);
    await client.put("/check-ins/today").send(checkin).expect(200);
    await client.put("/check-ins/today").send({ ...checkin, confidence: 4 }).expect(200);
    setClock("2027-01-05T09:00:00Z");
    await client.put("/check-ins/today").send(checkin).expect(200);
    const { checkins } = (await client.get("/check-ins")).body;
    expect(checkins).toEqual([{ ...checkin, date: "2027-01-05" }, { ...checkin, confidence: 4, date: START }]);
  });

  it("needs an answer and a valid confidence", async () => {
    const client = await signUp(app);
    const { fields } = (await client.put("/check-ins/today").send({ ...checkin, studied: " ", confidence: 6 }).expect(400)).body.error;
    expect(Object.keys(fields).sort()).toEqual(["confidence", "studied"]);
  });
});

describe("streak", () => {
  it.each([
    ["no study", [], null, 0],
    ["today only", ["2027-01-20"], null, 1],
    ["today not studied yet", ["2027-01-18", "2027-01-19"], null, 2],
    ["a missed day", ["2027-01-17", "2027-01-19", "2027-01-20"], null, 2],
    ["a planned Sunday off", ["2027-01-16", "2027-01-18", "2027-01-19", "2027-01-20"], 0, 4],
    ["study on the day off", ["2027-01-17", "2027-01-18", "2027-01-19"], 0, 3],
  ])("%s", (_name, dates, dayOff, expected) => {
    expect(calculateStreak(new Set(dates), "2027-01-20", dayOff)).toBe(expected);
  });
});

describe("progress", () => {
  it("adds up time, tasks, plan and streak", async () => {
    const client = await learnerWithPlan();
    const { tasks } = await getToday(client);
    const { id } = await start(client, tasks[0]?.id);
    passMinutes(30);
    await act(client, id, "stop");
    await setStatus(client, tasks[0]?.id ?? "", "DONE");
    const planned = tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
    const dashboard = await getDashboard(client);
    expect(dashboard).toMatchObject({ todaySeconds: 1800, weekSeconds: 1800, todayPlannedMinutes: planned, streakDays: 1, roadmap: { tasksDone: 1 } });
    expect(dashboard.weekPlannedMinutes).toBeGreaterThan(planned);
    // The plan starts today, a Monday, so nothing else was due yet.
    expect(dashboard.weekPlannedToDateMinutes).toBe(planned);
    expect(dashboard.milestone).toMatchObject({ weekNumber: 1, text: "Milestone 1", date: "2027-01-10" });

    setClock("2027-01-11T09:00:00Z");
    expect(await getDashboard(client)).toMatchObject({ todaySeconds: 0, weekSeconds: 0, streakDays: 0 });
    const history = await getHistory(client);
    expect(history).toMatchObject({ totalSeconds: 1800, totalTasksDone: 1 });
    expect(history.days).toHaveLength(30);
    expect(history.days.find((day) => day.date === START)).toMatchObject({ seconds: 1800, tasksDone: 1, completion: expect.any(Number) });
    expect(history.days.find((day) => day.date === addDays(START, -1))?.completion).toBeNull();
    expect(history.days.at(-1)).toMatchObject({ date: "2027-01-11", completion: expect.any(Number) });
    expect(history.weeks.at(-2)).toEqual({ startDate: START, seconds: 1800, tasksDone: 1 });

    // A smaller roadmap changes today's completion without any task changing status.
    await prisma.dailyTask.deleteMany({ where: { status: "TODO" } });
    expect((await getHistory(client)).days.at(-1)?.completion).toBe(100);
  });

  it("takes skill levels from assessments only", async () => {
    const client = await learnerWithPlan();
    const ids = await skillIdsBySlug();
    const task = await firstTask(client);
    const { id } = await start(client, task.id);
    passMinutes(60);
    await act(client, id, "stop");
    await setStatus(client, task.id, "DONE");
    const find = async (): Promise<SkillProgress | undefined> =>
      (await client.get("/progress/skills")).body.skills.find((skill: SkillProgress) => skill.name === task.skills[0]?.name);
    expect(await find()).toMatchObject({ level: null, gap: null, scores: [], studySeconds: 3600 });

    const skillId = ids[task.skills[0]?.slug ?? ""] ?? "";
    for (const score of [30, 55]) {
      passMinutes(1);
      await prisma.assessment.create({
        data: { userId: client.userId, status: "SUBMITTED", questions: [], results: { create: { skillId, score, confidence: "MEDIUM", gradedBy: "RULES", questionsGraded: 3, createdAt: new Date() } } },
      });
    }
    expect((await find())?.scores.map((entry) => entry.score)).toEqual([30, 55]);
  });
});

describe("progress across roadmap versions", () => {
  it("keeps finished work, notes and time when a week is rewritten, and counts them once", async () => {
    const client = await learnerWithPlan();
    const { tasks } = await getToday(client);
    const [done, during] = tasks;
    const { id } = await start(client, done?.id);
    passMinutes(15);
    await act(client, id, "stop");
    await setStatus(client, done?.id ?? "", "DONE");
    await client.put(`/tasks/${done?.id}/notes`).send({ notes: "Useful" }).expect(200);
    const planId = (await client.get("/study-plans/active")).body.active.id;
    requests.length = 0;
    await client.post(`/study-plans/${planId}/revise`).send({ type: "REWRITE_WEEK", weekNumber: 1, instructions: "Harder" }).expect(202);
    // Finished while the new version is still being written.
    await setStatus(client, during?.id ?? "", "DONE");
    await runWorker();

    expect(requests[0]?.tasks.map((task) => task.currentTitle)).not.toContain(done?.title);
    const after = (await getToday(client)).tasks;
    expect(after[0]).toMatchObject({ title: done?.title, status: "DONE", notes: "Useful", actualSeconds: 900 });
    expect(after[0]?.id).not.toBe(done?.id);
    expect(after[1]?.status).toBe("DONE");
    expect(await getHistory(client)).toMatchObject({ totalTasksDone: 2, totalSeconds: 900 });
    expect((await client.patch(`/tasks/${done?.id}/status`).send({ status: "TODO" }).expect(409)).body.error.code).toBe("PLAN_CLOSED");
  });
});

describe("ownership", () => {
  it("answers 404 for another user's tasks and timers", async () => {
    const client = await learnerWithPlan();
    const task = await firstTask(client);
    const session = await start(client, task.id);
    const other = await signUp(app, "grace@example.com");
    expect((await client.get(`/tasks/${task.id}`).expect(200)).body.task).toEqual(task);
    await other.get(`/tasks/${task.id}`).expect(404);
    await other.patch(`/tasks/${task.id}/status`).send({ status: "DONE" }).expect(404);
    await other.put(`/tasks/${task.id}/notes`).send({ notes: "x" }).expect(404);
    await other.post("/study-sessions/start").send({ taskId: task.id }).expect(404);
    for (const action of ["pause", "resume", "stop"]) await other.post(`/study-sessions/${session.id}/${action}`).expect(404);
    await other.delete(`/study-sessions/${session.id}`).expect(404);
    expect((await other.get("/study-sessions/current")).body.session).toBeNull();
    expect(await getHistory(other)).toMatchObject({ totalSeconds: 0, totalTasksDone: 0 });
    expect(dateIn("UTC")).toBe(START);
  });
});
