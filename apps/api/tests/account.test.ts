import { createServer, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import request, { type Response } from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { setMailerForTesting } from "../src/email";
import { createSmtpMailer, type Email } from "../src/email/mailer";
import { prisma } from "../src/lib/prisma";
import { deleteExpired } from "../src/modules/auth/clean-up";
import { cookiePair, credentials, registration, resetDatabase, signUp, signUpLearner } from "./helpers";

const limits = { requestsPerIp: 1000, failedLoginsPerAccount: 1000, emailsPerAddress: 1000 };
const app = createApp({ authRateLimits: limits });
const NEW_PASSWORD = "a different password";

let outbox: Email[] = [];
beforeEach(async () => {
  await resetDatabase();
  outbox = [];
  setMailerForTesting(async (email) => void outbox.push(email));
});
afterAll(() => prisma.$disconnect());

const post = (path: string, body: object = {}, target = app) => request(target).post(`/api/v1${path}`).send(body);
const login = (password: string) => post("/auth/login", { email: credentials.email, password });
const statusOf = async (cookie: string) => (await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status;

/** Emails are sent after the response, so tests wait for them. */
const emailAbout = (subject: string): Promise<Email> =>
  vi.waitFor(() => {
    const email = outbox.findLast((entry) => entry.subject.includes(subject));
    if (!email) throw new Error(`No email about "${subject}"`);
    return email;
  });
const tokenIn = ({ text }: Email): string => /#([\w-]{43})/.exec(text)?.[1] ?? "";
const requestReset = async (): Promise<string> => {
  outbox = [];
  await post("/account/password/forgot", { email: credentials.email }).expect(204);
  return tokenIn(await emailAbout("Reset"));
};
const expectLinkInvalid = (response: Response) => {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("LINK_INVALID");
};

describe("email verification", () => {
  it("sends a link at registration that works once", async () => {
    const client = await signUp(app);
    expect((await client.get("/auth/me")).body.user.emailVerification).toBe("PENDING");
    const email = await emailAbout("Verify");
    expect(email.to).toBe(credentials.email);
    expect(email.text).toContain("http://localhost:3001/verify-email#");
    // A stranger's address could be registered with a message as the name.
    expect(email.text).not.toContain(registration.fullName);

    const token = tokenIn(email);
    expect(await prisma.accountToken.count({ where: { tokenHash: token } })).toBe(0);
    await post("/account/email/verify", { token }).expect(204);
    expect((await client.get("/auth/me")).body.user.emailVerification).toBe("DONE");
    expectLinkInvalid(await post("/account/email/verify", { token }));
  });

  it("replaces the old link when a new one is sent, and sends none once verified", async () => {
    const client = await signUp(app);
    const old = tokenIn(await emailAbout("Verify"));
    outbox = [];
    await client.post("/account/email/resend").expect(204);
    const current = tokenIn(await emailAbout("Verify"));
    expectLinkInvalid(await post("/account/email/verify", { token: old }));
    await post("/account/email/verify", { token: current }).expect(204);
    outbox = [];
    await client.post("/account/email/resend").expect(204);
    expect(await prisma.accountToken.count()).toBe(0);
    expect(outbox).toEqual([]);
  });

  it("does not accept a link made for something else, or a malformed one", async () => {
    await signUp(app);
    const reset = await requestReset();
    for (const token of [reset, "", "x".repeat(5000), { $ne: null }]) expectLinkInvalid(await post("/account/email/verify", { token }));
  });
});

describe("password reset", () => {
  it("sets the password, signs in here and signs out everywhere else", async () => {
    const laptop = cookiePair(await post("/auth/register", registration));
    const token = await requestReset();
    const response = await post("/account/password/reset", { token, password: NEW_PASSWORD }).expect(200);
    expect(response.body.user.emailVerification).toBe("DONE");
    expect(await statusOf(cookiePair(response))).toBe(200);
    expect(await statusOf(laptop)).toBe(401);
    await login(credentials.password).expect(401);
    await login(NEW_PASSWORD).expect(200);
    expect((await emailAbout("was changed")).text).toContain("/forgot-password");
  });

  it("works once, also when the link is used twice at the same time", async () => {
    await signUp(app);
    const token = await requestReset();
    const attempts = await Promise.all([1, 2, 3].map((index) => post("/account/password/reset", { token, password: `${NEW_PASSWORD} ${index}` })));
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 400, 400]);
  });

  it("refuses an expired link and keeps the password", async () => {
    await signUp(app);
    const token = await requestReset();
    await prisma.accountToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expectLinkInvalid(await post("/account/password/reset", { token, password: NEW_PASSWORD }));
    await login(credentials.password).expect(200);
  });

  it("does not spend the link on a password that is too short", async () => {
    await signUp(app);
    const token = await requestReset();
    expect((await post("/account/password/reset", { token, password: "short" }).expect(400)).body.error.fields).toHaveProperty("password");
    await post("/account/password/reset", { token, password: NEW_PASSWORD }).expect(200);
  });

  it("answers the same for an unknown address, and sends nothing", async () => {
    const response = await post("/account/password/forgot", { email: "nobody@example.com" }).expect(204);
    expect(response.text).toBe("");
    await signUp(app);
    await emailAbout("Verify");
    expect(outbox.map(({ to }) => to)).toEqual([credentials.email]);
  });

  it("limits emails to one address, known or not", async () => {
    const limited = createApp({ authRateLimits: { ...limits, emailsPerAddress: 1 } });
    for (const email of [credentials.email, "nobody@example.com"]) {
      await post("/account/password/forgot", { email }, limited).expect(204);
      await post("/account/password/forgot", { email: email.toUpperCase() }, limited).expect(429);
    }
  });

  it("says so when the site cannot send email", async () => {
    setMailerForTesting(null);
    const client = await signUp(app);
    expect((await client.get("/auth/me")).body.user.emailVerification).toBe("UNAVAILABLE");
    expect((await post("/account/password/forgot", { email: credentials.email }).expect(503)).body.error.code).toBe("EMAIL_NOT_CONFIGURED");
  });

  it("still answers when the mail server fails", async () => {
    setMailerForTesting(() => Promise.reject(new Error("connection refused")));
    await post("/auth/register", registration).expect(201);
    await post("/account/password/forgot", { email: credentials.email }).expect(204);
  });
});

