import type { StudyModuleKind } from "@careerpilot/shared-types";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { formatHours, plural } from "@/lib/format";
import type { Phase } from "@/lib/roadmap";
import { cn } from "@/lib/utils";

const PHASES: Record<StudyModuleKind, string> = {
  SKILL: "Learn the skills",
  PROJECT: "Build projects",
  INTERVIEW: "Prepare for interviews",
};
const STATUS: Record<Phase["status"], { label: string; tone: BadgeTone }> = {
  PAST: { label: "Weeks over", tone: "success" },
  ACTIVE: { label: "In progress", tone: "active" },
  UPCOMING: { label: "Upcoming", tone: "neutral" },
};
const TITLES_SHOWN = 6;

const describeWeeks = ({ firstWeek, lastWeek }: Phase): string => (firstWeek === lastWeek ? `Week ${firstWeek}` : `Weeks ${firstWeek} to ${lastWeek}`);

const WeekStrip = ({ phase, weekCount, currentWeek }: { phase: Phase; weekCount: number; currentWeek: number }) => (
  <div aria-hidden className="flex gap-1">
    {Array.from({ length: weekCount }, (_, index) => index + 1).map((week) => {
      const hasWork = phase.weekNumbers.includes(week);
      return (
        <span
          key={week}
          className={cn(
            "h-1 min-w-0 flex-1 rounded-full",
            !hasWork && "bg-secondary",
            hasWork && (week < currentWeek ? "bg-progress" : week === currentWeek ? "bg-lamp" : "bg-highlight/35"),
          )}
        />
      );
    })}
  </div>
);

type PhaseTimelineProps = { phases: Phase[]; weekCount: number; currentWeek: number };

/** The kinds of work over the weeks of the roadmap. Phases can overlap. */
export const PhaseTimeline = ({ phases, weekCount, currentWeek }: PhaseTimelineProps) => (
  <ol>
    {phases.map((phase) => {
      const title = PHASES[phase.kind];
      const status = STATUS[phase.status];
      const hidden = phase.titles.length - TITLES_SHOWN;
      return (
        <li key={phase.kind} className="grid gap-4 border-t py-5 first:border-t-0 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="min-w-0 flex-1 basis-48">
              <h3 className="text-lg font-normal">{title}</h3>
              <p className="text-sm text-muted-foreground">
                {describeWeeks(phase)}, {formatHours(phase.plannedMinutes)}
              </p>
            </div>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </div>
          <WeekStrip phase={phase} weekCount={weekCount} currentWeek={currentWeek} />
          <p className="text-sm text-muted-foreground">
            {phase.titles.slice(0, TITLES_SHOWN).join(", ")}
            {hidden > 0 && ` and ${plural(hidden, "more module")}`}
          </p>
        </li>
      );
    })}
  </ol>
);
