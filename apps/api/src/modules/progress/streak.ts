import { addDays, weekdayOf } from "../../lib/dates";

/**
 * Counts back from today. A planned day off is skipped, neither counted nor ending the streak.
 * Today does not end it either, because the day is not over.
 */
export const calculateStreak = (activeDates: Set<string>, today: string, dayOffWeekday: number | null): number => {
  let streak = activeDates.has(today) ? 1 : 0;
  for (let date = addDays(today, -1); ; date = addDays(date, -1)) {
    if (activeDates.has(date)) streak++;
    else if (weekdayOf(date) !== dayOffWeekday) return streak;
  }
};
