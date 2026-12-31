import type { MentorEvent, PracticeResults, Recommendation, TodayResponse } from "@careerpilot/shared-types";
import type { Response } from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiProviderForTesting } from "../src/ai";
import { trimHistory } from "../src/ai/mentor-reply";
import { AiRateLimitError, type TextRequest } from "../src/ai/provider";
import type { WeekRequest } from "../src/ai/write-study-week";
import { createApp } from "../src/app";
import { AppError } from "../src/lib/errors";
import { prisma } from "../src/lib/prisma";
import { runPendingPlans } from "../src/modules/study-plan/plan-writer";
import { fakeAi, resetDatabase, signUp, signUpLearner, skillIdsBySlug, writeWeek, type Client } from "./helpers";

const app = createApp();
let ids: Record<string, string>;
beforeEach(async () => {
  await resetDatabase();
  ids = await skillIdsBySlug();
});
afterEach(() => {
  setAiProviderForTesting(null);
  vi.useRealTimers();
});
afterAll(() => prisma.$disconnect());

/** Streams the pieces, then ends or fails. Records what the AI was sent. */
const mentorAi = (pieces: string[], failure?: Error) => {
  const requests: TextRequest[] = [];
  setAiProviderForTesting(
    fakeAi({
      streamText: async (request: TextRequest) => {
        requests.push(request);
        return (async function* () {
          yield* pieces;
          if (failure) throw failure;
        })();
      },
    }),
  );
  return requests;
};
const eventsOf = (response: Response): MentorEvent[] => response.text.trim().split("\n").map((line) => JSON.parse(line) as MentorEvent);
const chat = (client: Client, body: object) => client.post("/ai/mentor/chat").send({ conversationId: null, ...body });

const choice = (index: number) => ({ topic: `Topic ${index}`, prompt: `Question ${index}`, code: null, explanation: "Because.", correct: "right", wrong: ["a", "b", "c"] });
const written = (type: string) => ({ type, topic: `${type} topic`, prompt: `Write ${type}`, code: "```ts\nlet a = 1;\n```", rubric: ["One", "Two"], explanation: "Model answer" });
const QUIZ = { choiceQuestions: [1, 2, 3, 4, 5].map(choice), writtenQuestions: [written("CODING"), written("SHORT_ANSWER")] };

/** Answers each kind of request by its name. Rubric point 0 is always met, and point 1 never. */
const practiceAi = (quiz: object = QUIZ) => {
  const inputs: Record<string, unknown>[] = [];
  setAiProviderForTesting(
    fakeAi({
      generateStructured: async ({ name, input }: { name: string; input: string }) => {
        const parsed = JSON.parse(input);
        inputs.push(parsed);
        if (name === "practice_quiz") return quiz;
        if (name === "study_week") return writeWeek(parsed as WeekRequest);
        return { grades: parsed.map(({ id }: { id: string }) => ({ id, points: [{ index: 0, met: true }, { index: 1, met: false }], feedback: "Say more." })) };
      },
    }),
  );
  return inputs;
};
const newQuiz = (client: Client, body: object = {}) =>
  client.post("/practice").send({ skillId: ids.embeddings, topic: "", difficulty: "MEDIUM", format: "MIXED", ...body });
/** Practises a skill and gets every multiple-choice question wrong. */
const failQuiz = async (client: Client, slug: string) => {
  const { quiz } = (await newQuiz(client, { skillId: ids[slug], format: "MULTIPLE_CHOICE" }).expect(201)).body;
  await client.post(`/practice/${quiz.id}/submit`).expect(200);
  if (vi.isFakeTimers()) vi.setSystemTime(Date.now() + 60_000);
};

