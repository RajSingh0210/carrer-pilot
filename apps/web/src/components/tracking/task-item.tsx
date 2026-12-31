"use client";

import type { DailyTask, TaskKind, TaskStatus } from "@careerpilot/shared-types";
import { BookOpen, ChevronRight, ClipboardCheck, Clock, Dumbbell, Hammer, MessagesSquare, RotateCcw, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { apiFetch } from "@/lib/api-client";
import { formatMinutes, formatStudyTime } from "@/lib/format";
import { DIFFICULTY_LABELS, DIFFICULTY_TONES, PRIORITY_LABELS, TASK_KIND_LABELS } from "@/lib/labels";
import { useRefreshingAction } from "@/lib/use-refreshing-action";
import { cn } from "@/lib/utils";
import { StartTimerButton } from "./start-timer-button";
import { TaskNotes } from "./task-notes";

const describeTask = ({ priority, skills }: DailyTask): string =>
  [`${PRIORITY_LABELS[priority]} priority`, skills.length > 0 && `covers ${skills.map((skill) => skill.name).join(", ")}`].filter(Boolean).join(", ");

const KIND_ICONS: Record<TaskKind, LucideIcon> = { LEARN: BookOpen, PRACTICE: Dumbbell, PROJECT: Hammer, INTERVIEW: MessagesSquare, REVISION: RotateCcw, CHECKPOINT: ClipboardCheck };

const TaskBadges = ({ task }: { task: DailyTask }) => {
  const KindIcon = KIND_ICONS[task.kind];
  return (
    <span className="mt-2 flex flex-wrap items-center gap-2">
      <StatusBadge>
        <KindIcon className="size-3.5" aria-hidden />
        {TASK_KIND_LABELS[task.kind]}
      </StatusBadge>
      {task.difficulty && <StatusBadge tone={DIFFICULTY_TONES[task.difficulty]}>{DIFFICULTY_LABELS[task.difficulty]}</StatusBadge>}
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
        <Clock className="size-3.5" aria-hidden />
        <span>
          {task.actualSeconds > 0 && `${formatStudyTime(task.actualSeconds)} of `}
          {formatMinutes(task.estimatedMinutes)}
        </span>
      </span>
      {task.status === "SKIPPED" && <StatusBadge tone="warning">Skipped</StatusBadge>}
    </span>
  );
};

const TaskText = ({ task }: { task: DailyTask }) => {
  const assessable = task.skills.filter((skill) => skill.isAssessable).map((skill) => skill.slug);
  return (
    <>
      {task.objective ? (
        <>
          <p>{task.objective}</p>
          <p className="whitespace-pre-line">{task.instructions}</p>
          <p>
            <span className="font-medium">Done when: </span>
            {task.completionCriteria}
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">The details of this task aren&apos;t written yet.</p>
      )}
      <p className="text-sm text-muted-foreground">{describeTask(task)}</p>
      {task.kind === "CHECKPOINT" && assessable.length > 0 && (
        <Link href={`/assessment?skills=${assessable.join(",")}`} className="font-medium underline">
          Choose this week&apos;s assessment
        </Link>
      )}
    </>
  );
};

const TaskHelp = ({ task }: { task: DailyTask }) => {
  const [skill, ...others] = task.skills;
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
      <Link href={`/mentor?task=${task.id}`} className="text-highlight hover:underline">
        Ask the mentor
      </Link>
      {skill && others.length === 0 && (
        <Link href={`/practice?skill=${skill.slug}`} className="text-highlight hover:underline">
          Practise {skill.name}
        </Link>
      )}
    </p>
  );
};

type TaskItemProps = {
  task: DailyTask;
  isOpen?: boolean;
  /** False for older roadmap versions, which are read-only. */
  canTrack: boolean;
};

export const TaskItem = ({ task, isOpen = false, canTrack }: TaskItemProps) => {
  const { isBusy, error, run } = useRefreshingAction();
  const isDone = task.status === "DONE";
  const setStatus = (status: TaskStatus) =>
    void run(() => apiFetch(`/tasks/${task.id}/status`, { method: "PATCH", body: { status } }));

  return (
    <div className={cn("grid grid-cols-[1.25rem_1fr] gap-x-3.5 rounded-md bg-[#0b0c0e] px-4 transition-colors hover:bg-[#0e1012]", isDone && "bg-success/5")}>
      <input
        type="checkbox"
        className="mt-4 rounded-full"
        aria-label={`Done: ${task.title}`}
        checked={isDone}
        disabled={!canTrack || isBusy}
        onChange={() => setStatus(isDone ? "TODO" : "DONE")}
      />
      <div className="min-w-0">
        <details open={isOpen} className="group">
          <summary className="grid cursor-pointer list-none grid-cols-[1fr_1rem] items-start gap-x-3 py-3.5 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className={cn("block font-medium", task.status !== "TODO" && "text-muted-foreground", isDone && "line-through decoration-muted-foreground/60")}>{task.title}</span>
              <TaskBadges task={task} />
            </span>
            <ChevronRight aria-hidden className="mt-1 size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-90" />
          </summary>
          <div className="grid max-w-prose animate-rise gap-3 border-t pt-4 pb-5">
            <TaskText task={task} />
            {canTrack && (
              <>
                {task.status === "TODO" && <StartTimerButton taskId={task.id} label="Start timer" />}
                <TaskHelp task={task} />
                <TaskNotes key={task.notes} task={task} />
                {!isDone && (
                  <Button variant="ghost" size="sm" className="-ml-3 justify-self-start" disabled={isBusy} onClick={() => setStatus(task.status === "SKIPPED" ? "TODO" : "SKIPPED")}>
                    {task.status === "SKIPPED" ? "Put back on my list" : "Skip this task"}
                  </Button>
                )}
              </>
            )}
            {!canTrack && task.notes && <p className="whitespace-pre-line">Your notes: {task.notes}</p>}
          </div>
        </details>
        {error && (
          <div className="pb-3">
            <FormError message={error.message} />
          </div>
        )}
      </div>
    </div>
  );
};
