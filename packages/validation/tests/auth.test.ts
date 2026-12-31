import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "../src";

const valid = { fullName: "Ada Lovelace", email: "ada@example.com", password: "correct horse" };

describe("registerSchema", () => {
  it("normalises email case and whitespace so one person cannot hold two accounts", () => {
    expect(registerSchema.parse({ ...valid, email: "  Ada@Example.COM " }).email).toBe("ada@example.com");
  });

  it("strips unknown keys so callers cannot set extra columns", () => {
    expect(registerSchema.parse({ ...valid, role: "admin" })).not.toHaveProperty("role");
  });

  it.each([
    ["short password", { password: "short" }],
    ["oversized password", { password: "x".repeat(129) }],
    ["malformed email", { email: "ada@" }],
    ["blank name", { fullName: "   " }],
  ])("rejects a %s", (_label, override) => {
    expect(registerSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts a password shorter than the registration policy", () => {
    expect(loginSchema.safeParse({ email: valid.email, password: "old" }).success).toBe(true);
  });
});
