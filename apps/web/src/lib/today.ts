import type { DailyTask, TodayResponse } from "@careerpilot/shared-types";
import { daysBetween, formatShortDay } from "./format";

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** To the nearest half hour, in words: "two and a half hours". */
const inWords = (minutes: number): string => {
  const halves = Math.round(minutes / 30);
  const hours = Math.floor(halves / 2);
  const hasHalf = halves % 2 === 1;
  if (hours === 1) return hasHalf ? "an hour and a half" : "an hour";
  return `${NUMBERS[hours] ?? hours}${hasHalf ? " and a half" : ""} hours`;
};

/** "Thursday evening", by the clock where the user is. */
export const partOfDay = (now: Date, timeZone: string): string => {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now));
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone }).format(now);
  if (hour < 5) return `${weekday} night`;
  if (hour < 12) return `${weekday} morning`;
  return hour < 17 ? `${weekday} afternoon` : `${weekday} evening`;
};

/** The planned time of the unfinished tasks, less what the timer already measured. */
const minutesLeft = (tasks: DailyTask[]): number =>
  tasks.filter(({ status }) => status === "TODO").reduce((sum, { estimatedMinutes, actualSeconds }) => sum + Math.max(0, estimatedMinutes - actualSeconds / 60), 0);

/** For a roadmap that has not begun: "You start on Monday". */
export const startHeadline = (startDate: string, today: string): string => {
  const days = daysBetween(today, startDate);
  if (days === 1) return "You start tomorrow";
  return `You start on ${days < 7 ? new Date(startDate).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }) : formatShortDay(startDate)}`;
};

/** The state of the day in a few words. Only for a user with a roadmap. */
export const headlineFor = ({ tasks }: TodayResponse): string => {
  if (tasks.length === 0) return "Nothing planned today";
  if (!tasks.some(({ status }) => status === "TODO")) return "That's today done";
  const minutes = minutesLeft(tasks);
  if (minutes < 15) return "Nearly done for today";
  if (minutes < 50) return "Under an hour left today";
  return `About ${inWords(minutes)} left today`;
};