describe("mentor", () => {
  it("streams an answer, saves it and continues the conversation", async () => {
    const client = await signUpLearner(app);
    const requests = mentorAi(["Embeddings ", "are vectors."]);
    const events = eventsOf(await chat(client, { message: "What are embeddings?" }).expect(200).expect("Cache-Control", /no-transform/));
    expect(events.map(({ type }) => type)).toEqual(["delta", "delta", "done"]);
    const done = events.at(-1);
    if (done?.type !== "done") throw new Error("Not finished");
    expect(done.messages).toMatchObject([{ role: "USER", content: "What are embeddings?" }, { role: "ASSISTANT", content: "Embeddings are vectors." }]);

    await client.post("/ai/mentor/explain").send({ conversationId: done.conversationId, topic: "cosine similarity" }).expect(200);
    expect(requests[1]?.instructions).toContain("Knowledge check");
    expect(requests[1]?.messages.slice(1).map(({ content }) => content)).toEqual(["What are embeddings?", "Embeddings are vectors.", "Explain cosine similarity"]);
    const { conversation } = (await client.get(`/ai/mentor/conversations/${done.conversationId}`)).body;
    expect(conversation).toMatchObject({ title: "What are embeddings?", messages: { length: 4 } });
    expect((await client.get("/ai/mentor/conversations")).body.conversations).toHaveLength(1);
  });

  it("knows the goal and weak areas, but gets no personal details", async () => {
    const client = await signUpLearner(app);
    await prisma.userSkill.create({ data: { userId: client.userId, skillId: ids.rag ?? "", assessedLevel: 20 } });
    const requests = mentorAi(["Hi"]);
    await chat(client, { message: "Hello" }).expect(200);
    const background = JSON.parse(requests[0]?.messages[0]?.content.split("\n")[1] ?? "");
    expect(background).toMatchObject({ targetJob: "AI Full Stack Engineer", yearsExperience: 4, daysLeft: 21, weakAreas: [{ name: "RAG", level: 20 }] });
    expect(JSON.stringify(requests)).not.toMatch(/Ada|example\.com|1500000/);
  });

  it("saves nothing when the answer fails, before or during the stream", async () => {
    const client = await signUp(app);
    setAiProviderForTesting(fakeAi({ streamText: () => Promise.reject(new AiRateLimitError(20)) }));
    const refused = await chat(client, { message: "Hello" }).expect(503);
    expect(refused.body.error).toMatchObject({ code: "AI_RATE_LIMITED", message: expect.stringContaining("in 20 seconds") });

    mentorAi(["Half an"], new AppError(502, "AI_UNAVAILABLE", "Broken"));
    expect(eventsOf(await chat(client, { message: "Hello" }).expect(200))).toMatchObject([{ type: "delta" }, { type: "error", error: { code: "AI_UNAVAILABLE" } }]);
    mentorAi(["Half an"], new Error("secret detail"));
    expect((await chat(client, { message: "Hello" })).text).not.toContain("secret");
    expect(await prisma.aiConversation.count()).toBe(0);
  });

  it("works without a key by saying so", async () => {
    const client = await signUp(app);
    expect((await chat(client, { message: "Hello" }).expect(503)).body.error.code).toBe("AI_NOT_CONFIGURED");
    await chat(client, { message: "  " }).expect(400);
  });

  it("keeps conversations private", async () => {
    const [owner, other] = [await signUp(app), await signUp(app, "eve@example.com")];
    mentorAi(["Hi"]);
    const [, done] = eventsOf(await chat(owner, { message: "Hello" }));
    const id = done?.type === "done" ? done.conversationId : "";
    await other.get(`/ai/mentor/conversations/${id}`).expect(404);
    await other.delete(`/ai/mentor/conversations/${id}`).expect(404);
    await other.post("/ai/mentor/chat").send({ conversationId: id, message: "Hi" }).expect(404);
    await owner.delete(`/ai/mentor/conversations/${id}`).expect(204);
    await owner.get(`/ai/mentor/conversations/${id}`).expect(404);
  });

  it("sends only as much history as fits", () => {
    const long = Array.from({ length: 12 }, (_, index) => ({ role: "user" as const, content: `${index} ${"x".repeat(3000)}` }));
    const kept = trimHistory(long);
    expect(kept.at(-1)?.content.startsWith("11 ")).toBe(true);
    expect(kept.reduce((sum, { content }) => sum + content.length, 0)).toBeLessThanOrEqual(8000);
  });
});

