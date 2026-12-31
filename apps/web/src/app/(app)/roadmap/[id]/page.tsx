import type {
  ActiveStudyPlanResponse,
  AiStatusResponse,
  StudyModule,
  StudyModulesResponse,
  StudyPlan,
  StudyPlanResponse,
  StudyWeekResponse,
} from "@careerpilot/shared-types";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { DayTasks } from "@/components/roadmap/day-tasks";
import { RewriteWeek } from "@/components/roadmap/rewrite-week";
import { Button } from "@/components/ui/button";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { SectionHeader } from "@/components/ui/section-header";
import { apiGet } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";
import { findCurrentWeek, formatDayRange, formatHours, listDates, toPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Roadmap week" };

type WeekPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ week?: string | string[] }> };

const VERSION_NOTES: Partial<Record<StudyPlan["status"], string>> = {
  ARCHIVED: "This is an older version. It was replaced by your current roadmap.",
  GENERATING: "This roadmap is still being written, so some tasks have no details yet.",
  PAUSED: "This roadmap is paused, so some tasks have no details yet.",
};

const WeekNav = ({ plan, week }: { plan: StudyPlan; week: number }) => (
  <nav aria-label="Weeks" className="flex gap-3">
    {week > 1 && (
      <Button asChild variant="secondary" size="sm">
        <Link href={`/roadmap/${plan.id}?week=${week - 1}`}>Previous week</Link>
      </Button>
    )}
    {week < plan.weekCount && (
      <Button asChild variant="secondary" size="sm">
        <Link href={`/roadmap/${plan.id}?week=${week + 1}`}>Next week</Link>
      </Button>
    )}
  </nav>
);

const BulletList = ({ title, items }: { title: string; items: string[] }) => (
  <div>
    <h4 className="text-sm text-muted-foreground">{title}</h4>
    <ul className="mt-1 list-disc pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </div>
);

const ModuleDetails = ({ module }: { module: StudyModule }) => (
  <li className="grid gap-3 py-4">
    <div className="flex items-baseline justify-between gap-4">
      <h3 className="font-semibold">{module.title}</h3>
      <p className="text-sm text-muted-foreground tabular-nums">{formatHours(module.plannedMinutes)} in all</p>
    </div>
    {module.objectives.length > 0 && (
      <div className="grid gap-4 sm:grid-cols-2">
        <BulletList title="You will learn to" items={module.objectives} />
        <BulletList title="Finished when" items={module.completionCriteria} />
      </div>
    )}
  </li>
);

const WeekPage = async ({ params, searchParams }: WeekPageProps) => {
  const [{ id }, query, { today }] = await Promise.all([params, searchParams, requireUser()]);
  const path = `/study-plans/${encodeURIComponent(id)}`;
  const { plan } = await apiGet<StudyPlanResponse>(path);
  const number = typeof query.week === "string" ? query.week : String(findCurrentWeek(plan.weeks, today)?.number ?? 1);
  const [{ week }, { modules }, { unfinished }, ai] = await Promise.all([
    apiGet<StudyWeekResponse>(`${path}/weeks/${encodeURIComponent(number)}`),
    apiGet<StudyModulesResponse>(`${path}/modules`),
    apiGet<ActiveStudyPlanResponse>("/study-plans/active"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  const note = VERSION_NOTES[plan.status];
  const weekModules = modules.filter((module) => module.weekNumbers.includes(week.number));
  const hasRewritableTasks = week.tasks.some((task) => task.difficulty !== null && task.status !== "DONE");
  const canRewrite = plan.status === "ACTIVE" && !unfinished && ai.configured && hasRewritableTasks;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`Week ${week.number} of ${plan.weekCount}`}
        parent={{ href: "/roadmap", label: "Study roadmap" }}
        description={formatDayRange(week.startDate, week.endDate)}
        actions={<WeekNav plan={plan} week={week.number} />}
      />
      {note && <p className="rounded-lg border bg-secondary px-5 py-3">{note}</p>}
      {week.milestone && (
        <GlassCard className="flex flex-wrap items-center gap-x-8 gap-y-5">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-sm text-muted-foreground">Milestone</h2>
            <p className="mt-0.5 max-w-prose text-lg text-pretty">{week.milestone}</p>
          </div>
          <ProgressRing label="Tasks done this week" percent={toPercent(week.doneTaskCount, week.taskCount)} className="size-20" />
        </GlassCard>
      )}
      <GlassCard className="grid gap-8">
        <CardTitle className="sr-only">Daily tasks</CardTitle>
        {listDates(week.startDate, week.endDate).map((date) => (
          <DayTasks
            key={date}
            date={date}
            isToday={date === today}
            canTrack={plan.status === "ACTIVE"}
            tasks={week.tasks.filter((task) => task.scheduledFor === date)}
          />
        ))}
      </GlassCard>
      {weekModules.length > 0 && (
        <GlassCard>
          <SectionHeader title="Modules this week" />
          <ul className="mt-2 divide-y">
            {weekModules.map((module) => (
              <ModuleDetails key={module.id} module={module} />
            ))}
          </ul>
        </GlassCard>
      )}
      {canRewrite && (
        <GlassCard className="grid gap-4">
          <SectionHeader title="Rewrite this week's tasks" />
          <RewriteWeek key={week.number} planId={plan.id} weekNumber={week.number} />
        </GlassCard>
      )}
    </div>
  );
};

export default WeekPage;
