import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { seedReferenceData } from "../src/seed/reference-data";
import { resetDatabase, signUp, skillIdsBySlug } from "./helpers";

const app = createApp();
beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const personal = { fullName: "Ada King", currentRole: "Full Stack Developer", yearsExperience: 3.5, currentSalary: 900_000 };
const project = {
  name: "Invoice generator",
  description: "Creates PDF invoices",
  technologies: ["React", "Node.js"],
  responsibilities: "Built the API",
  url: "https://example.com/invoices",
};
const objective = async (slug = "ai-full-stack-engineer") => ({
  targetRoleId: (await prisma.targetRole.findUniqueOrThrow({ where: { slug } })).id,
  targetTitle: "AI Full Stack Engineer",
  targetSalary: 1_500_000,
  startDate: "2027-01-01",
  durationDays: 90,
  dailyMinutesMin: 240,
  dailyMinutesMax: 300,
});

describe("career profile", () => {
  it("starts empty and lists what is missing", async () => {
    const client = await signUp(app);
    const { profile } = (await client.get("/career-profile")).body;
    expect(profile).toMatchObject({ fullName: "Ada Lovelace", currentRole: null, projects: [], completedAt: null });
    expect(profile.missingSections).toEqual(["personal", "skills", "objective"]);
  });

  it("saves sections one at a time without losing earlier ones", async () => {
    const client = await signUp(app);
    await client.put("/career-profile").send({ personal }).expect(200);
    await client.put("/career-profile").send({ projects: [project] }).expect(200);
    await client.put("/career-profile").send({ objective: await objective() }).expect(200);
    const { profile } = (await client.get("/career-profile")).body;
    expect(profile).toMatchObject({
      ...personal,
      targetSalary: 1_500_000,
      startDate: "2027-01-01",
      targetRole: { slug: "ai-full-stack-engineer" },
      projects: [project],
    });
  });

  it("completes only when every section is present", async () => {
    const client = await signUp(app);
    const early = await client.post("/career-profile/complete");
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe("PROFILE_INCOMPLETE");

    const { react } = await skillIdsBySlug();
    await client.put("/career-profile").send({ personal, objective: await objective() }).expect(200);
    await client.put("/skills/me").send({ skills: [{ skillId: react, selfRating: "ADVANCED" }], otherSkills: [] }).expect(200);
    const done = await client.post("/career-profile/complete");
    expect(done.body.profile.completedAt).toEqual(expect.any(String));
  });

  it("names the invalid field, including inside a list", async () => {
    const client = await signUp(app);
    const response = await client.put("/career-profile").send({ projects: [project, { ...project, url: "javascript:alert(1)" }] });
    expect(response.status).toBe(400);
    expect(Object.keys(response.body.error.fields)).toEqual(["projects.1.url"]);
    expect(await prisma.project.count()).toBe(0);
  });

  it("rejects a role that does not exist", async () => {
    const client = await signUp(app);
    const unknown = { ...(await objective()), targetRoleId: "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11" };
    const response = await client.put("/career-profile").send({ objective: unknown });
    expect(response.status).toBe(400);
    expect(response.body.error.fields).toHaveProperty(["objective.targetRoleId"]);
  });

  it("keeps users apart", async () => {
    const ada = await signUp(app);
    const alan = await signUp(app, "alan@example.com");
    await ada.put("/career-profile").send({ personal, projects: [project] }).expect(200);
    const { profile } = (await alan.get("/career-profile")).body;
    expect(profile).toMatchObject({ email: "alan@example.com", currentRole: null, projects: [] });
  });
});

describe("skills", () => {
  it("lists the catalogue in order", async () => {
    const client = await signUp(app);
    const { skills } = (await client.get("/skills")).body;
    expect(skills).toHaveLength(28);
    expect(skills[0]).toMatchObject({ slug: "javascript", category: "PROGRAMMING_LANGUAGES", isAssessable: true });
  });

  it("shows role requirements, and leaves the gap unknown for self-rated skills", async () => {
    const client = await signUp(app);
    const { react, mongodb } = await skillIdsBySlug();
    await client.put("/career-profile").send({ objective: await objective() });
    const response = await client.put("/skills/me").send({
      skills: [{ skillId: react, selfRating: "EXPERT" }, { skillId: mongodb, selfRating: "WORKING" }],
      otherSkills: ["Kafka"],
    });
    const find = (slug: string) => response.body.skills.find((skill: { slug: string }) => skill.slug === slug);
    expect(response.body.skills).toHaveLength(26);
    expect(find("react")).toMatchObject({ selfRating: "EXPERT", assessedLevel: null, requiredLevel: 75, gap: null });
    expect(find("mongodb")).toMatchObject({ requiredLevel: null, gap: null });
    expect(response.body.otherSkills).toEqual(["Kafka"]);
  });

  it("keeps assessed levels when a self-rating is removed", async () => {
    const client = await signUp(app);
    const { react = "", git = "" } = await skillIdsBySlug();
    await prisma.userSkill.createMany({
      data: [
        { userId: client.userId, skillId: react, selfRating: "BASIC", assessedLevel: 60, confidence: "MEDIUM" },
        { userId: client.userId, skillId: git, selfRating: "BASIC" },
      ],
    });
    await client.put("/skills/me").send({ skills: [], otherSkills: [] }).expect(200);
    expect(await prisma.userSkill.findMany()).toMatchObject([{ skillId: react, selfRating: null, assessedLevel: 60 }]);
  });

  it("rejects an unknown skill", async () => {
    const client = await signUp(app);
    const skills = [{ skillId: "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11", selfRating: "BASIC" }];
    expect((await client.put("/skills/me").send({ skills, otherSkills: [] })).status).toBe(400);
  });
});

describe("seed", () => {
  it("can run again without changing ids or adding rows", async () => {
    const before = [await prisma.skill.findMany({ select: { id: true }, orderBy: { position: "asc" } }), await prisma.roleSkill.count()];
    await seedReferenceData();
    expect([await prisma.skill.findMany({ select: { id: true }, orderBy: { position: "asc" } }), await prisma.roleSkill.count()]).toEqual(before);
  });
});
