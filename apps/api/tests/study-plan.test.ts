import type { StudyPlan, StudyPlanSummary, StudyWeekResponse } from "@careerpilot/shared-types";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiProviderForTesting } from "../src/ai";
import { AiRateLimitError, type AiProvider } from "../src/ai/provider";
import type { WeekRequest } from "../src/ai/write-study-week";
import { createApp } from "../src/app";
import { addDays, toIsoDate } from "../src/lib/dates";
import { AppError } from "../src/lib/errors";
import { prisma } from "../src/lib/prisma";
import { runPendingPlans } from "../src/modules/study-plan/plan-writer";
import { resetDatabase, signUp, signUpLearner, skillIdsBySlug, writeWeek, type Client } from "./helpers";

const onPlanQueued = vi.fn();
const app = createApp({ onPlanQueued });
const today = toIsoDate(new Date());

const requests: WeekRequest[] = [];
const sleep = vi.fn(async () => {});

/** `answer` can replace a reply by returning a value, or fail by throwing. */
const useFakeWriter = (answer: (request: WeekRequest, call: number) => unknown = () => undefined) =>
  setAiProviderForTesting({
    generateStructured: async ({ schema, input }: { schema: { parse: (value: unknown) => unknown }; input: string }) => {
      const request = JSON.parse(input) as WeekRequest;
      requests.push(request);
      return schema.parse(answer(request, requests.length) ?? writeWeek(request));
    },
  } as unknown as AiProvider);

const runWorker = () => runPendingPlans({ sleep, signal: new AbortController().signal });

beforeEach(async () => {
  await resetDatabase();
  requests.length = 0;
  vi.clearAllMocks();
  useFakeWriter();
});
afterEach(() => setAiProviderForTesting(null));
afterAll(() => prisma.$disconnect());

const createLearner = (email?: string) => signUpLearner(app, email);

const generate = async (client: Client): Promise<StudyPlanSummary> =>
  (await client.post("/study-plans/generate").send({ today }).expect(202)).body.plan;
const createActivePlan = async (client: Client): Promise<StudyPlan> => {
  await generate(client);
  await runWorker();
  return (await client.get("/study-plans/active").expect(200)).body.active;
};
const getWeek = async (client: Client, planId: string, number: number): Promise<StudyWeekResponse["week"]> =>
  (await client.get(`/study-plans/${planId}/weeks/${number}`).expect(200)).body.week;

describe("study preferences", () => {
  it("has defaults, saves changes and rejects an impossible weekday", async () => {
    const client = await signUp(app);
    const { body } = await client.get("/career-profile");
    expect(body.profile.preferences).toEqual({ studyStyle: "BALANCED", lightWeekday: 0, lightDayMode: "LIGHT", studyNotes: "" });
    const preferences = { studyStyle: "HANDS_ON", lightWeekday: 3, lightDayMode: "OFF", studyNotes: "Small projects" };
    expect((await client.put("/career-profile").send({ preferences }).expect(200)).body.profile.preferences).toEqual(preferences);
    await client.put("/career-profile").send({ preferences: { ...preferences, lightWeekday: 7 } }).expect(400);
  });
});

describe("preview", () => {
  it("explains the time per skill without AI and saves nothing", async () => {
    setAiProviderForTesting(null);
    const client = await createLearner();
    const { preview } = (await client.get(`/study-plans/preview?today=${today}`).expect(200)).body;
    expect(preview).toMatchObject({ startDate: today, endDate: addDays(today, 20), weekCount: 3 });
    expect(preview.priorities).toHaveLength(25);
    expect(preview.priorities.find((entry: { slug: string }) => entry.slug === "javascript")).toMatchObject({ level: 60, levelBasis: "ESTIMATED", gap: 20 });
    expect(await prisma.studyPlan.count()).toBe(0);
  });

  it("explains an unfinished profile, too little time and a wrong date", async () => {
    const newcomer = await signUp(app, "new@example.com");
    expect((await newcomer.get(`/study-plans/preview?today=${today}`).expect(409)).body.error.code).toBe("PROFILE_INCOMPLETE");
    const client = await createLearner();
    await client.get(`/study-plans/preview?today=${addDays(today, 5)}`).expect(400);
    await client.get("/study-plans/preview").expect(400);
    await prisma.careerProfile.updateMany({ data: { startDate: new Date(Date.now() - 16 * 86_400_000) } });
    expect((await client.get(`/study-plans/preview?today=${today}`).expect(409)).body.error.code).toBe("PLAN_TOO_SHORT");
  });
});

