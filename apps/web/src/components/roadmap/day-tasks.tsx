import type { DailyTask } from "@careerpilot/shared-types";
import { TaskItem } from "@/components/tracking/task-item";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDay, formatMinutes } from "@/lib/format";

type DayTasksProps = { date: string; tasks: DailyTask[]; isToday: boolean; canTrack: boolean };

export const DayTasks = ({ date, tasks, isToday, canTrack }: DayTasksProps) => {
  // Today opens at the task to do next.
  const openId = isToday ? tasks.find((task) => task.status === "TODO")?.id : undefined;
  return (
    <section aria-labelledby={`day-${date}`}>
      <div className="flex items-baseline justify-between gap-4 pb-3">
        <h3 id={`day-${date}`} className="flex items-center gap-2 text-lg font-semibold">
          {formatDay(date)}
          {isToday && <StatusBadge tone="active">Today</StatusBadge>}
        </h3>
        <p className="text-sm text-muted-foreground tabular-nums">
          {tasks.length === 0 ? "Rest day" : formatMinutes(tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0))}
        </p>
      </div>
      <div className="grid gap-2.5">
        {tasks.map((task) => (
          <TaskItem key={task.id} task={task} isOpen={task.id === openId} canTrack={canTrack} />
        ))}
      </div>
    </section>
);
};
