import type {
  ActiveStudyPlanResponse,
  AssessmentsResponse,
  CareerProfile,
  CareerProfileResponse,
  CheckinsResponse,
  CurrentStudySessionResponse,
  MySkillsResponse,
  PracticeQuizzesResponse,
  ProgressDashboard,
  ProgressHistory,
  RecommendationsResponse,
  StudyModulesResponse,
  StudyPlan,
  StudyWeekResponse,
  TasksResponse,
  TodayResponse,
} from "@careerpilot/shared-types";
import type { Metadata } from "next";
import Link from "next/link";
import { completionOf, GoalCard, TodayCard, WeekCard } from "@/components/dashboard/progress-cards";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { SkillGaps } from "@/components/dashboard/skill-gaps";
import { TodayHeader, type NextStep } from "@/components/dashboard/today-header";
import { TodayStrip } from "@/components/dashboard/today-strip";
import { UpcomingMilestones } from "@/components/dashboard/upcoming-milestones";
import { WeekTimeline } from "@/components/dashboard/week-timeline";
import { HowItWorks } from "@/components/how-it-works";
import { RecommendationList } from "@/components/recommendations/recommendation-list";
import { CardTitle } from "@/components/ui/glass-card";
import { listActivity } from "@/lib/activity";
import { apiGet } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";
import { findCurrentWeek, plural } from "@/lib/format";
import { partOfDay } from "@/lib/today";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Today" };

const GAPS_SHOWN = 4;
const RECOMMENDATIONS_SHOWN = 3;
const MILESTONES_SHOWN = 3;
const ACTIVITIES_SHOWN = 6;

/** What blocks the user from studying, if anything. */
const chooseNextStep = (
  profile: CareerProfile,
  hasUnfinished: boolean,
  unmeasured: number,
  { active, unfinished }: ActiveStudyPlanResponse,
): NextStep | null => {
  if (!profile.completedAt) {
    return { title: "Set up your profile", text: "Tell us where you are and which job you want.", href: "/onboarding", action: "Continue setup" };
  }
  if (hasUnfinished) {
    return { title: "Finish your assessment", text: "Your answers so far are saved.", href: "/assessment", action: "Go to assessment" };
  }
  if (unfinished) {
    return unfinished.status === "PAUSED"
      ? { title: "Your roadmap is paused", text: "It needs you to resume it.", href: "/roadmap", action: "See why" }
      : { title: "Your roadmap is being written", text: "You can leave it running.", href: "/roadmap", action: "See progress" };
  }
  if (active) return null;
  if (unmeasured > 0) {
    const text = `${plural(unmeasured, "skill")} your target role needs ${unmeasured === 1 ? "has" : "have"} no measured level yet.`;
    return { title: "Measure your skills", text, href: "/assessment", action: "Choose skills" };
  }
  return {
    title: "Your baseline is complete",
    text: "Next, turn your skill gaps into a day-by-day study roadmap.",
    href: "/roadmap",
    action: "Create roadmap",
  };
};

/** The tasks of the week to open with, and the names of what they belong to. */
const loadTimeline = async (plan: StudyPlan, today: string) => {
  const openWeek = findCurrentWeek(plan.weeks, today)?.number;
  if (openWeek === undefined) return null;
  const [{ week }, { modules }] = await Promise.all([
    apiGet<StudyWeekResponse>(`/study-plans/${plan.id}/weeks/${openWeek}`),
    apiGet<StudyModulesResponse>(`/study-plans/${plan.id}/modules`),
  ]);
  return { openWeek, openTasks: week.tasks, moduleTitles: Object.fromEntries(modules.map(({ id, title }) => [id, title])) };
};

const StepNotice = ({ step }: { step: NextStep }) => (
  <p className="text-muted-foreground">
    <span className="text-foreground">{step.title}.</span> {step.text}{" "}
    <Link href={step.href} className="text-foreground underline">
      {step.action}
    </Link>
  </p>
);