describe("practice", () => {
  it("writes, grades and explains a quiz without changing the measured level", async () => {
    const client = await signUp(app);
    const inputs = practiceAi();
    const created = await newQuiz(client, { topic: "distance" }).expect(201);
    const { quiz } = created.body;
    expect(quiz.questions.map((question: { type: string }) => question.type)).toEqual(["MULTIPLE_CHOICE", "MULTIPLE_CHOICE", "MULTIPLE_CHOICE", "SHORT_ANSWER", "CODING"]);
    expect(quiz.questions[4].code).toBe("let a = 1;");
    expect(JSON.stringify(created.body)).not.toMatch(/correctOptionId|rubric|Because|Model answer/);
    await client.get(`/practice/${quiz.id}/results`).expect(409);

    const right = quiz.questions[0].options.find((option: { text: string }) => option.text === "right").id;
    const wrong = quiz.questions[1].options.find((option: { text: string }) => option.text !== "right").id;
    await client.put(`/practice/${quiz.id}/answers`).send({ answers: { "practice-1": right, "practice-2": wrong, "practice-4": "An answer" } }).expect(204);
    await client.put(`/practice/${quiz.id}/answers`).send({ answers: { "practice-1": "nope" } }).expect(400);

    const results: PracticeResults = (await client.post(`/practice/${quiz.id}/submit`).expect(200)).body;
    // 2 of 6 points for the choices, 1.5 of 3 for the short answer, 0 of 3 for the empty one.
    expect(results.quiz.score).toBe(29);
    expect(results.questions[3]).toMatchObject({ score: 50, conceptsMet: ["One"], conceptsMissed: ["Two"], feedback: "Say more." });
    expect(results.revise).toEqual(["Topic 2", "Topic 3", "SHORT_ANSWER topic", "CODING topic"]);
    expect(await prisma.userSkill.count({ where: { assessedLevel: { not: null } } })).toBe(0);
    await client.post(`/practice/${quiz.id}/submit`).expect(409);
    await client.delete(`/practice/${quiz.id}`).expect(409);

    await newQuiz(client).expect(201);
    expect(inputs.at(-1)).toMatchObject({ recentMistakes: ["Topic 2", "Topic 3", "SHORT_ANSWER topic", "CODING topic"], alreadyAsked: { length: 5 } });
    expect((await client.get("/practice")).body.quizzes).toHaveLength(2);
  });

  it.each([
    ["too few questions", { ...QUIZ, choiceQuestions: [choice(1)] }],
    ["two equal options", { ...QUIZ, choiceQuestions: [1, 2, 3].map((index) => ({ ...choice(index), wrong: ["right", "b", "c"] })) }],
    ["a missing kind", { ...QUIZ, writtenQuestions: [written("CODING"), written("CODING")] }],
  ])("refuses a quiz with %s", async (_label, quiz) => {
    const client = await signUp(app);
    practiceAi(quiz);
    expect((await newQuiz(client).expect(502)).body.error.code).toBe("AI_UNAVAILABLE");
    expect(await prisma.practiceQuiz.count()).toBe(0);
  });

  it("keeps the quiz open when grading fails, and can skip it", async () => {
    const client = await signUp(app);
    practiceAi();
    const { quiz } = (await newQuiz(client, { format: "SHORT_ANSWER" }).expect(502).then(() => newQuiz(client, { format: "MIXED" }).expect(201))).body;
    await client.put(`/practice/${quiz.id}/answers`).send({ answers: { "practice-4": "An answer" } }).expect(204);
    setAiProviderForTesting(fakeAi({ generateStructured: () => Promise.reject(new AiRateLimitError(5)) }));
    await client.post(`/practice/${quiz.id}/submit`).expect(503);
    const { questions } = (await client.post(`/practice/${quiz.id}/submit`).send({ skipWritten: true }).expect(200)).body;
    expect(questions[3].outcome).toBe("NOT_GRADED");
  });

  it("keeps quizzes private", async () => {
    const [owner, other] = [await signUp(app), await signUp(app, "eve@example.com")];
    practiceAi();
    const { quiz } = (await newQuiz(owner).expect(201)).body;
    await other.get(`/practice/${quiz.id}`).expect(404);
    await other.put(`/practice/${quiz.id}/answers`).send({ answers: {} }).expect(404);
    await other.post(`/practice/${quiz.id}/submit`).expect(404);
    await other.delete(`/practice/${quiz.id}`).expect(404);
    await owner.delete(`/practice/${quiz.id}`).expect(204);
  });

  it("evaluates one answer against a rubric", async () => {
    const client = await signUp(app);
    practiceAi();
    const { evaluation } = (await client.post("/ai/evaluate").send({ question: "Why?", rubric: ["One", "Two"], answer: "Because" }).expect(200)).body;
    expect(evaluation).toEqual({ score: 50, conceptsMet: ["One"], conceptsMissed: ["Two"], feedback: "Say more." });
    await client.post("/ai/evaluate").send({ question: "Why?", rubric: [], answer: "Because" }).expect(400);
  });
});

