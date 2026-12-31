import type { Express } from "express";
import { PDFDocument, StandardFonts } from "pdf-lib";
import request, { type Response } from "supertest";
import type { AiProvider } from "../src/ai/provider";
import type { WeekRequest } from "../src/ai/write-study-week";
import { dateIn } from "../src/lib/dates";
import { prisma } from "../src/lib/prisma";

export const credentials = { email: "ada@example.com", password: "correct horse battery" };
export const registration = { fullName: "Ada Lovelace", ...credentials };

export const resetDatabase = () => prisma.$executeRaw`TRUNCATE users CASCADE`;

export const sessionCookie = (response: Response): string => {
  const header: unknown = response.headers["set-cookie"];
  const cookies = Array.isArray(header) ? header.map(String) : [];
  const cookie = cookies.find((value) => value.startsWith("careerpilot_session="));
  if (!cookie) throw new Error("Response did not set a session cookie");
  return cookie;
};

/** The `name=value` part, as a browser would send it back. */
export const cookiePair = (response: Response): string => sessionCookie(response).split(";")[0] ?? "";

/** Registers a user and returns a client that sends their session cookie. */
export const signUp = async (app: Express, email = credentials.email) => {
  const response = await request(app).post("/api/v1/auth/register").send({ ...registration, email });
  const cookie = cookiePair(response);
  const send = (method: "get" | "post" | "put" | "patch" | "delete") => (path: string) =>
    request(app)[method](`/api/v1${path}`).set("Cookie", cookie);
  return { userId: String(response.body.user.id), get: send("get"), post: send("post"), put: send("put"), patch: send("patch"), delete: send("delete") };
};

export type Client = Awaited<ReturnType<typeof signUp>>;

export const skillIdsBySlug = async (): Promise<Record<string, string>> => {
  const skills = await prisma.skill.findMany();
  return Object.fromEntries(skills.map((skill) => [skill.slug, skill.id]));
};

export const createPdf = async (lines: string[], pageCount = 1): Promise<Buffer> => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pageCount; index++) {
    const page = document.addPage();
    lines.forEach((line, row) => page.drawText(line, { x: 40, y: 780 - row * 18, size: 11, font }));
  }
  return Buffer.from(await document.save());
};

export const RESUME_LINES = [
  "Ada Lovelace",
  "ada@example.com | +91 98765 43210",
  "Full Stack Developer, Analytical Engines Ltd, 2022 to 2026",
  "Built REST APIs with Node.js, Express.js and PostgreSQL",
  "Built invoice screens in React and TypeScript, deployed with Docker on AWS",
];

/** A user who has finished onboarding with a three-week goal that starts today. */
export const signUpLearner = async (app: Express, email?: string): Promise<Client> => {
  const client = await signUp(app, email);
  const ids = await skillIdsBySlug();
  const role = await prisma.targetRole.findUniqueOrThrow({ where: { slug: "ai-full-stack-engineer" } });
  await client.put("/skills/me").send({ skills: [{ skillId: ids.javascript, selfRating: "ADVANCED" }], otherSkills: [] }).expect(200);
  await client
    .put("/career-profile")
    .send({
      personal: { fullName: "Ada Lovelace", currentRole: "Full Stack Developer", yearsExperience: 4, currentSalary: null },
      objective: {
        targetRoleId: role.id, targetTitle: "AI Full Stack Engineer", targetSalary: 1_500_000, startDate: dateIn("UTC"), durationDays: 21,
        dailyMinutesMin: 240, dailyMinutesMax: 300,
      },
    })
    .expect(200);
  await client.post("/career-profile/complete").expect(200);
  return client;
};

/** An AI that has only the given abilities. Any other call fails the test. */
export const fakeAi = (abilities: Partial<Record<keyof AiProvider, unknown>>): AiProvider =>
  ({
    generateStructured: () => Promise.reject(new Error("Unexpected structured AI call")),
    streamText: () => Promise.reject(new Error("Unexpected streaming AI call")),
    ...abilities,
  }) as AiProvider;

/** A valid AI answer for a week of the roadmap. */
export const writeWeek = ({ week, modules, tasks }: WeekRequest) => ({
  milestone: `Milestone ${week}`,
  modules: modules.map(({ id, name }) => ({ id, objectives: [`Know ${name}`], completionCriteria: ["Shown"] })),
  tasks: tasks.map(({ id, topics }) => ({
    id, title: `W${week} ${id} ${topics[0]}`, objective: "Objective", instructions: "Steps", completionCriteria: "Check", difficulty: "MEDIUM",
  })),
});