describe("password change", () => {
  it("needs the current password, keeps this device and signs out the others", async () => {
    const client = await signUp(app);
    const phone = cookiePair(await login(credentials.password));
    const wrong = await client.post("/account/password/change").send({ currentPassword: "not the password", newPassword: NEW_PASSWORD }).expect(400);
    expect(wrong.body.error.fields).toHaveProperty("currentPassword");
    expect(await statusOf(phone)).toBe(200);

    const reset = await requestReset();
    await client.post("/account/password/change").send({ currentPassword: credentials.password, newPassword: NEW_PASSWORD }).expect(204);
    await client.get("/auth/me").expect(200);
    expect(await statusOf(phone)).toBe(401);
    expectLinkInvalid(await post("/account/password/reset", { token: reset, password: "yet another password" }));
    await login(NEW_PASSWORD).expect(200);
  });

  it("limits guesses from a signed-in browser across every action that asks for the password", async () => {
    const limited = createApp({ authRateLimits: { ...limits, failedLoginsPerAccount: 2 } });
    const client = await signUp(limited);
    await client.post("/account/password/change").send({ currentPassword: "guess one", newPassword: NEW_PASSWORD }).expect(400);
    await client.post("/account/delete").send({ password: "guess two" }).expect(400);
    await client.post("/account/delete").send({ password: credentials.password }).expect(429);
    expect(await prisma.user.count()).toBe(1);
  });
});

