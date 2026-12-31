import type { ProgressHistory } from "@careerpilot/shared-types";
import { formatShortDay, formatStudyTime, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ChartFrame } from "./chart-frame";

type Day = ProgressHistory["days"][number];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR = 3600;
/** More study, more light. One hue, because it is one measure. */
const SHADES = [
  { from: 4 * HOUR, className: "bg-[#f4b63f] text-[#1a1206]", label: "4 h or more" },
  { from: 2 * HOUR, className: "bg-[#8f5c10] text-white", label: "2 to 4 h" },
  { from: 1, className: "bg-[#46300f] text-white", label: "Under 2 h" },
];
const NO_STUDY = "bg-secondary text-muted-foreground";
/** 0 is Monday. */
const weekdayOf = (date: string): number => (new Date(date).getUTCDay() + 6) % 7;
const isActive = ({ seconds, tasksDone }: Day): boolean => seconds > 0 || tasksDone > 0;

const describeDay = ({ seconds, tasksDone }: Day): string[] => [formatStudyTime(seconds), String(tasksDone)];

/** The last 30 days, a week to a row. */
export const StudyCalendar = ({ days, streakDays }: { days: Day[]; streakDays: number }) => (
  <ChartFrame
    title="Study streak history"
    description={`Active on ${days.filter(isActive).length} of the last ${plural(days.length, "day")}. Current streak: ${plural(streakDays, "day")}.`}
    columns={["Date", "Studied", "Tasks done"]}
    rows={days.map((day) => [formatShortDay(day.date), ...describeDay(day)])}
  >
    <div className="grid max-w-lg grid-cols-7 gap-1.5 text-center text-xs text-muted-foreground">
      {WEEKDAYS.map((weekday) => (
        <span key={weekday}>{weekday}</span>
      ))}
      {days.map((day, index) => (
        <span
          key={day.date}
          title={`${formatShortDay(day.date)}: ${formatStudyTime(day.seconds)}, ${plural(day.tasksDone, "task")} done`}
          style={index === 0 ? { gridColumnStart: weekdayOf(day.date) + 1 } : undefined}
          className={cn("grid h-9 place-items-center rounded-sm tabular-nums", SHADES.find(({ from }) => day.seconds >= from)?.className ?? NO_STUDY, day.seconds === 0 && day.tasksDone > 0 && "ring-1 ring-highlight/60")}
        >
          {Number(day.date.slice(-2))}
        </span>
      ))}
    </div>
    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
      {[{ className: NO_STUDY, label: "No timer" }, { className: `${NO_STUDY} ring-1 ring-highlight/60`, label: "Tasks only" }, ...[...SHADES].reverse()].map(({ className, label }) => (
        <span key={label} className="inline-flex items-center gap-2">
          <span className={cn("size-3 rounded-[3px]", className)} />
          {label}
        </span>
      ))}
    </p>
  </ChartFrame>
);
