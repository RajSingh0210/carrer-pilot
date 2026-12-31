import { describe, expect, it } from "vitest";
import { revisePlanSchema, studyPreferencesSchema, todaySchema } from "../src";

const today = "2027-01-01";
const skillId = "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11";

describe("study plan schemas", () => {
  it("accepts both kinds of revision and nothing else", () => {
    expect(revisePlanSchema.safeParse({ type: "REBUILD", today, instructions: "", focus: [{ skillId, focus: "MORE" }] }).success).toBe(true);
    expect(revisePlanSchema.safeParse({ type: "REWRITE_WEEK", weekNumber: 1, instructions: "Harder" }).success).toBe(true);
    expect(revisePlanSchema.safeParse({ type: "DELETE" }).success).toBe(false);
    expect(revisePlanSchema.safeParse({ type: "REWRITE_WEEK", weekNumber: 0, instructions: "Harder" }).success).toBe(false);
  });

  it("rejects impossible dates and long notes", () => {
    expect(todaySchema.safeParse({ today: "2027-02-30" }).success).toBe(false);
    const preferences = { studyStyle: "BALANCED", lightWeekday: 0, lightDayMode: "OFF", studyNotes: "x".repeat(501) };
    expect(studyPreferencesSchema.safeParse(preferences).success).toBe(false);
  });
});