describe("devices and deletion", () => {
  it("signs out other devices only", async () => {
    const client = await signUp(app);
    const phone = cookiePair(await login(credentials.password));
    const other = await signUp(app, "grace@example.com");
    await client.post("/account/sign-out-others").expect(204);
    expect(await statusOf(phone)).toBe(401);
    await client.get("/auth/me").expect(200);
    await other.get("/auth/me").expect(200);
  });

  it("deletes the account with all its data and nobody else's", async () => {
    const client = await signUpLearner(app);
    const other = await signUp(app, "grace@example.com");
    await client.put("/check-ins/today").send({ studied: "React", completed: "", difficult: "", confidence: 3, needsRevision: false }).expect(200);
    await client.post("/account/delete").send({ password: "wrong password" }).expect(400);
    await client.post("/account/delete").send({ password: credentials.password }).expect(204);
    await client.get("/auth/me").expect(401);
    await other.get("/auth/me").expect(200);

    const owned = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'`;
    expect(owned.length).toBeGreaterThan(10);
    const grace = await prisma.user.findFirstOrThrow();
    for (const { table_name } of owned) {
      const rows = await prisma.$queryRawUnsafe<unknown[]>(`SELECT 1 FROM "${table_name}" WHERE user_id <> '${grace.id}'`);
      expect(rows, table_name).toEqual([]);
    }
  });

  it("needs a session for everything that changes a known account", async () => {
    for (const path of ["email/resend", "password/change", "sign-out-others", "delete"]) await post(`/account/${path}`).expect(401);
  });

  it("removes expired sessions and links only", async () => {
    const client = await signUp(app);
    const old = cookiePair(await login(credentials.password));
    await requestReset();
    const [, newest] = await prisma.session.findMany({ orderBy: { createdAt: "asc" } });
    await prisma.session.update({ where: { id: newest?.id }, data: { expiresAt: new Date(0) } });
    await prisma.accountToken.updateMany({ where: { purpose: "RESET_PASSWORD" }, data: { expiresAt: new Date(0) } });
    await deleteExpired();
    expect(await prisma.session.count()).toBe(1);
    expect((await prisma.accountToken.findMany()).map(({ purpose }) => purpose)).toEqual(["VERIFY_EMAIL"]);
    expect(await statusOf(old)).toBe(401);
    await client.get("/auth/me").expect(200);
  });
});

describe("access control", () => {
  it("asks for a session on every address outside sign-in, known or not", async () => {
    for (const path of ["/tasks/today", "/career-profile", "/practice", "/ai/status", "/recommendations", "/does-not-exist"]) {
      await request(app).get(`/api/v1${path}`).expect(401);
    }
  });
});

describe("SMTP", () => {
  /** Just enough of a mail server to see what is sent. */
  const startServer = async () => {
    const lines: string[] = [];
    const server = createServer((socket: Socket) => {
      let isData = false;
      socket.write("220 test\r\n");
      socket.on("data", (chunk) => {
        for (const line of chunk.toString().split("\r\n").filter(Boolean)) {
          lines.push(line);
          if (isData && line !== ".") continue;
          if (line === "DATA") socket.write("354 go\r\n");
          else socket.write(line === "QUIT" ? "221 bye\r\n" : "250 ok\r\n");
          isData = line === "DATA";
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { lines, port: (server.address() as AddressInfo).port, close: () => server.close() };
  };
  const email = { to: "ada@example.com", subject: "Hello", text: "Body text" };

  it("delivers over SMTP", async () => {
    const server = await startServer();
    await createSmtpMailer({ url: `smtp://127.0.0.1:${server.port}`, from: "CareerPilot <no-reply@careerpilot.example>" })(email);
    server.close();
    expect(server.lines).toEqual(expect.arrayContaining(["MAIL FROM:<no-reply@careerpilot.example>", "RCPT TO:<ada@example.com>", "Subject: Hello", "Body text"]));
  });

  it("never sends the password to a server without encryption", async () => {
    const server = await startServer();
    const send = createSmtpMailer({ url: `smtp://user:hunter2@127.0.0.1:${server.port}`, from: "no-reply@careerpilot.example" });
    await expect(send(email)).rejects.toThrow();
    server.close();
    expect(server.lines.some((line) => /^AUTH|hunter2/i.test(line))).toBe(false);
  });
});
