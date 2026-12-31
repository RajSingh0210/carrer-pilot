"use client";

import type { DailyTask } from "@careerpilot/shared-types";
import { FormError } from "@/components/forms/form-error";
import { apiFetch } from "@/lib/api-client";
import { formatMinutes, formatStudyTime } from "@/lib/format";
import { useRefreshingAction } from "@/lib/use-refreshing-action";
import { cn } from "@/lib/utils";

const describeTime = ({ status, actualSeconds, estimatedMinutes }: DailyTask): string => {
  if (status === "SKIPPED") return "Skipped";
  return actualSeconds > 0 ? `${formatStudyTime(actualSeconds)} of ${formatMinutes(estimatedMinutes)}` : formatMinutes(estimatedMinutes);
};

/** One of today's tasks, to tick off. */
export const TaskPill = ({ task }: { task: DailyTask }) => {
  const { isBusy, error, run } = useRefreshingAction();
  const isDone = task.status === "DONE";
  const toggle = () => void run(() => apiFetch(`/tasks/${task.id}/status`, { method: "PATCH", body: { status: isDone ? "TODO" : "DONE" } }));
  return (
    <li className="grid min-w-0 max-w-xl flex-1 basis-56 content-start gap-2">
      <label
        className={cn(
          "flex min-h-14 cursor-pointer items-center gap-3 rounded-[1.75rem] border bg-[#0e1012] py-2 pr-5 pl-3.5 text-sm leading-snug transition-colors hover:border-input",
          isBusy && "cursor-progress opacity-70",
        )}
      >
        <input type="checkbox" className="size-6 rounded-full" aria-label={`Done: ${task.title}`} checked={isDone} disabled={isBusy} onChange={toggle} />
        <span className="min-w-0">
          <span className={cn("line-clamp-2", task.status !== "TODO" && "text-muted-foreground")}>{task.title}</span>
          <span className="block text-[0.8125rem] text-muted-foreground">{describeTime(task)}</span>
        </span>
      </label>
      <FormError message={error?.message} />
    </li>
  );
};
