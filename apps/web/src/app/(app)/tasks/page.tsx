import type { CurrentStudySessionResponse, ProgressDashboard, TasksResponse, TaskView, TodayResponse } from "@careerpilot/shared-types";
import { CalendarCheck, CalendarDays, ListTodo, Route, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { CheckinForm } from "@/components/tracking/checkin-form";
import { StudyTimerCard } from "@/components/tracking/study-timer-card";
import { TaskBoard } from "@/components/tracking/task-board";
import { PrimaryButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { SectionHeader } from "@/components/ui/section-header";
import { apiGet } from "@/lib/api-server";
import { formatLongDay, formatMinutes, toPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Daily tasks" };

const VIEWS = ["today", "upcoming", "finished", "overdue"] as const;
type View = (typeof VIEWS)[number];

const VIEW_LABELS: Record<View, string> = { today: "Today", upcoming: "Upcoming", finished: "Completed", overdue: "Overdue" };
const EMPTY: Record<TaskView, { icon: LucideIcon; title: string; text: string }> = {
  overdue: { icon: CalendarCheck, title: "Nothing is overdue", text: "You are up to date with your roadmap." },
  upcoming: { icon: CalendarDays, title: "No more tasks", text: "There are no more tasks in this roadmap." },
  finished: { icon: ListTodo, title: "Nothing completed yet", text: "Tasks you finish or skip will be listed here." },
};
/** The API's page size. */
const MAX_LISTED = 100;

const ViewTabs = ({ current, overdueCount }: { current: View; overdueCount: number }) => (
  <nav aria-label="Task lists" className="glass flex max-w-full gap-1 justify-self-start overflow-x-auto rounded-lg p-1.5">
    {VIEWS.map((view) => (
      <Link
        key={view}
        href={view === "today" ? "/tasks" : `/tasks?view=${view}`}
        aria-current={view === current ? "page" : undefined}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-inset sm:px-4",
          view === current ? "bg-highlight/20 text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        {VIEW_LABELS[view]}
        {view === "overdue" && overdueCount > 0 && <span className="rounded-full bg-warning/15 px-1.5 text-xs leading-5 text-warning tabular-nums">{overdueCount}</span>}
      </Link>
    ))}
  </nav>
);

const TaskList = async ({ view, today }: { view: TaskView; today: string }) => {
  const { tasks } = await apiGet<TasksResponse>(`/tasks?view=${view}`);
  if (tasks.length === 0) {
    return (
      <GlassCard>
        <EmptyState {...EMPTY[view]} />
      </GlassCard>
    );
  }
  return (
    <>
      {view === "overdue" && (
        <p className="max-w-prose text-muted-foreground">
          Do these when you can, or skip what you no longer need. If you are far behind,{" "}
          <Link href="/roadmap/revise" className="text-foreground underline">
            rebuild your roadmap
          </Link>{" "}
          to spread the work over the time you have left.
        </p>
      )}
      <TaskBoard key={view} tasks={tasks} today={today} />
      {tasks.length === MAX_LISTED && <p className="text-sm text-muted-foreground">Showing {MAX_LISTED} tasks. Your roadmap has them all.</p>}
    </>
  );
};

const Today = ({ day }: { day: TodayResponse }) => (
  <>
    {day.tasks.length > 0 ? (
      <TaskBoard tasks={day.tasks} today={day.today} />
    ) : (
      <GlassCard>
        <EmptyState icon={CalendarDays} title="Nothing is planned for today" text="Enjoy the rest." />
      </GlassCard>
    )}
    <GlassCard id="check-in" className="grid scroll-mt-24 gap-6 md:scroll-mt-6">
      <SectionHeader title="Daily check-in" description={day.checkin ? "Saved. You can change it until midnight." : "A minute at the end of your day."} />
      <CheckinForm key={day.today} checkin={day.checkin} finishedTitles={day.tasks.filter((task) => task.status === "DONE").map((task) => task.title)} />
    </GlassCard>
  </>
);

const DayProgress = ({ day }: { day: TodayResponse }) => {
  const done = day.tasks.filter((task) => task.status === "DONE");
  const minutesLeft = day.tasks.filter((task) => task.status === "TODO").reduce((sum, task) => sum + task.estimatedMinutes, 0);
  return (
    <GlassCard className="flex items-center gap-5">
      <ProgressRing label="Tasks done today" percent={toPercent(done.length, day.tasks.length)} className="size-24" />
      <div>
        <h2 className="font-semibold">Today&apos;s progress</h2>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {done.length} of {day.tasks.length} tasks done
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">{minutesLeft > 0 ? `${formatMinutes(minutesLeft)} left` : "Nothing left to do"}</p>
      </div>
    </GlassCard>
  );
};

const NoRoadmap = () => (
  <GlassCard>
    <EmptyState icon={Route} title="You have no roadmap yet" text="Your daily tasks come from your study roadmap.">
      <PrimaryButton asChild>
        <Link href="/roadmap">Go to study roadmap</Link>
      </PrimaryButton>
    </EmptyState>
  </GlassCard>
);

type TasksPageProps = { searchParams: Promise<{ view?: string | string[] }> };

const TasksPage = async ({ searchParams }: TasksPageProps) => {
  const [query, day, progress, { session }] = await Promise.all([
    searchParams,
    apiGet<TodayResponse>("/tasks/today"),
    apiGet<ProgressDashboard>("/progress/dashboard"),
    apiGet<CurrentStudySessionResponse>("/study-sessions/current"),
  ]);
  const view = VIEWS.find((name) => name === query.view) ?? "today";

  return (
    <div className="grid gap-6">
      <PageHeader title="Daily tasks" description={formatLongDay(day.today)} />
      {day.hasPlan ? (
        <>
          <ViewTabs current={view} overdueCount={day.overdueCount} />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="grid min-w-0 content-start gap-6">{view === "today" ? <Today day={day} /> : <TaskList view={view} today={day.today} />}</div>
            <aside aria-label="Today at a glance" className="grid min-w-0 content-start gap-6 md:max-xl:order-first md:max-xl:grid-cols-2">
              <DayProgress day={day} />
              <StudyTimerCard session={session} todaySeconds={progress.todaySeconds} plannedMinutes={progress.todayPlannedMinutes} />
            </aside>
          </div>
        </>
      ) : (
        <NoRoadmap />
      )}
    </div>
  );
};

export default TasksPage;
