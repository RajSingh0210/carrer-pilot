import type { SkillPriority } from "@careerpilot/shared-types";
import { LevelBar } from "@/components/level-bar";
import { formatHours } from "@/lib/format";
import { LEVEL_BASIS_LABELS } from "@/lib/labels";

const describeTime = ({ focus, gap, plannedMinutes }: SkillPriority): string => {
  if (plannedMinutes > 0) return formatHours(plannedMinutes);
  if (gap === 0) return "On target";
  return focus === "SKIP" ? "Left out by you" : "No time left";
};

/** Hours for each skill beside the gap that explains them. */
export const TimeAllocation = ({ priorities }: { priorities: SkillPriority[] }) => {
  const rows = [...priorities].sort((a, b) => b.plannedMinutes - a.plannedMinutes);
  return (
    <ul className="grid gap-x-10 sm:grid-cols-2">
      {rows.map((priority) => (
        <li key={priority.skillId} className="grid content-start gap-2 border-t py-3">
          <p className="flex justify-between gap-4">
            <span className="font-medium">{priority.name}</span>
            <span className={priority.plannedMinutes > 0 ? "tabular-nums" : "text-muted-foreground"}>{describeTime(priority)}</span>
          </p>
          <LevelBar name={priority.name} level={priority.level} target={priority.requiredLevel} />
          <p className="text-sm text-muted-foreground">
            {priority.level} of {priority.requiredLevel}, {LEVEL_BASIS_LABELS[priority.levelBasis]}
          </p>
        </li>
      ))}
    </ul>
  );
};
