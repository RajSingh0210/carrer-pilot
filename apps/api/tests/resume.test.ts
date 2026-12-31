import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiProviderForTesting } from "../src/ai";
import { redactContactDetails } from "../src/ai/analyse-resume";
import type { AiProvider } from "../src/ai/provider";
import { createApp } from "../src/app";
import { AppError } from "../src/lib/errors";
import { prisma } from "../src/lib/prisma";
import { matchSkillKeywords } from "../src/modules/resume/match-keywords";
import { fakeAi, createPdf, RESUME_LINES, resetDatabase, signUp, skillIdsBySlug, type Client } from "./helpers";

const app = createApp();
beforeEach(resetDatabase);
afterEach(() => setAiProviderForTesting(null));
afterAll(() => prisma.$disconnect());

const upload = (client: Client, file: Buffer, name = "resume.pdf") =>
  client.post("/career-profile/resume").attach("resume", file, { filename: name, contentType: "application/pdf" });

const uploadValid = async (client: Client) => upload(client, await createPdf(RESUME_LINES)).expect(201);

const aiReturning = (output: unknown) => {
  const generate = vi.fn(async ({ schema }: { schema: { parse: (value: unknown) => unknown } }) => schema.parse(output));
  setAiProviderForTesting({ generateStructured: generate } as unknown as AiProvider);
  return generate;
};

const project = { name: "Invoices", description: "PDF invoices", technologies: ["React"], responsibilities: "Everything", url: null };

describe("uploading a resume", () => {
  it("extracts and stores the text", async () => {
    const client = await signUp(app);
    const { resume } = (await uploadValid(client)).body;
    expect(resume).toMatchObject({ fileName: "resume.pdf", pageCount: 1, suggestions: null, confirmedAt: null });
    expect(resume.text).toContain("Analytical Engines Ltd");
    expect((await client.get("/career-profile/resume")).body.resume).toEqual(resume);
  });

  it.each([
    ["a file that only claims to be a PDF", async () => Buffer.from("MZ this is a program"), /isn't a PDF/],
    ["a damaged PDF", async () => Buffer.from("%PDF-1.7\nnothing useful here"), /damaged/],
    ["a PDF without text", () => createPdf([]), /scan/],
    ["too many pages", () => createPdf(RESUME_LINES, 16), /16 pages/],
    ["a file over 5 MB", async () => Buffer.alloc(5 * 1024 * 1024 + 1, "%PDF-"), /larger than 5 MB/],
  ])("rejects %s", async (_label, createFile, message) => {
    const client = await signUp(app);
    const response = await upload(client, await createFile());
    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({ code: "FILE_REJECTED", message: expect.stringMatching(message) });
    expect(await prisma.resume.count()).toBe(0);
  });

  it("rejects a request without a file or with an unexpected field", async () => {
    const client = await signUp(app);
    expect((await client.post("/career-profile/resume")).status).toBe(422);
    const wrongField = await client.post("/career-profile/resume").attach("other", Buffer.from("x"), "x.pdf");
    expect(wrongField.status).toBe(422);
  });

  it("keeps the old resume when a replacement is rejected, and can delete it", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    await upload(client, Buffer.from("nope"));
    expect((await client.get("/career-profile/resume")).body.resume.fileName).toBe("resume.pdf");
    await client.delete("/career-profile/resume").expect(204);
    expect((await client.get("/career-profile/resume")).body.resume).toBeNull();
  });
});