describe("generating a roadmap", () => {
  it("saves the schedule at once, writes one week per request, then activates it", async () => {
    const client = await createLearner();
    const queued = await generate(client);
    expect(queued).toMatchObject({ version: 1, status: "GENERATING", weekCount: 3, writtenWeekCount: 0 });
    expect(onPlanQueued).toHaveBeenCalledOnce();
    expect((await client.get("/study-plans/active")).body).toMatchObject({ active: null, unfinished: { id: queued.id } });
    expect((await getWeek(client, queued.id, 1)).milestone).toBeNull();

    await runWorker();
    expect(requests.map((request) => request.week)).toEqual([1, 2, 3]);
    const { active, unfinished } = (await client.get("/study-plans/active")).body;
    expect(unfinished).toBeNull();
    expect(active).toMatchObject({ id: queued.id, status: "ACTIVE", writtenWeekCount: 3, targetTitle: "AI Full Stack Engineer" });

    const week = await getWeek(client, active.id, 1);
    expect(week.milestone).toBe("Milestone 1");
    for (const task of week.tasks) {
      expect(task.objective && task.instructions && task.completionCriteria && task.title).toBeTruthy();
      expect(task.difficulty).toBe(task.kind === "REVISION" || task.kind === "CHECKPOINT" ? null : "MEDIUM");
    }
    const { modules } = (await client.get(`/study-plans/${active.id}/modules`)).body;
    for (const module of modules) expect(module.objectives).toEqual([`Know ${module.title}`]);
  });

  it("sends the AI the goal and levels, but not the user's name, email or salary", async () => {
    await createActivePlan(await createLearner());
    expect(requests[0]?.candidate).toEqual({
      targetJob: "AI Full Stack Engineer", currentRole: "Full Stack Developer", yearsExperience: 4, studyStyle: "BALANCED", notes: "",
    });
    expect(JSON.stringify(requests)).not.toMatch(/ada|lovelace|1500000/i);
    expect(requests[2]?.alreadyCovered.length).toBeGreaterThan(0);
  });

  it("refuses without a key, with an unfinished plan and with an active plan", async () => {
    const client = await createLearner();
    setAiProviderForTesting(null);
    const post = () => client.post("/study-plans/generate").send({ today });
    expect((await post()).body.error.code).toBe("AI_NOT_CONFIGURED");
    expect(await prisma.studyPlan.count()).toBe(0);
    useFakeWriter();
    const statuses = (await Promise.all([post(), post()])).map((response) => response.status).sort();
    expect(statuses).toEqual([202, 409]);
    expect((await post()).body.error.code).toBe("PLAN_IN_PROGRESS");
    await runWorker();
    expect((await post()).body.error.code).toBe("PLAN_CLOSED");
  });
});

