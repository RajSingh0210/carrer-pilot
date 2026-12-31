import type {
  ActiveStudyPlanResponse,
  AiStatusResponse,
  ApiErrorBody,
  CareerProfileResponse,
  StudyModulesResponse,
  StudyPlan,
  StudyPlanPreview,
  StudyPlanPreviewResponse,
  StudyPlansResponse,
  StudyPlanSummary,
} from "@careerpilot/shared-types";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { PlanProgress } from "@/components/roadmap/plan-progress";
import { RoadmapSetup } from "@/components/roadmap/roadmap-setup";
import { TimeAllocation } from "@/components/roadmap/time-allocation";
import { PhaseTimeline } from "@/components/roadmap/phase-timeline";
import { WeekCard } from "@/components/roadmap/week-card";
import { PrimaryButton, SecondaryButton } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { SectionHeader } from "@/components/ui/section-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { apiGet, fetchFromApi } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";
import { findCurrentWeek, formatDate, formatDayRange, plural, toPercent } from "@/lib/format";
import { listPhases, weekStatus } from "@/lib/roadmap";

export const metadata: Metadata = { title: "Study roadmap" };

/** 409 means the profile cannot give a roadmap yet, and the message says what to change. */
const loadPreview = async (): Promise<StudyPlanPreview | string> => {
  const { today } = await requireUser();
  const path = `/study-plans/preview?today=${today}`;
  const response = await fetchFromApi(path);
  if (response.status === 409) return ((await response.json()) as ApiErrorBody).error.message;
  if (!response.ok) throw new Error(`GET ${path} failed with status ${response.status}`);
  return ((await response.json()) as StudyPlanPreviewResponse).preview;
};

const Setup = async () => {
  const [{ profile }, ai, preview] = await Promise.all([
    apiGet<CareerProfileResponse>("/career-profile"),
    apiGet<AiStatusResponse>("/ai/status"),
    loadPreview(),
  ]);
  if (typeof preview !== "string") {
    return <RoadmapSetup preferences={profile.preferences} preview={preview} isAiConfigured={ai.configured} />;
  }
  return (
    <GlassCard className="grid justify-items-start gap-5">
      <SectionHeader title="Your profile needs a change first" description={preview} />
      <PrimaryButton asChild>
        <Link href={profile.completedAt ? "/profile" : "/onboarding"}>{profile.completedAt ? "Open career profile" : "Continue setup"}</Link>
      </PrimaryButton>
    </GlassCard>
  );
};

const Versions = ({ plans }: { plans: StudyPlanSummary[] }) => (
  <GlassCard>
    <SectionHeader title="Versions" />
    <ul className="mt-3 divide-y">
      {plans.map((plan) => (
        <li key={plan.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
          <Link href={`/roadmap/${plan.id}`} className="font-medium underline">
            Version {plan.version}
          </Link>
          {plan.status === "ACTIVE" && <StatusBadge tone="success">In use</StatusBadge>}
          <p className="ml-auto text-sm text-muted-foreground">
            {plan.reason}, {formatDate(plan.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  </GlassCard>
);

type CurrentPlanProps = {
  plan: StudyPlan;
  canChange: boolean;
  today: string;
  /** A newer version that is still being written. */
  progress: ReactNode;
};

/** 0 before the start, and one past the last week after the end, so that phases know where they stand. */
const weekNumberOn = ({ startDate, endDate, weekCount, weeks }: StudyPlan, today: string): number => {
  if (today < startDate) return 0;
  return today > endDate ? weekCount + 1 : (findCurrentWeek(weeks, today)?.number ?? 0);
};

const Overview = ({ plan, today }: { plan: StudyPlan; today: string }) => {
  const total = plan.weeks.reduce((sum, week) => sum + week.taskCount, 0);
  const done = plan.weeks.reduce((sum, week) => sum + week.doneTaskCount, 0);
  const completedWeeks = plan.weeks.filter((week) => weekStatus(week, today) === "COMPLETED").length;
  return (
    <GlassCard className="flex flex-wrap items-center gap-x-10 gap-y-6 sm:p-8">
      <ProgressRing label="Roadmap completed" percent={toPercent(done, total)} className="size-32" />
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-2xl font-semibold tracking-tight">
          {plan.weekCount} weeks to {plan.targetTitle}
        </h2>
        <p className="mt-2 text-muted-foreground tabular-nums">
          {done} of {total} tasks done, {plural(completedWeeks, "week")} completed
        </p>
      </div>
    </GlassCard>
  );
};

const CurrentPlan = async ({ plan, canChange, today, progress }: CurrentPlanProps) => {
  const { modules } = await apiGet<StudyModulesResponse>(`/study-plans/${plan.id}/modules`);
  const weekNumber = findCurrentWeek(plan.weeks, today)?.number ?? 1;
  const currentWeek = weekNumberOn(plan, today);
  const phases = listPhases(modules, currentWeek);
  return (
    <>
      <PageHeader
        title="Study roadmap"
        description={`${formatDayRange(plan.startDate, plan.endDate)}, version ${plan.version}`}
        actions={
          <>
            {canChange && (
              <SecondaryButton asChild>
                <Link href="/roadmap/revise">Change roadmap</Link>
              </SecondaryButton>
            )}
            <PrimaryButton asChild>
              <Link href={`/roadmap/${plan.id}?week=${weekNumber}`}>Open week {weekNumber}</Link>
            </PrimaryButton>
          </>
        }
      />
      {progress}
      <Overview plan={plan} today={today} />
      {phases.length > 0 && (
        <GlassCard className="grid gap-5">
          <SectionHeader title="Learning phases" description="Each strip is your whole roadmap, one mark for each week. Phases can overlap." />
          <PhaseTimeline phases={phases} weekCount={plan.weekCount} currentWeek={currentWeek} />
        </GlassCard>
      )}
      <GlassCard className="grid gap-6">
        <SectionHeader title="Weekly milestones" description="Open a week to see its daily tasks." />
        <ol>
          {plan.weeks.map((week) => (
            <WeekCard key={week.number} planId={plan.id} week={week} today={today} />
          ))}
        </ol>
      </GlassCard>
      <GlassCard className="grid gap-5">
        <SectionHeader title="Where your time goes" />
        <TimeAllocation priorities={plan.priorities} />
      </GlassCard>
    </>
  );
};

const RoadmapPage = async () => {
  const [{ today }, { active, unfinished }, { plans }] = await Promise.all([
    requireUser(),
    apiGet<ActiveStudyPlanResponse>("/study-plans/active"),
    apiGet<StudyPlansResponse>("/study-plans"),
  ]);
  const finished = plans.filter((plan) => plan.status === "ACTIVE" || plan.status === "ARCHIVED");

  return (
    <div className="grid gap-6">
      {!active && <PageHeader title="Study roadmap" />}
      {active && <CurrentPlan plan={active} canChange={!unfinished} today={today} progress={unfinished && <PlanProgress plan={unfinished} hasActivePlan />} />}
      {!active && unfinished && <PlanProgress plan={unfinished} hasActivePlan={false} />}
      {!active && !unfinished && <Setup />}
      {finished.length > 1 && <Versions plans={finished} />}
    </div>
  );
};

export default RoadmapPage;
