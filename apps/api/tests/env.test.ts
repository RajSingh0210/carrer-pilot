import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env";

const base = { DATABASE_URL: "postgresql://u:p@localhost:5432/db" };
const production = { ...base, NODE_ENV: "production", WEB_ORIGINS: "https://careerpilot.example" };

describe("configuration", () => {
  it("defaults to secure cookies and open registration", () => {
    expect(parseEnv(base)).toMatchObject({ COOKIE_SECURE: true, ALLOW_REGISTRATION: true });
    expect(parseEnv({ ...base, ALLOW_REGISTRATION: "false" }).ALLOW_REGISTRATION).toBe(false);
  });

  it("refuses unsafe production settings", () => {
    expect(parseEnv(production).COOKIE_SECURE).toBe(true);
    expect(() => parseEnv({ ...production, COOKIE_SECURE: "false" })).toThrow(/COOKIE_SECURE/);
    expect(() => parseEnv({ ...production, WEB_ORIGINS: "http://careerpilot.example" })).toThrow(/WEB_ORIGINS/);
    // The local container setup serves plain HTTP on localhost.
    expect(parseEnv({ ...production, WEB_ORIGINS: "http://localhost:3001", COOKIE_SECURE: "false" }).COOKIE_SECURE).toBe(false);
  });

  it("needs a sender for email, and only accepts SMTP addresses", () => {
    expect(() => parseEnv({ ...base, SMTP_URL: "smtp://mail.example" })).toThrow(/EMAIL_FROM/);
    expect(() => parseEnv({ ...base, SMTP_URL: "https://mail.example", EMAIL_FROM: "a@b.example" })).toThrow(/SMTP_URL/);
  });

  it("never repeats secret values in the error", () => {
    expect(() => parseEnv({ DATABASE_URL: "mysql://root:hunter2@db/x" })).toThrow(expect.objectContaining({ message: expect.not.stringContaining("hunter2") }));
  });
});
