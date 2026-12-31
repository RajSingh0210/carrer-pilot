import { z } from "zod";
import { studyPreferencesSchema } from "./study-plan";
import { requiredText, text } from "./text";

const SELF_RATINGS = ["NOVICE", "BASIC", "WORKING", "ADVANCED", "EXPERT"] as const;

/** Upper bound keeps rupee amounts inside a 32-bit integer column. */
export const MAX_SALARY = 1_000_000_000;
export const MAX_PROJECTS = 20;

const salary = z
  .int("Enter a whole number of rupees")
  .min(1, "Enter an amount above zero")
  .max(MAX_SALARY, "Enter a smaller amount");

export const yearsExperienceSchema = z
  .number("Enter your years of experience")
  .min(0, "Enter 0 or more")
  .max(60, "Enter 60 or fewer")
  .multipleOf(0.5, "Use whole or half years");

const currentRole = requiredText(100, "Enter your current role");

export const personalSectionSchema = z.object({
  fullName: requiredText(100, "Enter your name"),
  currentRole,
  yearsExperience: yearsExperienceSchema,
  currentSalary: salary.nullable(),
});

export const objectiveSectionSchema = z
  .object({
    targetRoleId: z.uuid("Choose the closest role"),
    targetTitle: requiredText(100, "Enter the job title you want"),
    targetSalary: salary,
    startDate: z.iso.date("Choose a start date"),
    durationDays: z.int("Enter a whole number of days").min(14, "Allow at least 14 days").max(365, "Use 365 days or fewer"),
    dailyMinutesMin: z.int().min(15, "Allow at least 15 minutes").max(960, "Use 16 hours or fewer"),
    dailyMinutesMax: z.int().min(15, "Allow at least 15 minutes").max(960, "Use 16 hours or fewer"),
  })
  .refine((value) => value.dailyMinutesMax >= value.dailyMinutesMin, {
    path: ["dailyMinutesMax"],
    message: "This can't be less than the minimum",
  });

/** Restricted to http(s), because the link is rendered and `javascript:` is also a valid URL. */
const projectUrl = z.url({ protocol: /^https?$/, error: "Enter a full address starting with https://" }).max(500, "Use a shorter address");

export const projectSchema = z.object({
  name: requiredText(120, "Enter the project name"),
  description: requiredText(2000, "Describe the project"),
  technologies: z.array(requiredText(50, "Remove the empty technology")).max(30, "List 30 technologies or fewer"),
  responsibilities: text(2000),
  url: projectUrl.nullable(),
});

const projects = z.array(projectSchema).max(MAX_PROJECTS, `Add ${MAX_PROJECTS} projects or fewer`);

/** Each section present in the request is replaced as a whole. Absent sections are left alone. */
export const updateCareerProfileSchema = z
  .object({
    personal: personalSectionSchema.optional(),
    objective: objectiveSectionSchema.optional(),
    preferences: studyPreferencesSchema.optional(),
    projects: projects.optional(),
  })
  .refine((value) => Object.values(value).some((section) => section !== undefined), {
    message: "Send at least one section to update",
  });

const ratedSkills = z
  .array(z.object({ skillId: z.uuid(), selfRating: z.enum(SELF_RATINGS) }))
  .max(200)
  .refine((skills) => new Set(skills.map((skill) => skill.skillId)).size === skills.length, {
    message: "Each skill can appear only once",
  });

const otherSkills = z
  .array(requiredText(50, "Remove the empty skill"))
  .max(50, "List 50 other skills or fewer")
  .overwrite((skills) => [...new Map(skills.map((skill) => [skill.toLowerCase(), skill])).values()]);

export const updateMySkillsSchema = z.object({ skills: ratedSkills, otherSkills });

export const analyseResumeSchema = z.object({ method: z.enum(["AI", "KEYWORD"]) });

/** What the user kept after reviewing the suggestions. Null means "leave my profile as it is". */
export const confirmResumeSchema = z.object({
  currentRole: currentRole.nullable(),
  yearsExperience: yearsExperienceSchema.nullable(),
  skills: ratedSkills,
  otherSkills,
  projects,
});

export type PersonalSection = z.infer<typeof personalSectionSchema>;
export type ObjectiveSection = z.infer<typeof objectiveSectionSchema>;
export type ProjectInput = z.infer<typeof projectSchema>;
export type UpdateCareerProfileInput = z.infer<typeof updateCareerProfileSchema>;
export type UpdateMySkillsInput = z.infer<typeof updateMySkillsSchema>;
export type AnalyseResumeInput = z.infer<typeof analyseResumeSchema>;
export type ConfirmResumeInput = z.infer<typeof confirmResumeSchema>;
