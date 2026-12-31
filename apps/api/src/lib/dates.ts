const DAY_MS = 86_400_000;

/** Calendar dates are stored as midnight UTC and handled as YYYY-MM-DD strings. */
export const toIsoDate = (date: Date): string => date.toISOString().slice(0, 10);
export const fromIsoDate = (date: string): Date => new Date(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number): string =>
  toIsoDate(new Date(fromIsoDate(date).getTime() + days * DAY_MS));

/** Whole days from one date to another. Negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number =>
  (fromIsoDate(to).getTime() - fromIsoDate(from).getTime()) / DAY_MS;

/** 0 is Sunday. */
export const weekdayOf = (date: string): number => fromIsoDate(date).getUTCDay();

/** The calendar date in a time zone. The en-CA locale writes dates as YYYY-MM-DD. */
export const dateIn = (timeZone: string, instant = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);

/** The Monday of the date's week. */
export const mondayOf = (date: string): string => addDays(date, -((weekdayOf(date) + 6) % 7));
