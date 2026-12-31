import type { AssessmentDetail, AssessmentResultsResponse } from "@careerpilot/shared-types";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { setAiProviderForTesting } from "../src/ai";
import type { AiProvider } from "../src/ai/provider";
import { createApp } from "../src/app";
import { AppError } from "../src/lib/errors";
import { prisma } from "../src/lib/prisma";
import { QUESTION_BANK } from "../src/modules/assessment/question-bank";
import { storedQuestionsSchema } from "../src/modules/assessment/stored-assessment";
import { SKILL_CATALOGUE } from "../src/modules/skills/catalogue";
import { fakeAi, resetDatabase, signUp, skillIdsBySlug, type Client } from "./helpers";

const app = createApp();
beforeEach(resetDatabase);
afterEach(() => setAiProviderForTesting(null));
afterAll(() => prisma.$disconnect());

/** Marks the first rubric point as met and the rest as missed. */
const useFakeGrader = () =>
  setAiProviderForTesting({
    generateStructured: async ({ schema }: { schema: { parse: (value: unknown) => unknown } }) =>
      schema.parse({ grades: [{ id: "react-4", points: [{ index: 0, met: true }, { index: 1, met: false }], feedback: "Add more detail." }] }),
  } as unknown as AiProvider);

const start = async (client: Client, slugs: string[], includeWritten = false): Promise<AssessmentDetail> => {
  const ids = await skillIdsBySlug();
  const response = await client.post("/assessments").send({ skillIds: slugs.map((slug) => ids[slug]), includeWritten });
  expect(response.status).toBe(201);
  return response.body.assessment;
};

/** Reads the key from the database, because the API must not reveal it. */
const answersFor = async (id: string, correctIds: (questionId: string) => boolean): Promise<Record<string, string>> => {
  const row = await prisma.assessment.findUniqueOrThrow({ where: { id } });
  return Object.fromEntries(
    storedQuestionsSchema.parse(row.questions).flatMap((question) => {
      if (question.type !== "MULTIPLE_CHOICE") return [];
      const wrong = question.options.find((option) => option.id !== question.correctOptionId)?.id ?? "";
      return [[question.id, correctIds(question.id) ? question.correctOptionId : wrong]];
    }),
  );
};

const save = (client: Client, id: string, answers: Record<string, string>) => client.put(`/assessments/${id}/answers`).send({ answers });

const complete = async (client: Client, slugs: string[], correct: (questionId: string) => boolean): Promise<AssessmentResultsResponse> => {
  const { id } = await start(client, slugs);
  await save(client, id, await answersFor(id, correct)).expect(204);
  return (await client.post(`/assessments/${id}/submit`).send({}).expect(200)).body;
};