describe("the background writer", () => {
  const pausedPlan = async (client: Client): Promise<StudyPlanSummary> => (await client.get("/study-plans/active")).body.unfinished;

  it("waits as long as the AI service asks, then continues", async () => {
    useFakeWriter((_request, call) => {
      if (call === 2) throw new AiRateLimitError(12);
    });
    const active = await createActivePlan(await createLearner());
    expect(active.writtenWeekCount).toBe(3);
    expect(sleep).toHaveBeenCalledExactlyOnceWith(13_000, expect.any(AbortSignal));
  });

  it("pauses at a daily limit, keeps the finished weeks and resumes from there", async () => {
    const client = await createLearner();
    useFakeWriter(({ week }) => {
      if (week === 2) throw new AiRateLimitError(3600);
    });
    const { id } = await generate(client);
    await runWorker();
    expect(sleep).not.toHaveBeenCalled();
    expect(await pausedPlan(client)).toMatchObject({ id, status: "PAUSED", writtenWeekCount: 1, pauseReason: expect.stringContaining("usage limit") });

    useFakeWriter();
    requests.length = 0;
    await client.post(`/study-plans/${id}/resume`).expect(202);
    await runWorker();
    expect(requests.map((request) => request.week)).toEqual([2, 3]);
    expect((await client.post(`/study-plans/${id}/resume`).expect(409)).body.error.code).toBe("PLAN_CLOSED");
  });

  it.each([
    ["a missing task", (request: WeekRequest) => ({ ...writeWeek(request), tasks: writeWeek(request).tasks.slice(1) })],
    ["an invented task", (request: WeekRequest) => ({ ...writeWeek(request), tasks: writeWeek(request).tasks.map((task, index) => (index === 0 ? { ...task, id: "x" } : task)) })],
    ["a repeated task", (request: WeekRequest) => ({ ...writeWeek(request), tasks: writeWeek(request).tasks.map((task) => ({ ...task, id: "t1" })) })],
    ["empty text", (request: WeekRequest) => ({ ...writeWeek(request), milestone: "  " })],
  ])("rejects an answer with %s and pauses after three attempts", async (_name, answer) => {
    useFakeWriter(answer);
    const client = await createLearner();
    await generate(client);
    await runWorker();
    expect(requests).toHaveLength(3);
    expect(await pausedPlan(client)).toMatchObject({ status: "PAUSED", writtenWeekCount: 0 });
    expect(await prisma.dailyTask.count({ where: { title: { startsWith: "W1" } } })).toBe(0);
  });

  it("recovers from one unusable answer and shortens text that is too long", async () => {
    useFakeWriter((request, call) => {
      if (call === 1) throw new AppError(502, "AI_UNAVAILABLE", "No answer");
      return { ...writeWeek(request), milestone: "x".repeat(5000) };
    });
    const active = await createActivePlan(await createLearner());
    expect(active.weeks[0]?.milestone).toHaveLength(400);
  });

  it("hides the details of an unexpected failure", async () => {
    useFakeWriter(() => {
      throw new Error("secret");
    });
    const client = await createLearner();
    await generate(client);
    await runWorker();
    expect((await pausedPlan(client)).pauseReason).toMatch(/^Something went wrong/);
  });

  it("leaves a plan alone while another worker holds it, and takes over when the lease ends", async () => {
    const client = await createLearner();
    const { id } = await generate(client);
    const hold = (leaseExpiresAt: Date) =>
      prisma.studyPlan.update({ where: { id }, data: { leaseToken: "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11", leaseExpiresAt } });
    await hold(new Date(Date.now() + 60_000));
    await runWorker();
    expect(requests).toHaveLength(0);
    await hold(new Date(Date.now() - 1000));
    await runWorker();
    expect(requests).toHaveLength(3);
  });

  it("stops without saving when the plan is discarded while a week is being written", async () => {
    const client = await createLearner();
    const { id } = await generate(client);
    let discarded: Promise<unknown> | undefined;
    setAiProviderForTesting({
      generateStructured: async ({ input }: { input: string }) => {
        discarded ??= client.post(`/study-plans/${id}/discard`).expect(204);
        await discarded;
        requests.push(JSON.parse(input));
        return writeWeek(JSON.parse(input));
      },
    } as unknown as AiProvider);
    await runWorker();
    expect(requests).toHaveLength(1);
    expect(await prisma.studyPlan.count()).toBe(0);
    expect(await prisma.dailyTask.count()).toBe(0);
  });
});

