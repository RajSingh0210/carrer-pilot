import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { hashToken } from "../src/modules/auth/session.service";
import { cookiePair, credentials, registration, resetDatabase, sessionCookie } from "./helpers";

const app = createApp({ authRateLimits: { requestsPerIp: 1000, failedLoginsPerAccount: 1000, emailsPerAddress: 1000 } });
const DAY_MS = 86_400_000;

const register = (body: object = registration) => request(app).post("/api/v1/auth/register").send(body);
const login = (body: object = credentials) => request(app).post("/api/v1/auth/login").send(body);
const me = (cookie: string) => request(app).get("/api/v1/auth/me").set("Cookie", cookie);

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("POST /auth/register", () => {
  it("creates the account, signs in and never returns the hash", async () => {
    const response = await register();
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        email: credentials.email,
        fullName: "Ada Lovelace",
        createdAt: expect.any(String),
        emailVerification: "UNAVAILABLE",
        timeZone: "UTC",
        today: expect.any(String),
      },
    });
    expect((await me(cookiePair(response))).status).toBe(200);
  });

  it("stores an Argon2id hash and a hashed session token", async () => {
    const response = await register();
    const user = await prisma.user.findFirstOrThrow({ include: { sessions: true } });
    const token = cookiePair(response).split("=")[1] ?? "";
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.sessions[0]?.tokenHash).toBe(hashToken(token));
    expect(user.sessions[0]?.tokenHash).not.toBe(token);
  });

  it("sets an HttpOnly, Secure, SameSite=Lax cookie", async () => {
    const cookie = sessionCookie(await register());
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("rejects a duplicate email regardless of case", async () => {
    await register();
    const response = await register({ ...registration, email: "ADA@example.com" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_TAKEN");
  });

  it("creates one account when the same email registers concurrently", async () => {
    const responses = await Promise.all([register(), register(), register()]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.user.count()).toBe(1);
  });

  it("reports each invalid field", async () => {
    const response = await register({ fullName: "", email: "nope", password: "short" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(response.body.error.fields).sort()).toEqual(["email", "fullName", "password"]);
    expect(await prisma.user.count()).toBe(0);
  });
});

describe("POST /auth/login", () => {
  it("signs in with correct credentials", async () => {
    await register();
    const response = await login();
    expect(response.status).toBe(200);
    expect((await me(cookiePair(response))).body.user.email).toBe(credentials.email);
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await register();
    const wrongPassword = await login({ ...credentials, password: "not the password" });
    const unknownEmail = await login({ ...credentials, email: "nobody@example.com" });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
    expect(wrongPassword.headers["set-cookie"]).toBeUndefined();
  });

  it("replaces the browser's previous session", async () => {
    const first = cookiePair(await register());
    await request(app).post("/api/v1/auth/login").set("Cookie", first).send(credentials);
    expect((await me(first)).status).toBe(401);
  });
});

describe("sessions", () => {
  it("rejects requests with no cookie or a forged one", async () => {
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
    expect((await me("careerpilot_session=forged")).status).toBe(401);
  });

  it("revokes the session on the server at logout", async () => {
    const cookie = cookiePair(await register());
    const logout = await request(app).post("/api/v1/auth/logout").set("Cookie", cookie);
    expect(logout.status).toBe(204);
    expect(await prisma.session.count()).toBe(0);
    expect((await me(cookie)).status).toBe(401);
  });

  it("leaves other devices signed in at logout", async () => {
    const laptop = cookiePair(await register());
    const phone = cookiePair(await login());
    await request(app).post("/api/v1/auth/logout").set("Cookie", laptop);
    expect((await me(phone)).status).toBe(200);
  });

  it("resolves each cookie to its own user", async () => {
    const ada = cookiePair(await register());
    const alan = cookiePair(await register({ ...registration, email: "alan@example.com" }));
    expect((await me(ada)).body.user.email).toBe("ada@example.com");
    expect((await me(alan)).body.user.email).toBe("alan@example.com");
  });

  it("ends at the absolute expiry even when active", async () => {
    const cookie = cookiePair(await register());
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await me(cookie)).status).toBe(401);
  });

  it("ends after the idle limit", async () => {
    const cookie = cookiePair(await register());
    await prisma.session.updateMany({ data: { lastSeenAt: new Date(Date.now() - 8 * DAY_MS) } });
    expect((await me(cookie)).status).toBe(401);
  });

  it("extends the idle window on use", async () => {
    const cookie = cookiePair(await register());
    await prisma.session.updateMany({ data: { lastSeenAt: new Date(Date.now() - 6 * DAY_MS) } });
    expect((await me(cookie)).status).toBe(200);
    const session = await prisma.session.findFirstOrThrow();
    expect(Date.now() - session.lastSeenAt.getTime()).toBeLessThan(60_000);
  });
});

describe("rate limiting", () => {
  it("blocks repeated failures on one account but not on others", async () => {
    const limited = createApp({ authRateLimits: { requestsPerIp: 1000, failedLoginsPerAccount: 2, emailsPerAddress: 1000 } });
    const attempt = (email: string) =>
      request(limited).post("/api/v1/auth/login").send({ email, password: "wrong password" });
    expect((await attempt("ada@example.com")).status).toBe(401);
    expect((await attempt("ADA@example.com")).status).toBe(401);
    const blocked = await attempt("ada@example.com");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect((await attempt("alan@example.com")).status).toBe(401);
  });

  it("blocks one IP across accounts", async () => {
    const limited = createApp({ authRateLimits: { requestsPerIp: 1, failedLoginsPerAccount: 1000, emailsPerAddress: 1000 } });
    await request(limited).post("/api/v1/auth/login").send({ email: "a@example.com", password: "x" });
    const blocked = await request(limited)
      .post("/api/v1/auth/login")
      .send({ email: "b@example.com", password: "x" });
    expect(blocked.status).toBe(429);
  });
});

describe("closed registration", () => {
  it("refuses new accounts and still lets people log in", async () => {
    await register();
    const closed = createApp({ allowRegistration: false });
    const response = await request(closed).post("/api/v1/auth/register").send({ ...registration, email: "new@example.com" });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REGISTRATION_CLOSED");
    expect((await request(closed).post("/api/v1/auth/login").send(credentials)).status).toBe(200);
  });
});
