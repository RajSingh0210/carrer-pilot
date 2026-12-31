import type { TodayResponse } from "@careerpilot/shared-types";
import Link from "next/link";
import { TaskPill } from "./task-pill";

const monthOf = (date: string): string => new Date(date).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });

/** Today's tasks on one line, between two hairlines. */
export const TodayStrip = ({ day: { today, tasks, overdueCount } }: { day: TodayResponse }) => (
  <section aria-label="Today's tasks" className="flex flex-wrap items-center gap-x-7 gap-y-4 border-y border-secondary py-4">
    <div className="flex items-center gap-4">
      <p aria-hidden className="w-13 rounded-md border bg-[#0e1012] py-1.5 text-center leading-tight">
        <span className="block text-lg tabular-nums">{Number(today.slice(-2))}</span>
        <span className="text-[0.8125rem] text-muted-foreground">{monthOf(today)}</span>
      </p>
      <div>
        <Link href="/tasks" className="text-muted-foreground hover:text-foreground hover:underline">
          Today&apos;s tasks
        </Link>
        <p className="tabular-nums">{tasks.length > 0 ? `${tasks.filter(({ status }) => status === "DONE").length} of ${tasks.length} done` : "A day off"}</p>
        {overdueCount > 0 && (
          <Link href="/tasks?view=overdue" className="text-sm text-lamp hover:underline">
            {overdueCount} overdue
          </Link>
        )}
      </div>
    </div>
    {tasks.length > 0 && (
      <ul className="flex min-w-0 flex-1 basis-[min(35rem,100%)] flex-wrap gap-2.5">
        {tasks.map((task) => (
          <TaskPill key={task.id} task={task} />
        ))}
      </ul>
    )}
  </section>
);
