import type { StudySession } from "@careerpilot/shared-types";
import { GlassCard } from "@/components/ui/glass-card";
import { SectionHeader } from "@/components/ui/section-header";
import { formatClock, formatMinutes, formatStudyTime } from "@/lib/format";
import { StartTimerButton } from "./start-timer-button";

type StudyTimerCardProps = { session: StudySession | null; todaySeconds: number; plannedMinutes: number };

/** Time studied today, and a timer for study that is not on the list. */
export const StudyTimerCard = ({ session, todaySeconds, plannedMinutes }: StudyTimerCardProps) => (
  <GlassCard className="grid gap-5">
    <SectionHeader title="Study timer" />
    <div>
      <p className="text-4xl font-light tracking-tight tabular-nums">{formatClock(todaySeconds)}</p>
      <p className="mt-1 text-sm text-muted-foreground">{plannedMinutes > 0 ? `Saved today, of ${formatMinutes(plannedMinutes)} planned` : "Saved today"}</p>
    </div>
    {session ? (
      <p className="text-sm text-muted-foreground">
        A timer is open at the top of the page. It had {formatStudyTime(session.activeSeconds)} when this page loaded.
      </p>
    ) : (
      <div className="grid gap-2">
        <StartTimerButton taskId={null} label="Start timer without a task" />
        <p className="text-sm text-muted-foreground">Studying something else? It still counts towards your day.</p>
      </div>
    )}
  </GlassCard>
);
