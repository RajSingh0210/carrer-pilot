import { SKILL_CATEGORIES, STUDY_STYLES } from "@careerpilot/shared-types";
import { z } from "zod";

const prioritySchema = z.object({
  skillId: z.string(),
  slug: z.string(),
  name: z.string(),
  category: z.enum(SKILL_CATEGORIES),
  level: z.number(),
  levelBasis: z.enum(["MEASURED", "ESTIMATED", "UNKNOWN"]),
  requiredLevel: z.number(),
  importance: z.number(),
  gap: z.number(),
  focus: z.enum(["MORE", "NORMAL", "LESS", "SKIP"]),
  plannedMinutes: z.number(),
});

/** The JSONB in study_plans.inputs. Parsed on every read, because the column accepts any JSON. */
export const planInputsSchema = z.object({
  targetTitle: z.string(),
  currentRole: z.string(),
  yearsExperience: z.number(),
  dailyMinutesMin: z.number(),
  dailyMinutesMax: z.number(),
  studyStyle: z.enum(STUDY_STYLES),
  lightWeekday: z.number(),
  lightDayMode: z.enum(["LIGHT", "OFF"]),
  studyNotes: z.string(),
  instructions: z.string(),
  priorities: z.array(prioritySchema),
});

export type PlanInputs = z.infer<typeof planInputsSchema>;