describe("question bank", () => {
  it("covers only known skills, with three difficulty levels each", () => {
    const slugs = new Set(SKILL_CATALOGUE.map((skill) => skill.slug));
    expect(Object.keys(QUESTION_BANK)).toHaveLength(25);
    for (const [slug, entries] of Object.entries(QUESTION_BANK)) {
      expect(slugs).toContain(slug);
      expect(entries.flatMap((entry) => (entry.type === "MULTIPLE_CHOICE" ? [entry.difficulty] : []))).toEqual([1, 2, 3]);
    }
  });

  it("has distinct options and complete rubrics", () => {
    for (const entry of Object.values(QUESTION_BANK).flat()) {
      if (entry.type === "MULTIPLE_CHOICE") expect(new Set([entry.correct, ...entry.wrong]).size).toBe(4);
      else expect(entry.rubric.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("taking an assessment", () => {
  it("never sends the answer key before submission", async () => {
    const client = await signUp(app);
    const assessment = await start(client, ["react", "docker"]);
    expect(assessment.questions).toHaveLength(6);
    for (const body of [assessment, (await client.get(`/assessments/${assessment.id}`)).body, (await client.get("/assessments")).body]) {
      expect(JSON.stringify(body)).not.toMatch(/correctOptionId|explanation|rubric|points/);
    }
    expect((await client.get(`/assessments/${assessment.id}/results`)).status).toBe(409);
  });

  it("weights harder questions and records evidence", async () => {
    const client = await signUp(app);
    const results = await complete(client, ["react", "docker"], (id) => id === "react-3" || id.startsWith("docker"));
    expect(results.skills).toMatchObject([
      { name: "React", score: 50, confidence: "MEDIUM", gradedBy: "RULES", questionsGraded: 3, previousScore: null },
      { name: "Docker", score: 100 },
    ]);
    expect(results.assessment).toMatchObject({ status: "SUBMITTED", averageScore: 75, answeredCount: 6 });
    expect(results.questions[0]).toMatchObject({ outcome: "INCORRECT", explanation: expect.any(String), correctOptionId: expect.any(String) });
    const { skills } = (await client.get("/skills/me")).body;
    expect(skills).toMatchObject([{ slug: "react", assessedLevel: 50, selfRating: null }, { slug: "docker", assessedLevel: 100 }]);
  });

  it("keeps history, and lowers confidence when questions repeat", async () => {
    const client = await signUp(app);
    const first = await complete(client, ["react"], () => false);
    const second = await complete(client, ["react"], () => true);
    expect(second.skills).toMatchObject([{ score: 100, previousScore: 0, confidence: "LOW" }]);
    expect(await prisma.assessmentResult.count()).toBe(2);
    const reread = (await client.get(`/assessments/${first.assessment.id}/results`)).body;
    expect(reread).toEqual(first);
  });

  it("counts blank answers as zero", async () => {
    const client = await signUp(app);
    const { id } = await start(client, ["react"]);
    const { body } = await client.post(`/assessments/${id}/submit`).send({});
    expect(body.skills[0].score).toBe(0);
    expect(body.questions[0]).toMatchObject({ outcome: "UNANSWERED", answer: null });
  });

  it("merges overlapping saves", async () => {
    const client = await signUp(app);
    const { id } = await start(client, ["react"]);
    await Promise.all(["react-1", "react-2", "react-3"].map((question) => save(client, id, { [question]: "option-1" }).expect(204)));
    expect((await client.get(`/assessments/${id}`)).body.assessment.answeredCount).toBe(3);
  });

  it("rejects answers that do not belong", async () => {
    const client = await signUp(app);
    const { id } = await start(client, ["react"]);
    expect((await save(client, id, { "docker-1": "option-1" })).status).toBe(400);
    expect((await save(client, id, { "react-1": "option-9" })).status).toBe(400);
  });

  it("scores once when submitted twice at the same time, and then stays closed", async () => {
    const client = await signUp(app);
    const { id } = await start(client, ["react"]);
    const statuses = (await Promise.all([1, 2, 3].map(() => client.post(`/assessments/${id}/submit`).send({})))).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 409, 409]);
    expect(await prisma.assessmentResult.count()).toBe(1);
    expect((await save(client, id, { "react-1": "option-1" })).status).toBe(409);
  });

  it("allows one unfinished assessment, which can be discarded", async () => {
    const client = await signUp(app);
    const { id } = await start(client, ["react"]);
    const second = await client.post("/assessments").send({ skillIds: [(await skillIdsBySlug()).docker] });
    expect(second.body.error.code).toBe("ASSESSMENT_IN_PROGRESS");
    await client.post(`/assessments/${id}/abandon`).expect(204);
    await start(client, ["docker"]);
  });

  it("rejects skills without questions", async () => {
    const client = await signUp(app);
    const response = await client.post("/assessments").send({ skillIds: [(await skillIdsBySlug()).git] });
    expect(response.status).toBe(400);
  });

  it("hides other users' assessments", async () => {
    const ada = await signUp(app);
    const alan = await signUp(app, "alan@example.com");
    const { id } = await start(ada, ["react"]);
    expect((await alan.get(`/assessments/${id}`)).status).toBe(404);
    expect((await alan.get(`/assessments/${id}/results`)).status).toBe(404);
    expect((await save(alan, id, { "react-1": "option-1" })).status).toBe(404);
    expect((await alan.post(`/assessments/${id}/submit`).send({})).status).toBe(404);
    expect((await alan.post(`/assessments/${id}/abandon`)).status).toBe(404);
    expect((await alan.get("/assessments")).body.assessments).toEqual([]);
    expect((await ada.get("/assessments/not-an-id")).status).toBe(404);
  });
});

describe("written answers", () => {
  it("are refused up front when AI is not configured", async () => {
    const client = await signUp(app);
    const response = await client.post("/assessments").send({ skillIds: [(await skillIdsBySlug()).react], includeWritten: true });
    expect(response.status).toBe(503);
    expect(await prisma.assessment.count()).toBe(0);
  });

  it("are scored from the rubric points met", async () => {
    useFakeGrader();
    const client = await signUp(app);
    const { id, questions } = await start(client, ["react"], true);
    expect(questions.at(-1)).toMatchObject({ id: "react-4", type: "SHORT_ANSWER", options: null });
    await save(client, id, { ...(await answersFor(id, () => true)), "react-4": "I would use the Profiler." });
    const { body } = await client.post(`/assessments/${id}/submit`).send({});
    // 6 choice points, plus 1 of 4 rubric points on a 3-point question: 6.75 / 9.
    expect(body.skills[0]).toMatchObject({ score: 75, gradedBy: "MIXED", questionsGraded: 4 });
    expect(body.questions.at(-1)).toMatchObject({ outcome: "AI_GRADED", score: 25, feedback: "Add more detail." });
    expect(body.questions.at(-1).conceptsMissed).toHaveLength(3);
  });

  it("survive a grading failure and can be submitted without grading", async () => {
    useFakeGrader();
    const client = await signUp(app);
    const { id } = await start(client, ["react"], true);
    await save(client, id, { ...(await answersFor(id, () => true)), "react-4": "My answer" });
    setAiProviderForTesting(fakeAi({ generateStructured: async () => { throw new AppError(502, "AI_UNAVAILABLE", "Down."); } }));

    expect((await client.post(`/assessments/${id}/submit`).send({})).status).toBe(502);
    expect((await client.get(`/assessments/${id}`)).body.assessment).toMatchObject({ status: "IN_PROGRESS", answeredCount: 4 });
    const { body } = await client.post(`/assessments/${id}/submit`).send({ skipWritten: true });
    expect(body.skills[0]).toMatchObject({ score: 100, gradedBy: "RULES", questionsGraded: 3 });
    expect(body.questions.at(-1)).toMatchObject({ outcome: "NOT_GRADED", answer: "My answer", score: null });
  });
});