describe("changing a roadmap", () => {
  it("rewrites one week in a new version and keeps the old one", async () => {
    const client = await createLearner();
    const first = await createActivePlan(client);
    const before = { one: await getWeek(client, first.id, 1), two: await getWeek(client, first.id, 2) };
    requests.length = 0;
    useFakeWriter((request) => ({ ...writeWeek(request), milestone: "Easier" }));
    const revise = { type: "REWRITE_WEEK", weekNumber: 2, instructions: "Make it easier" };
    await client.post(`/study-plans/${first.id}/revise`).send(revise).expect(202);
    expect((await client.get("/study-plans/active")).body.active.id).toBe(first.id);
    await runWorker();

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ week: 2, request: "Make it easier", modules: [] });
    expect(requests[0]?.tasks[0]?.currentTitle).toMatch(/^W2/);
    const second: StudyPlan = (await client.get("/study-plans/active")).body.active;
    expect(second).toMatchObject({ version: 2, reason: "Week 2 rewritten" });
    const withoutIds = (week: StudyWeekResponse["week"]) => week.tasks.map(({ id: _id, moduleId: _moduleId, ...task }) => task);
    expect(withoutIds(await getWeek(client, second.id, 1))).toEqual(withoutIds(before.one));
    expect((await getWeek(client, second.id, 2)).milestone).toBe("Easier");
    expect(await getWeek(client, first.id, 2)).toEqual(before.two);
    const { plans } = (await client.get("/study-plans")).body;
    expect(plans.map((plan: StudyPlanSummary) => [plan.version, plan.status])).toEqual([[2, "ACTIVE"], [1, "ARCHIVED"]]);
    await client.post(`/study-plans/${first.id}/revise`).send(revise).expect(409);
  });

  it("rebuilds from current levels with the user's focus and request", async () => {
    const client = await createLearner();
    const first = await createActivePlan(client);
    const ids = await skillIdsBySlug();
    await prisma.userSkill.create({ data: { userId: client.userId, skillId: ids.typescript ?? "", assessedLevel: 90, confidence: "HIGH" } });
    requests.length = 0;
    const focus = [{ skillId: ids.rag, focus: "MORE" }, { skillId: ids.python, focus: "SKIP" }];
    await client.post(`/study-plans/${first.id}/revise`).send({ type: "REBUILD", today, instructions: "Use Fastify", focus }).expect(202);
    await runWorker();
    const { active } = (await client.get("/study-plans/active")).body;
    const priority = (slug: string) => active.priorities.find((entry: { slug: string }) => entry.slug === slug);
    expect(active.instructions).toBe("Use Fastify");
    expect(priority("typescript")).toMatchObject({ level: 90, levelBasis: "MEASURED", gap: 0, plannedMinutes: 0 });
    expect(priority("python")).toMatchObject({ focus: "SKIP", plannedMinutes: 0 });
    expect(priority("rag").focus).toBe("MORE");
    expect(requests.every((request) => request.request === "Use Fastify")).toBe(true);
  });

  it("rejects an unknown week, an empty request and a repeated skill", async () => {
    const client = await createLearner();
    const { id } = await createActivePlan(client);
    const ids = await skillIdsBySlug();
    const post = (body: object) => client.post(`/study-plans/${id}/revise`).send(body);
    await post({ type: "REWRITE_WEEK", weekNumber: 40, instructions: "Easier" }).expect(404);
    await post({ type: "REWRITE_WEEK", weekNumber: 1, instructions: " " }).expect(400);
    await post({ type: "REBUILD", today, instructions: "", focus: [{ skillId: ids.rag, focus: "MORE" }, { skillId: ids.rag, focus: "SKIP" }] }).expect(400);
    expect(await prisma.studyPlan.count()).toBe(1);
  });
});

describe("ownership", () => {
  it("answers 404 for every route of another user's roadmap", async () => {
    const { id } = await createActivePlan(await createLearner());
    const other = await createLearner("grace@example.com");
    for (const path of ["", "/modules", "/weeks/1"]) await other.get(`/study-plans/${id}${path}`).expect(404);
    await other.post(`/study-plans/${id}/revise`).send({ type: "REBUILD", today, instructions: "", focus: [] }).expect(404);
    await other.post(`/study-plans/${id}/resume`).expect(404);
    await other.post(`/study-plans/${id}/discard`).expect(404);
    expect((await other.get("/study-plans")).body.plans).toEqual([]);
    expect((await other.get("/study-plans/active")).body).toEqual({ active: null, unfinished: null });
  });

  it("keeps a finished roadmap from being discarded", async () => {
    const client = await createLearner();
    const { id } = await createActivePlan(client);
    await client.post(`/study-plans/${id}/discard`).expect(409);
  });
});
