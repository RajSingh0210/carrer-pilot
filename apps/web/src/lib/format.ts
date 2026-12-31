const RUPEES_PER_LAKH = 100_000;
const DAY_MS = 86_400_000;

export const lakhToRupees = (lakh: number): number => Math.round(lakh * RUPEES_PER_LAKH);
export const rupeesToLakh = (rupees: number): number => rupees / RUPEES_PER_LAKH;

export const formatSalary = (rupees: number): string =>
  `₹${rupeesToLakh(rupees).toLocaleString("en-IN", { maximumFractionDigits: 2 })} LPA`;

export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Local calendar date as YYYY-MM-DD. */
export const toDateInput = (date: Date): string =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");

/** Calendar arithmetic on YYYY-MM-DD, free of time zones. */
export const addDaysTo = (date: string, days: number): string => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/** Whole days from today to the end of the plan. Never negative. */
export const daysRemaining = (startDate: string, durationDays: number, today: string): number =>
  Math.max(0, daysBetween(today, startDate) + durationDays);

/** Splits "React, Node.js" into trimmed, non-empty items. */
export const splitList = (value: string): string[] => value.split(",").map((item) => item.trim()).filter(Boolean);

export const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** 135 becomes "2 h 15 min". */
export const formatMinutes = (minutes: number): string =>
  [minutes >= 60 && `${Math.floor(minutes / 60)} h`, (minutes % 60 > 0 || minutes === 0) && `${minutes % 60} min`]
    .filter(Boolean)
    .join(" ");

/** Rounded, for totals where minutes would be false precision. */
export const formatHours = (minutes: number): string => `${Math.max(1, Math.round(minutes / 60))} h`;

/** A calendar date such as "Fri, 1 Jan". Read as UTC, so it is the same day in every time zone. */
export const formatDay = (date: string): string =>
  new Date(date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Today's date in full, such as "Friday, 1 January". */
export const formatLongDay = (date: string): string =>
  new Date(date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export const formatDayRange = (from: string, to: string): string => `${formatDay(from)} to ${formatDay(to)}`;

/** The week that contains today, or the nearest one when the plan has not started or is over. */
export const findCurrentWeek = <T extends { endDate: string }>(weeks: T[], today: string): T | undefined =>
  weeks.find((week) => week.endDate >= today) ?? weeks.at(-1);

/** Every calendar date from one to another, both included. */
export const listDates = (from: string, to: string): string[] =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDaysTo(from, index));

/** Measured study time, such as "1 h 5 min". */
export const formatStudyTime = (seconds: number): string =>
  seconds > 0 && seconds < 60 ? "under 1 min" : formatMinutes(Math.floor(seconds / 60));

/** A running clock, such as "1:05:09". */
export const formatClock = (seconds: number): string =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, "0")))
    .join(":");

/** A calendar date such as "1 Jan", for chart labels. */
export const formatShortDay = (date: string): string =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export const toPercent = (part: number, whole: number): number => (whole === 0 ? 0 : Math.min(100, Math.round((part / whole) * 100)));
