import { describe, expect, it } from "vitest";
import { checkinSchema, stopSessionSchema, updateUserSchema } from "../src";

describe("tracking schemas", () => {
  it("accepts real time zones only", () => {
    expect(updateUserSchema.safeParse({ timeZone: "Asia/Kolkata" }).success).toBe(true);
    expect(updateUserSchema.safeParse({ timeZone: "Asia/Nowhere" }).success).toBe(false);
  });

  it("limits confidence to 1 to 5 and time to zero or more", () => {
    const checkin = { studied: "React", completed: "", difficult: "", confidence: 3, needsRevision: false };
    expect(checkinSchema.safeParse(checkin).success).toBe(true);
    for (const confidence of [0, 6, 2.5]) expect(checkinSchema.safeParse({ ...checkin, confidence }).success).toBe(false);
    expect(stopSessionSchema.safeParse({ activeSeconds: -1 }).success).toBe(false);
  });
});
