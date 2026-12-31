"use client";

import type { DailyTask, StudyWeekResponse, StudyWeekSummary, TaskStatus } from "@careerpilot/shared-types";
import { ChevronDown, Circle, CircleCheck, CircleSlash, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { apiFetch } from "@/lib/api-client";
import { formatDay, formatDayRange, formatHours, formatMinutes } from "@/lib/format";
import { WEEK_STATUS, weekStatus } from "@/lib/roadmap";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const TASK_STATUS: Record<TaskStatus, { icon: LucideIcon; label: string; className: string }> = {
  TODO: { icon: Circle, label: "To do", className: "text-muted-foreground" },
  DONE: { icon: CircleCheck, label: "Done", className: "text-success" },
  SKIPPED: { icon: CircleSlash, label: "Skipped", className: "text-warning" },
};

const DayList = ({ tasks }: { tasks: DailyTask[] }) => (
  <ul className="grid gap-4 sm:grid-cols-2">
    {[...Map.groupBy(tasks, (task) => task.scheduledFor)].map(([date, dayTasks]) => (
      <li key={date} className="min-w-0 rounded-md bg-[#0b0c0e] p-4">
        <p className="mb-2 text-sm font-medium">{formatDay(date)}</p>
        <ul className="grid gap-1.5 text-sm">
          {dayTasks.map((task) => {
            const { icon: Icon, label, className } = TASK_STATUS[task.status];
            return (
              <li key={task.id} className="flex items-start gap-2">
                <Icon role="img" aria-label={label} className={cn("mt-0.5 size-4 shrink-0", className)} />
                <span className="min-w-0 flex-1">{task.title}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{formatMinutes(task.estimatedMinutes)}</span>
              </li>
            );
          })}
        </ul>
      </li>
    ))}
  </ul>
);

type WeekCardProps = { planId: string; week: StudyWeekSummary; today: string };

/** A stop on the roadmap. Its daily tasks are loaded when it is opened. */
export const WeekCard = ({ planId, week, today }: WeekCardProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [tasks, setTasks] = useState<DailyTask[] | null>(null);
  const { error, run } = useAction();
  const status = weekStatus(week, today);
  const panelId = `week-${week.number}-tasks`;

  const toggle = () => {
    setIsOpen(!isOpen);
    // Loaded again each time, because a task may have been finished since.
    if (!isOpen) void run(async () => setTasks((await apiFetch<StudyWeekResponse>(`/study-plans/${planId}/weeks/${week.number}`)).week.tasks));
  };

  return (
    <li className="group relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 pb-4 last:pb-0">
      <span aria-hidden className={cn("absolute top-9 bottom-0 left-[1.125rem] w-0.5 -translate-x-1/2 group-last:hidden", week.endDate < today ? "bg-progress" : "bg-secondary")} />
      <span aria-hidden className={cn("relative mt-3.5 grid size-9 place-items-center rounded-full border text-sm font-medium tabular-nums", WEEK_STATUS[status].marker)}>
        {week.number}
      </span>
      <div className={cn("min-w-0 rounded-md bg-[#0b0c0e] p-4 transition-colors hover:bg-[#0e1012] sm:p-5", status === "ACTIVE" && "border-highlight/35 bg-highlight/5")}>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={`/roadmap/${planId}?week=${week.number}`} aria-current={status === "ACTIVE" ? "step" : undefined} className="text-lg font-semibold hover:underline">
                Week {week.number}
              </Link>
              <StatusBadge tone={WEEK_STATUS[status].tone}>{WEEK_STATUS[status].label}</StatusBadge>
              <span className="text-sm text-muted-foreground">
                {formatDayRange(week.startDate, week.endDate)}
                {week.plannedMinutes > 0 && `, ${formatHours(week.plannedMinutes)}`}
              </span>
            </div>
            <p className="mt-1.5 max-w-prose text-pretty">{week.milestone ?? "Not written yet"}</p>
            {week.skillNames.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{week.skillNames.join(", ")}</p>}
          </div>
          {week.taskCount > 0 && (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? panelId : undefined}
              aria-label={`Daily tasks of week ${week.number}`}
              onClick={toggle}
              className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              <ChevronDown aria-hidden className={cn("size-5 transition-transform duration-200", isOpen && "rotate-180")} />
            </button>
          )}
        </div>
        {week.taskCount > 0 && (
          <div className="mt-4 flex items-center gap-4">
            <ProgressBar value={week.doneTaskCount} max={week.taskCount} className="flex-1" />
            <span className="text-sm text-muted-foreground tabular-nums">
              {week.doneTaskCount} of {week.taskCount} tasks
            </span>
          </div>
        )}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div id={panelId} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="pt-5">
                <FormError message={error?.message} />
                {tasks ? <DayList tasks={tasks} /> : !error && <Skeleton className="h-32 rounded-md" />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
};