const DashboardPage = async () => {
  const { fullName, timeZone, emailVerification } = await requireUser();
  const [{ profile }, { skills }, { assessments }, plans, day, progress, { recommendations }, { session }, { tasks }, { quizzes }, { checkins }, history] = await Promise.all([
    apiGet<CareerProfileResponse>("/career-profile"),
    apiGet<MySkillsResponse>("/skills/me"),
    apiGet<AssessmentsResponse>("/assessments"),
    apiGet<ActiveStudyPlanResponse>("/study-plans/active"),
    apiGet<TodayResponse>("/tasks/today"),
    apiGet<ProgressDashboard>("/progress/dashboard"),
    apiGet<RecommendationsResponse>("/recommendations"),
    apiGet<CurrentStudySessionResponse>("/study-sessions/current"),
    apiGet<TasksResponse>("/tasks?view=finished"),
    apiGet<PracticeQuizzesResponse>("/practice"),
    apiGet<CheckinsResponse>("/check-ins"),
    apiGet<ProgressHistory>("/progress/weekly"),
  ]);
  const { today } = day;
  const required = skills.filter((skill) => skill.requiredLevel !== null && skill.isAssessable);
  const measured = required.filter((skill) => skill.assessedLevel !== null);
  const gaps = measured.filter((skill) => (skill.gap ?? 0) > 0).sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0));
  const hasUnfinished = assessments.some((assessment) => assessment.status === "IN_PROGRESS");
  const next = chooseNextStep(profile, hasUnfinished, required.length - measured.length, plans);
  const milestones = (plans.active?.weeks ?? []).filter((week) => week.endDate >= today && week.milestone).slice(0, MILESTONES_SHOWN);
  const activities = listActivity({ tasks, assessments, quizzes, checkins, timeZone }).slice(0, ACTIVITIES_SHOWN);
  const timeline = plans.active && (await loadTimeline(plans.active, today));
  // Before the first study time there is nothing to chart, and the goal gets the room.
  const hasProgress = day.hasPlan || history.totalSeconds > 0;

  return (
    <div className="stagger grid grid-cols-1 gap-8">
      <TodayHeader greeting={`${partOfDay(new Date(), timeZone)}, ${fullName.trim().split(/\s+/)[0]}`} day={day} next={next} hasTimer={session !== null} startsOn={plans.active && plans.active.startDate > today ? plans.active.startDate : undefined} />
      {(day.tasks.length > 0 || day.overdueCount > 0) && <TodayStrip day={day} />}
      {day.hasPlan && next && <StepNotice step={next} />}
      <div className={cn("grid", hasProgress ? "gap-3.5 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.6fr]" : "items-center gap-x-14 gap-y-8 md:grid-cols-2")}>
        {hasProgress && <TodayCard progress={progress} isStudying={session?.status === "RUNNING"} />}
        <GoalCard profile={profile} plan={plans.active} completion={completionOf(progress)} today={today} isLarge={!hasProgress} />
        {hasProgress ? <WeekCard progress={progress} days={history.days} today={today} /> : <HowItWorks />}
      </div>
      {plans.active && timeline && <WeekTimeline key={plans.active.id} planId={plans.active.id} weeks={plans.active.weeks} today={today} {...timeline} />}
      <div className={cn("grid grid-cols-1 gap-x-14 gap-y-10 pt-2 md:grid-cols-2", recommendations.length > 0 && "xl:grid-cols-[1fr_1.25fr_0.9fr]")}>
        <section className="grid min-w-0 content-start gap-2">
          <CardTitle>Where you&apos;re short</CardTitle>
          {gaps.length > 0 ? (
            <SkillGaps skills={gaps.slice(0, GAPS_SHOWN)} />
          ) : measured.length > 0 ? (
            <p className="max-w-prose py-2 text-muted-foreground">Nowhere so far. Every skill you measured meets your target role.</p>
          ) : (
            <p className="max-w-prose py-2 text-muted-foreground">
              Nothing is measured yet. An{" "}
              <Link href="/assessment" className="text-foreground underline">
                assessment
              </Link>{" "}
              shows where you are below your target role.
            </p>
          )}
        </section>
        {recommendations.length > 0 && (
          <section className="min-w-0">
            <RecommendationList recommendations={recommendations.slice(0, RECOMMENDATIONS_SHOWN)} />
          </section>
        )}
        <section className="grid min-w-0 content-start gap-2">
          <CardTitle>Lately</CardTitle>
          {activities.length > 0 ? (
            <RecentActivity activities={activities} today={today} />
          ) : (
            <p className="max-w-prose py-2 text-muted-foreground">Finished tasks, assessments, practice and check-ins will be listed here.</p>
          )}
        </section>
      </div>
      {plans.active && milestones.length > 0 && (
        <section className="grid min-w-0 gap-2 border-t border-secondary pt-8">
          <CardTitle>Coming milestones</CardTitle>
          <UpcomingMilestones planId={plans.active.id} weeks={milestones} today={today} />
        </section>
      )}
      {emailVerification === "PENDING" && (
        <p className="text-sm text-muted-foreground">
          Verify your email so that you can reset a forgotten password.{" "}
          <Link href="/settings" className="text-foreground underline">
            Open settings
          </Link>
        </p>
      )}
    </div>
  );
};

export default DashboardPage;
