import { describe, expect, it } from "vitest";
import { objectiveSectionSchema, projectSchema, saveAnswersSchema, updateCareerProfileSchema, updateMySkillsSchema } from "../src";

const objective = {
  targetRoleId: "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11",
  targetTitle: "AI Full Stack Engineer",
  targetSalary: 1_500_000,
  startDate: "2027-01-01",
  durationDays: 90,
  dailyMinutesMin: 240,
  dailyMinutesMax: 300,
};
const project = { name: "Invoices", description: "Makes PDFs", technologies: ["React"], responsibilities: "", url: null };

describe("profile schemas", () => {
  it("rejects a daily maximum below the minimum", () => {
    const result = objectiveSectionSchema.safeParse({ ...objective, dailyMinutesMax: 60 });
    expect(result.error?.issues[0]?.path).toEqual(["dailyMinutesMax"]);
  });

  it("rejects an impossible date", () => {
    expect(objectiveSectionSchema.safeParse({ ...objective, startDate: "2027-02-30" }).success).toBe(false);
  });

  it.each(["javascript:alert(1)", "ftp://example.com", "example.com"])("rejects the project link %s", (url) => {
    expect(projectSchema.safeParse({ ...project, url }).success).toBe(false);
  });

  it("requires at least one section", () => {
    expect(updateCareerProfileSchema.safeParse({}).success).toBe(false);
  });

  it("rejects duplicate skills and merges other skills that differ only by case", () => {
    const skill = { skillId: objective.targetRoleId, selfRating: "BASIC" };
    expect(updateMySkillsSchema.safeParse({ skills: [skill, skill], otherSkills: [] }).success).toBe(false);
    expect(updateMySkillsSchema.parse({ skills: [], otherSkills: ["Kafka", "kafka"] }).otherSkills).toHaveLength(1);
  });

  it("removes NUL characters, which PostgreSQL cannot store", () => {
    expect(saveAnswersSchema.parse({ answers: { q: "a\0b" } }).answers.q).toBe("ab");
  });
});