describe("analysing a resume", () => {
  it("says so when AI is not configured, and never invents a result", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    const response = await client.post("/career-profile/analyse").send({ method: "AI" });
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("AI_NOT_CONFIGURED");
    expect((await client.get("/career-profile/resume")).body.resume.suggestions).toBeNull();
  });

  it("suggests AI findings without touching the profile", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    const generate = aiReturning({
      currentRole: "Full Stack Developer",
      yearsExperience: 3.8,
      skills: [{ slug: "react", evidence: "invoice screens in React" }],
      otherSkills: ["Kafka", "react", "kafka"],
      projects: [{ ...project, url: "not a link" }],
    });
    const { resume } = (await client.post("/career-profile/analyse").send({ method: "AI" }).expect(200)).body;
    expect(resume.analysisMethod).toBe("AI");
    expect(resume.suggestions).toMatchObject({
      currentRole: "Full Stack Developer",
      yearsExperience: 4,
      skills: [{ name: "React", evidence: "invoice screens in React" }],
      otherSkills: ["kafka"],
      projects: [{ name: "Invoices", url: null }],
    });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ input: expect.not.stringContaining("ada@example.com") }));
    expect(await prisma.careerProfile.count()).toBe(0);
    expect(await prisma.userSkill.count()).toBe(0);
  });

  it("keeps the resume when the AI service fails", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    setAiProviderForTesting(fakeAi({ generateStructured: async () => { throw new AppError(502, "AI_UNAVAILABLE", "Down."); } }));
    expect((await client.post("/career-profile/analyse").send({ method: "AI" })).status).toBe(502);
    expect((await client.get("/career-profile/resume")).body.resume.text).toContain("Ada Lovelace");
  });

  it("finds skills by keyword without AI", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    const { resume } = (await client.post("/career-profile/analyse").send({ method: "KEYWORD" }).expect(200)).body;
    expect(resume.analysisMethod).toBe("KEYWORD");
    expect(resume.suggestions.skills.map((skill: { name: string }) => skill.name)).toEqual([
      "TypeScript", "React", "Node.js", "Express", "REST APIs", "PostgreSQL", "Docker", "AWS",
    ]);
  });

  it("needs a resume first", async () => {
    const client = await signUp(app);
    expect((await client.post("/career-profile/analyse").send({ method: "KEYWORD" })).status).toBe(404);
  });
});

describe("confirming suggestions", () => {
  const nothing = { currentRole: null, yearsExperience: null, skills: [], otherSkills: [], projects: [] };

  it("adds what the user kept and leaves the rest of the profile alone", async () => {
    const client = await signUp(app);
    const { react } = await skillIdsBySlug();
    await client.put("/career-profile").send({
      personal: { fullName: "Ada", currentRole: "Engineer", yearsExperience: 2, currentSalary: null },
      projects: [project],
    });
    await uploadValid(client);
    await client.post("/career-profile/analyse").send({ method: "KEYWORD" });
    const input = {
      ...nothing,
      yearsExperience: 4,
      skills: [{ skillId: react, selfRating: "ADVANCED" }],
      projects: [{ ...project, name: "INVOICES" }, { ...project, name: "Auth service" }],
    };
    await client.post("/career-profile/resume/confirm").send(input).expect(200);

    const { profile } = (await client.get("/career-profile")).body;
    expect(profile).toMatchObject({ currentRole: "Engineer", yearsExperience: 4 });
    expect(profile.projects.map((item: { name: string }) => item.name)).toEqual(["Invoices", "Auth service"]);
    expect((await client.get("/skills/me")).body.skills).toMatchObject([{ slug: "react", selfRating: "ADVANCED" }]);
    expect((await client.get("/career-profile/resume")).body.resume.confirmedAt).toEqual(expect.any(String));
  });

  it("refuses before the resume is analysed", async () => {
    const client = await signUp(app);
    await uploadValid(client);
    const response = await client.post("/career-profile/resume/confirm").send(nothing);
    expect(response.body.error.code).toBe("RESUME_NOT_ANALYSED");
  });
});

describe("text helpers", () => {
  it("does not confuse names with everyday words or longer names", () => {
    const slugs = matchSkillKeywords("I express ideas and react quickly.\nJava, C++ and expressive prose").map((match) => match.slug);
    expect(slugs).toEqual([]);
    expect(matchSkillKeywords("MERN stack, CI/CD").map((match) => match.slug)).toEqual(["react", "nodejs", "express", "mongodb", "ci-cd"]);
  });

  it("removes contact details but keeps dates and numbers", () => {
    const text = redactContactDetails("a.b@mail.co.in, +91 98765 43210, (555) 123-4567, 2019 - 2024, 1200000 users");
    expect(text).toBe("[email], [phone], ([phone], 2019 - 2024, 1200000 users");
  });
});
