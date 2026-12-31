import type { TodayResponse } from "@careerpilot/shared-types";
import Link from "next/link";
import { StartTimerButton } from "@/components/tracking/start-timer-button";
import { PrimaryButton } from "@/components/ui/button";
import { formatMinutes } from "@/lib/format";
import { headlineFor, startHeadline } from "@/lib/today";
import { DailyQuote } from "./daily-quote";

/** A step to take before there is anything to study. */
export type NextStep = { title: string; text: string; href: string; action: string };

type TodayHeaderProps = { greeting: string; day: TodayResponse; next: NextStep | null; hasTimer: boolean; /** Set until the first day of the roadmap. */ startsOn?: string };

const describeDay = ({ tasks, checkin }: TodayResponse): string => {
  const task = tasks.find(({ status }) => status === "TODO");
  if (task) return `Next is ${task.title}, ${formatMinutes(task.estimatedMinutes)}.`;
  if (tasks.length === 0) return "Enjoy the rest.";
  return checkin ? "You've checked in too. See you tomorrow." : "Take a minute to note how it went.";
};

const TodayActions = ({ day, hasTimer }: Pick<TodayHeaderProps, "day" | "hasTimer">) => {
  const task = day.tasks.find(({ status }) => status === "TODO");
  const isAllDone = !task && day.tasks.length > 0;
  const checkIn = day.checkin ? "Change today's check-in" : "Write today's check-in";
  return isAllDone && !day.checkin ? (
    <PrimaryButton asChild>
      <Link href="/tasks#check-in">{checkIn}</Link>
    </PrimaryButton>
  ) : (
    <>
      <Link href="/tasks#check-in" className="py-3 text-sm hover:underline">
        {checkIn}
      </Link>
      {task && !hasTimer && <StartTimerButton taskId={task.id} label="Start timer" isMain />}
    </>
  );
};

/** What the day looks like, and the one thing to do now. */
export const TodayHeader = ({ greeting, day, next, hasTimer, startsOn }: TodayHeaderProps) => {
  const step = day.hasPlan ? null : next;
  return (
    <header className="flex flex-wrap items-center gap-x-9 gap-y-6">
      <div className="min-w-0 max-w-xl">
        <p className="text-sm text-muted-foreground">{greeting}</p>
        <h1 className="mt-1 text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.1] font-light tracking-tight break-words">{step?.title ?? (startsOn ? startHeadline(startsOn, day.today) : headlineFor(day))}</h1>
        <p className="mt-2 text-pretty text-muted-foreground">{step?.text ?? (startsOn ? "Your roadmap is ready. Nothing is due before then." : describeDay(day))}</p>
      </div>
      <div className="min-w-0 flex-1 basis-72">
        <DailyQuote today={day.today} />
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {step ? (
          <PrimaryButton asChild>
            <Link href={step.href}>{step.action}</Link>
          </PrimaryButton>
        ) : (
          <TodayActions day={day} hasTimer={hasTimer} />
        )}
      </div>
    </header>
  );
};
