"use client";

import type { DailyTask, TaskDifficulty, TaskKind } from "@careerpilot/shared-types";
import { ListFilter } from "lucide-react";
import { useState } from "react";
import { DayTasks } from "@/components/roadmap/day-tasks";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { Select } from "@/components/ui/select";
import { plural } from "@/lib/format";
import { DIFFICULTY_LABELS, TASK_KIND_LABELS } from "@/lib/labels";

const ALL = "ALL";
const keysOf = <T extends string>(labels: Record<T, string>): T[] => Object.keys(labels) as T[];

type FilterProps<T extends string> = { label: string; all: string; labels: Record<T, string>; value: string; onChange: (value: string) => void };

const Filter = <T extends string>({ label, all, labels, value, onChange }: FilterProps<T>) => (
  <Select aria-label={label} className="h-10 w-auto min-w-40 text-sm max-sm:flex-1" value={value} onChange={(event) => onChange(event.target.value)}>
    <option value={ALL}>{all}</option>
    {keysOf(labels).map((key) => (
      <option key={key} value={key}>
        {labels[key]}
      </option>
    ))}
  </Select>
);

/** Tasks by day, narrowed down by kind and difficulty. */
export const TaskBoard = ({ tasks, today }: { tasks: DailyTask[]; today: string }) => {
  const [kind, setKind] = useState<string>(ALL);
  const [difficulty, setDifficulty] = useState<string>(ALL);
  const isFiltered = kind !== ALL || difficulty !== ALL;
  const shown = tasks.filter((task) => (kind === ALL || task.kind === kind) && (difficulty === ALL || task.difficulty === difficulty));
  const clear = () => {
    setKind(ALL);
    setDifficulty(ALL);
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Filter<TaskKind> label="Filter by type" all="All types" labels={TASK_KIND_LABELS} value={kind} onChange={setKind} />
        <Filter<TaskDifficulty> label="Filter by difficulty" all="Any difficulty" labels={DIFFICULTY_LABELS} value={difficulty} onChange={setDifficulty} />
        <p role="status" className="ml-auto text-sm text-muted-foreground tabular-nums">
          {isFiltered ? `${shown.length} of ${plural(tasks.length, "task")}` : plural(tasks.length, "task")}
        </p>
      </div>
      <GlassCard className="grid gap-8">
        {shown.length > 0 ? (
          [...Map.groupBy(shown, (task) => task.scheduledFor)].map(([date, dayTasks]) => <DayTasks key={date} date={date} tasks={dayTasks} isToday={date === today} canTrack />)
        ) : (
          <EmptyState icon={ListFilter} title="No tasks match these filters">
            <Button variant="secondary" size="sm" onClick={clear}>
              Clear filters
            </Button>
          </EmptyState>
        )}
      </GlassCard>
    </div>
  );
};