describe("recommendations", () => {
  const list = async (client: Client): Promise<Recommendation[]> => (await client.get("/recommendations").expect(200)).body.recommendations;
  const learnerWithPlan = async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-04T09:00:00Z"));
    const client = await signUpLearner(app);
    // Different levels give tasks different priorities. Git is left out, as it is no part of the role.
    const role = await prisma.targetRole.findUniqueOrThrow({ where: { slug: "ai-full-stack-engineer" }, include: { skills: { include: { skill: true }, orderBy: { skill: { position: "asc" } } } } });
    for (const [index, { skillId }] of role.skills.entries()) {
      const level = { assessedLevel: (index * 37) % 70 };
      await prisma.userSkill.upsert({ where: { userId_skillId: { userId: client.userId, skillId } }, create: { userId: client.userId, skillId, ...level }, update: level });
    }
    practiceAi();
    await client.post("/study-plans/generate").send({ today: "2027-01-04" }).expect(202);
    await runPendingPlans({ sleep: () => Promise.resolve(), signal: new AbortController().signal });
    return client;
  };

  it("adds practice for a weak skill in a new version, once", async () => {
    const client = await learnerWithPlan();
    await failQuiz(client, "git");
    expect((await list(client)).some(({ kind }) => kind === "REINFORCE")).toBe(false);
    await failQuiz(client, "git");
    const found = (await list(client)).find(({ kind }) => kind === "REINFORCE");
    expect(found).toMatchObject({ title: "Strengthen Git", skills: [{ slug: "git" }], evidence: { length: 3 } });
    expect(found?.changes.filter(({ type }) => type === "ADD").map(({ title }) => title)).toEqual(["Revise Git again", "Extra practice: Git"]);

    const before = await prisma.dailyTask.findMany({ where: { week: { plan: { status: "ACTIVE" } } } });
    await client.post(`/recommendations/${found?.id}/apply`).expect(204);
    await client.post(`/recommendations/${found?.id}/apply`).expect(409);

    const plans = await prisma.studyPlan.findMany({ orderBy: { version: "asc" }, include: { weeks: { include: { tasks: true } } } });
    expect(plans.map(({ status, reason }) => [status, reason])).toEqual([["ARCHIVED", "First roadmap"], ["ACTIVE", "Strengthen Git"]]);
    const after = plans[1]?.weeks.flatMap(({ tasks }) => tasks) ?? [];
    expect(after).toHaveLength(before.length + 2);
    expect(plans[0]?.weeks.flatMap(({ tasks }) => tasks)).toHaveLength(before.length);
    const minutes = Map.groupBy(after, (task) => task.scheduledFor.toISOString());
    for (const day of minutes.values()) {
      expect(day.reduce((sum, task) => sum + task.estimatedMinutes, 0)).toBeLessThanOrEqual(300);
      expect(day.map(({ position }) => position).sort()).toEqual(day.map((_, index) => index));
    }
    expect((await list(client)).some(({ kind }) => kind === "REINFORCE")).toBe(false);
    expect(await prisma.recommendationDecision.findMany()).toMatchObject([{ outcome: "APPLIED", title: "Strengthen Git" }]);

    await failQuiz(client, "git");
    expect((await list(client)).some(({ kind }) => kind === "REINFORCE")).toBe(true);
  });

  it("moves unfinished tasks forward and keeps finished ones", async () => {
    const client = await learnerWithPlan();
    const day: TodayResponse = (await client.get("/tasks/today")).body;
    await client.patch(`/tasks/${day.tasks[0]?.id}/status`).send({ status: "DONE" }).expect(200);
    vi.setSystemTime(new Date("2027-01-06T09:00:00Z"));
    const found = (await list(client)).find(({ kind }) => kind === "CATCH_UP" || kind === "REBUILD");
    expect(found?.evidence[0]).toMatch(/unfinished tasks from earlier days, the oldest from 4 Jan/);
    if (found?.kind !== "CATCH_UP") throw new Error("Expected room for the backlog");
    await client.post(`/recommendations/${found.id}/apply`).expect(204);
    const today: TodayResponse = (await client.get("/tasks/today")).body;
    expect(today.overdueCount).toBeLessThan(day.tasks.length - 1);
    expect((await client.get("/tasks?view=finished")).body.tasks.some((task: { title: string; status: string }) => task.title === day.tasks[0]?.title && task.status === "DONE")).toBe(true);
  });

  it("refuses what the user no longer sees, and stays private", async () => {
    const client = await learnerWithPlan();
    await failQuiz(client, "git");
    await failQuiz(client, "git");
    const found = (await list(client)).find(({ kind }) => kind === "REINFORCE");
    const other = await signUp(app, "eve@example.com");
    expect(await list(other)).toEqual([]);
    await other.post(`/recommendations/${found?.id}/apply`).expect(409);
    await client.post("/recommendations/abc/apply").expect(404);

    await failQuiz(client, "git");
    await client.post(`/recommendations/${found?.id}/apply`).expect(409);
    const [current] = await list(client);
    await client.post(`/recommendations/${current?.id}/dismiss`).expect(204);
    expect((await list(client)).some(({ kind }) => kind === "REINFORCE")).toBe(false);
    expect(await prisma.studyPlan.count()).toBe(1);
  });
});
