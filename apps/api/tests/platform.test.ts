import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { parseEnv } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { credentials, registration, resetDatabase } from "./helpers";

const app = createApp();

beforeEach(resetDatabase);
afterEach(() => vi.restoreAllMocks());
afterAll(() => prisma.$disconnect());

describe("request handling", () => {
  it("rejects writes from another origin and accepts our own", async () => {
    const post = (origin: string) =>
      request(app).post("/api/v1/auth/register").set("Origin", origin).send(registration);
    const foreign = await post("https://evil.example");
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
    expect((await post("http://localhost:3001")).status).toBe(201);
  });

  it("returns the error envelope for malformed JSON and unknown routes", async () => {
    const malformed = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send("{nope");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("INVALID_JSON");
    const missing = await request(app).get("/nope");
    expect(missing.status).toBe(404);
    expect(missing.body.error.requestId).toBe(missing.headers["x-request-id"]);
  });

  it.each([
    "/career-profile", "/career-profile/resume", "/skills", "/skills/me", "/target-roles", "/assessments", "/ai/status",
    "/study-plans", "/study-plans/active", "/study-plans/preview?today=2027-01-01", "/tasks", "/tasks/today",
    "/study-sessions/current", "/check-ins", "/progress/dashboard", "/progress/weekly", "/progress/skills", "/unknown",
  ])("requires a session for %s", async (path) => {
    expect((await request(app).get(`/api/v1${path}`)).status).toBe(401);
  });

  it("hides internal error details", async () => {
    vi.spyOn(prisma.user, "findUnique").mockRejectedValueOnce(new Error("secret connection string"));
    const response = await request(app).post("/api/v1/auth/login").send(credentials);
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("secret");
  });

  it("reports healthy when the database answers", async () => {
    expect((await request(app).get("/api/v1/health")).body).toEqual({ status: "ok" });
  });
});

describe("database constraints", () => {
  const data = { fullName: "Ada", passwordHash: "x" };

  it("rejects an email that is not lower case", async () => {
    await expect(prisma.user.create({ data: { ...data, email: "Ada@example.com" } })).rejects.toThrow();
  });

  it("deletes a user's sessions with the user", async () => {
    const user = await prisma.user.create({
      data: {
        ...data,
        email: "ada@example.com",
        sessions: { create: { tokenHash: "a".repeat(64), expiresAt: new Date() } },
      },
    });
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("parseEnv", () => {
  const DATABASE_URL = "postgresql://u:p@localhost:5432/db";

  it("fails fast and names the variable", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("defaults to secure cookies and reads the string 'false' as false", () => {
    expect(parseEnv({ DATABASE_URL }).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ DATABASE_URL, COOKIE_SECURE: "false" }).COOKIE_SECURE).toBe(false);
  });
});
