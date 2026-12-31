import type { Checkin } from "@careerpilot/shared-types";
import type { CheckinInput } from "@careerpilot/validation";
import type { DailyCheckin } from "../../generated/prisma/client";
import { fromIsoDate, toIsoDate } from "../../lib/dates";
import { prisma } from "../../lib/prisma";

const MAX_CHECKINS_LISTED = 30;

const toCheckin = ({ date, studied, completed, difficult, confidence, needsRevision }: DailyCheckin): Checkin => ({
  date: toIsoDate(date),
  studied,
  completed,
  difficult,
  confidence,
  needsRevision,
});

export const findCheckin = async (userId: string, date: string): Promise<Checkin | null> => {
  const row = await prisma.dailyCheckin.findUnique({ where: { userId_date: { userId, date: fromIsoDate(date) } } });
  return row && toCheckin(row);
};

export const listCheckins = async (userId: string): Promise<Checkin[]> =>
  (await prisma.dailyCheckin.findMany({ where: { userId }, orderBy: { date: "desc" }, take: MAX_CHECKINS_LISTED })).map(toCheckin);

/** One check-in a day. It can be changed until the day is over. */
export const saveCheckin = async (userId: string, today: string, input: CheckinInput): Promise<Checkin> => {
  const date = fromIsoDate(today);
  return toCheckin(
    await prisma.dailyCheckin.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, ...input },
      update: input,
    }),
  );
};
