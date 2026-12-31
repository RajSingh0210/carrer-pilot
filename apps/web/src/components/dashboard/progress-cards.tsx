import type { CareerProfile, ProgressDashboard, ProgressHistory, StudyPlan } from "@careerpilot/shared-types";
import Link from "next/link";
import { useId } from "react";
import { Landscape } from "@/components/landscape";
import { addDaysTo, daysRemaining, formatDay, formatHours, formatMinutes, formatSalary, formatShortDay, formatStudyTime, listDates, plural, toPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const card = "relative isolate flex min-h-54 min-w-0 flex-col justify-between gap-4 overflow-hidden rounded-lg p-5";
const bigNumber = "text-4xl leading-none font-light tracking-tight tabular-nums";

/** Light from a lamp in the corner. */
const Beam = ({ isBright }: { isBright: boolean }) => {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 300 212" preserveAspectRatio="xMaxYMin slice" className={cn("absolute inset-0 -z-10 size-full transition-opacity duration-700", !isBright && "opacity-60")}>
      <defs>
        <linearGradient id={`${id}beam`} x1="1" y1="0" x2="0.1" y2="0.8">
          <stop offset="0" stopColor="#ffe2a0" />
          <stop offset="0.35" stopColor="#e79a1e" stopOpacity="0.75" />
          <stop offset="1" stopColor="#7a4a08" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}soft`} x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
      </defs>
      <path d="M286 14L96 74 168 208z" fill={`url(#${id}beam)`} filter={`url(#${id}soft)`} />
      <circle cx="272" cy="30" r="20" fill="#fff3d2" filter={`url(#${id}soft)`} />
    </svg>
  );
};

/** Study time today. The lamp is brighter while the timer runs. */
export const TodayCard = ({ progress, isStudying }: { progress: ProgressDashboard; isStudying: boolean }) => (
  <section aria-labelledby="studied-today" className={cn(card, "glass-lit")}>
    <Beam isBright={isStudying} />
    <h2 id="studied-today">Studied today</h2>
    <div>
      <p className={bigNumber}>{formatStudyTime(progress.todaySeconds)}</p>
      <p className="mt-2 text-sm text-[#d3d4d6]">
        {progress.todayPlannedMinutes > 0 ? `of ${formatMinutes(progress.todayPlannedMinutes)} planned` : "Nothing planned"}
        {progress.streakDays > 1 && `, ${plural(progress.streakDays, "day")} in a row`}
      </p>
    </div>
  </section>
);

const describeTimeLeft = (startDate: string, durationDays: number, today: string): string => {
  if (today < startDate) return `Starts ${formatDay(startDate)}`;
  const daysLeft = daysRemaining(startDate, durationDays, today);
  return daysLeft === 0 ? "The time is up" : `${plural(daysLeft, "day")} to go`;
};

type GoalCardProps = { profile: CareerProfile; plan: StudyPlan | null; completion: number; today: string; isLarge?: boolean };

/** The job at the end of the road. */
export const GoalCard = ({ profile: { targetTitle, targetSalary, startDate, durationDays }, plan, completion, today, isLarge = false }: GoalCardProps) => {
  const hasDates = startDate !== null && durationDays !== null;
  return (
    <section aria-label="Your career goal" className={cn(card, "text-[#fffaf0]", isLarge && "min-h-80")}>
      <Landscape className="-z-10" />
      <div>
        <h2 className="line-clamp-2 text-lg leading-snug break-words">{targetTitle ?? "Which job do you want?"}</h2>
        {targetTitle ? (
          <p className="mt-0.5 text-sm">
            {[targetSalary !== null && formatSalary(targetSalary), hasDates && `by ${formatShortDay(addDaysTo(startDate, durationDays - 1))}`].filter(Boolean).join(", ")}
          </p>
        ) : (
          <Link href="/onboarding" className="text-sm underline">
            Choose it in your profile
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        {plan && (
          <p>
            <span className={bigNumber}>{completion}%</span>
            <span className="ml-2 text-sm">of tasks done</span>
          </p>
        )}
        {hasDates && <p className="text-sm">{describeTimeLeft(startDate, durationDays, today)}</p>}
      </div>
    </section>
  );
};

const BAR_MAX_REM = 5.5;
const mondayOf = (date: string): string => addDaysTo(date, -((new Date(date).getUTCDay() + 6) % 7));
const weekdayOf = (date: string): string => new Date(date).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
const describePlanned = ({ weekPlannedToDateMinutes: planned }: ProgressDashboard): string => (planned > 0 ? ` of ${formatHours(planned)} planned so far` : "");
/** Short enough to stand on a bar: "4h 10m". */
const shortTime = (seconds: number): string => (seconds < 60 ? "" : formatMinutes(Math.floor(seconds / 60)).replace(" h", "h").replace(" min", "m"));

type WeekCardProps = { progress: ProgressDashboard; days: ProgressHistory["days"]; today: string };

/** Study time on each day from Monday to Sunday. */
export const WeekCard = ({ progress, days, today }: WeekCardProps) => {
  const monday = mondayOf(today);
  const secondsOn = new Map(days.map(({ date, seconds }) => [date, seconds]));
  const week = listDates(monday, addDaysTo(monday, 6)).map((date) => ({ date, seconds: secondsOn.get(date) ?? 0 }));
  const longest = Math.max(...week.map(({ seconds }) => seconds), 1);
  return (
    <section aria-labelledby="hours-this-week" className={cn(card, "glass-lit md:max-xl:col-span-2")}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="hours-this-week">Hours this week</h2>
        <p className="rounded-full bg-[#1d2025] px-3.5 py-1 text-[0.8125rem] text-[#c5c7cb] tabular-nums">
          {formatStudyTime(progress.weekSeconds)}
          {describePlanned(progress)}
        </p>
      </div>
      <ol className="grid grid-cols-7 gap-1.5 text-[0.8125rem] sm:gap-3">
        {week.map(({ date, seconds }) => (
          <li key={date} className="flex min-w-0 flex-col items-center justify-end gap-1.5">
            <span className="tabular-nums max-sm:text-xs max-sm:tracking-tight">{shortTime(seconds)}</span>
            <span
              aria-hidden
              className={cn(
                "w-full max-w-10 origin-bottom rounded-t-[0.6rem] rounded-b-[0.2rem]",
                seconds < 60 ? "bg-[#1f2227]" : date === today ? "bg-linear-to-b from-[#ffc65a] to-[#a8660c]" : "bg-linear-to-b from-[#8c9fba] to-[#39444f]",
              )}
              style={{ height: `${Math.max(0.375, (seconds / longest) * BAR_MAX_REM)}rem` }}
            />
            <span className={date === today ? "text-lamp" : "text-muted-foreground"}>{weekdayOf(date)}</span>
            {seconds < 60 && <span className="sr-only">no study time</span>}
          </li>
        ))}
      </ol>
    </section>
  );
};

export const completionOf = ({ roadmap }: ProgressDashboard): number => (roadmap ? toPercent(roadmap.tasksDone, roadmap.tasksTotal) : 0);
