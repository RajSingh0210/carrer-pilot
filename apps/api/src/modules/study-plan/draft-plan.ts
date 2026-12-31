import type { SkillFocus } from "@careerpilot/shared-types";
import { addDays, daysBetween, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { PlanInputs } from "./plan-inputs";
import { weighSkills } from "./priorities";
import { buildSchedule, MIN_PLAN_DAYS, type Schedule } from "./schedule";

export type PlanDraft = { startDate: string; endDate: string; inputs: PlanInputs; schedule: Schedule };
export type PlanRequest = { today: string; instructions?: string; focusBySkillId?: Map<string, SkillFocus> };

/** The user's date can differ from the server's by a day either way, but not more. */
const assertIsToday = (today: string): void => {
  if (Math.abs(daysBetween(toIsoDate(new Date()), today)) > 1) {
    const message = "Your device's date looks wrong. Correct it and try again.";
    throw new AppError(400, "VALIDATION_ERROR", message, { today: [message] });
  }
};

const loadGoal = async (userId: string) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId },
    include: {
      targetRole: { include: { skills: { include: { skill: { include: { userSkills: { where: { userId } } } } } } } },
    },
  });
  const { targetRole, targetTitle, currentRole, startDate, durationDays, dailyMinutesMin, dailyMinutesMax } = profile ?? {};
  if (!profile?.completedAt || !targetRole || !targetTitle || !currentRole || !startDate || !durationDays || !dailyMinutesMin || !dailyMinutesMax) {
    throw new AppError(409, "PROFILE_INCOMPLETE", "Finish your career profile first. A roadmap needs your goal, time and skills.");
  }
  return { profile, targetRole, targetTitle, currentRole, startDate: toIsoDate(startDate), durationDays, dailyMinutesMin, dailyMinutesMax };
};

/** Calculates a roadmap's schedule from the user's current profile and skill levels. Saves nothing. */
export const draftPlan = async (
  userId: string,
  { today, instructions = "", focusBySkillId = new Map() }: PlanRequest,
): Promise<PlanDraft> => {
  assertIsToday(today);
  const { profile, targetRole, targetTitle, currentRole, dailyMinutesMin, dailyMinutesMax, ...goal } = await loadGoal(userId);

  const startDate = goal.startDate > today ? goal.startDate : today;
  const endDate = addDays(goal.startDate, goal.durationDays - 1);
  if (daysBetween(startDate, endDate) + 1 < MIN_PLAN_DAYS) {
    throw new AppError(409, "PLAN_TOO_SHORT", `Your preparation ends in less than ${MIN_PLAN_DAYS} days. Change the start date or the number of days in your career profile.`);
  }

  const weighed = weighSkills(
    [...targetRole.skills]
      .sort((a, b) => a.skill.position - b.skill.position)
      .map(({ skill, requiredLevel, importance }) => ({
        skillId: skill.id,
        slug: skill.slug,
        name: skill.name,
        category: skill.category,
        requiredLevel,
        importance,
        assessedLevel: skill.userSkills[0]?.assessedLevel ?? null,
        selfRating: skill.userSkills[0]?.selfRating ?? null,
      })),
    focusBySkillId,
  );
  const { studyStyle, lightWeekday, lightDayMode, studyNotes } = profile;
  const pace = { dailyMinutesMin, dailyMinutesMax, studyStyle, lightWeekday, lightDayMode };
  const schedule = buildSchedule({ startDate, endDate, ...pace, skills: weighed });

  return {
    startDate,
    endDate,
    schedule,
    inputs: {
      ...pace,
      targetTitle,
      currentRole,
      yearsExperience: profile.yearsExperience?.toNumber() ?? 0,
      studyNotes,
      instructions,
      priorities: weighed.map(({ weight: _weight, ...priority }) => ({
        ...priority,
        plannedMinutes: schedule.minutesBySkill.get(priority.slug) ?? 0,
      })),
    },
  };
};
