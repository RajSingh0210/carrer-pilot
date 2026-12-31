import type { AssessmentsResponse, Checkin, CheckinsResponse, ProgressDashboard, ProgressHistory, SkillProgress, SkillProgressResponse } from "@careerpilot/shared-types";
import { ChartColumn, ClipboardCheck, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LevelBar } from "@/components/level-bar";
import { PageHeader } from "@/components/page-header";
import { ImprovementChart, type Improvement } from "@/components/charts/improvement-chart";
import { StudyCalendar } from "@/components/charts/study-calendar";
import { ActivityCharts, AssessmentChart } from "@/components/tracking/activity-charts";
import { SecondaryButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { SectionHeader } from "@/components/ui/section-header";
import { StatRow, type Stat } from "@/components/ui/stat-card";
import { apiGet } from "@/lib/api-server";
import { formatDay, formatStudyTime, plural, toPercent } from "@/lib/format";
import { CONFIDENCE_ANSWERS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Analytics" };

const WEAK_AREAS_SHOWN = 5;

const describeScores = ({ scores, level, requiredLevel }: SkillProgress): string => {
  const history = scores.length > 1 ? `Scores so far: ${scores.map((entry) => entry.score).join(", then ")}. ` : "";
  return requiredLevel === null ? `${history}Level ${level}.` : `${history}Level ${level} of the ${requiredLevel} you need.`;
};

const SkillRow = ({ skill }: { skill: SkillProgress }) => (
  <li className="grid content-start gap-2 border-t py-3">
    <p className="flex justify-between gap-4">
      <span className="font-medium">{skill.name}</span>
      <span className="text-sm text-muted-foreground tabular-nums">{skill.studySeconds > 0 && `${formatStudyTime(skill.studySeconds)} studied`}</span>
    </p>
    <LevelBar name={skill.name} level={skill.level} target={skill.requiredLevel} />
    <p className="text-sm text-muted-foreground">{skill.level === null ? "Not assessed yet" : describeScores(skill)}</p>
  </li>
);

const Skills = ({ skills }: { skills: SkillProgress[] }) => {
  const measured = skills.filter((skill) => skill.level !== null);
  const weak = measured.filter((skill) => (skill.gap ?? 0) > 0).sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0));
  const others = skills.filter((skill) => skill.level !== null || skill.studySeconds > 0);
  return (
    <>
      <GlassCard>
        <SectionHeader title="Weak areas" />
        {weak.length > 0 ? (
          <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
            {weak.slice(0, WEAK_AREAS_SHOWN).map((skill) => (
              <SkillRow key={skill.skillId} skill={skill} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted-foreground">
            {measured.length > 0 ? "Every skill you have assessed meets your target role. " : "Weak areas come from assessments. "}
            <Link href="/assessment" className="text-foreground underline">
              Take an assessment
            </Link>
          </p>
        )}
      </GlassCard>
      {others.length > 0 && (
        <GlassCard>
          <SectionHeader
            title="Progress by skill"
            description="Levels change only when you take an assessment. Study time is shown beside them, not counted in."
          />
          <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
            {others.map((skill) => (
              <SkillRow key={skill.skillId} skill={skill} />
            ))}
          </ul>
        </GlassCard>
      )}
    </>
  );
};

const CheckinRow = ({ checkin }: { checkin: Checkin }) => (
  <li className="grid gap-1 py-4">
    <p className="flex flex-wrap justify-between gap-x-4">
      <span className="font-medium">{formatDay(checkin.date)}</span>
      <span className="text-sm text-muted-foreground">
        {CONFIDENCE_ANSWERS[checkin.confidence]} confident{checkin.needsRevision && ", needs revision"}
      </span>
    </p>
    <p className="whitespace-pre-line">{checkin.studied}</p>
    {checkin.difficult && <p className="whitespace-pre-line text-muted-foreground">Difficult: {checkin.difficult}</p>}
  </li>
);

const listStats = (dashboard: ProgressDashboard, history: ProgressHistory): Stat[] => {
  const { roadmap, streakDays } = dashboard;
  return [
    { label: "Total study time", value: formatStudyTime(history.totalSeconds), detail: "Measured by the study timer" },
    { label: "Tasks finished", value: String(history.totalTasksDone), detail: "In every roadmap so far" },
    { label: "Current streak", value: plural(streakDays, "day"), detail: "Planned days off don't end it" },
    roadmap
      ? {
          label: "Roadmap completed",
         
          value: `${toPercent(roadmap.tasksDone, roadmap.tasksTotal)}%`,
          detail: `${roadmap.tasksDone} done, ${roadmap.tasksTotal - roadmap.tasksDone} to go`,
        }
      : { label: "Roadmap completed", value: "None", detail: "Create one to track it here" },
  ];
};

const IMPROVEMENTS_SHOWN = 6;

const listImprovements = (skills: SkillProgress[]): Improvement[] =>
  skills
    .flatMap(({ name, scores }) => {
      const [first] = scores;
      const latest = scores.at(-1);
      return first && latest && scores.length > 1 ? [{ name, first: first.score, latest: latest.score }] : [];
    })
    .sort((a, b) => Math.abs(b.latest - b.first) - Math.abs(a.latest - a.first))
    .slice(0, IMPROVEMENTS_SHOWN);

const TakeAssessment = () => (
  <SecondaryButton asChild size="sm">
    <Link href="/assessment">Go to assessment</Link>
  </SecondaryButton>
);

const AnalyticsPage = async () => {
  const [dashboard, history, { skills }, { checkins }, { assessments }] = await Promise.all([
    apiGet<ProgressDashboard>("/progress/dashboard"),
    apiGet<ProgressHistory>("/progress/weekly"),
    apiGet<SkillProgressResponse>("/progress/skills"),
    apiGet<CheckinsResponse>("/check-ins"),
    apiGet<AssessmentsResponse>("/assessments"),
  ]);
  const hasActivity = history.totalSeconds > 0 || history.totalTasksDone > 0;
  const improvements = listImprovements(skills);
  const hasScores = assessments.some((assessment) => assessment.averageScore !== null);

  return (
    <div className="stagger grid gap-6">
      <PageHeader title="Analytics" description="Everything here comes from your timer, tasks and assessments." />
      <StatRow stats={listStats(dashboard, history)} />
      <div className="grid gap-6 xl:grid-cols-2">
        {hasActivity ? (
          <>
            <ActivityCharts days={history.days} weeks={history.weeks} />
            <StudyCalendar days={history.days} streakDays={dashboard.streakDays} />
          </>
        ) : (
          <GlassCard className="xl:col-span-2">
            <EmptyState icon={ChartColumn} title="No study recorded yet" text="Start a timer or finish a task, and your charts will appear here.">
              <SecondaryButton asChild size="sm">
                <Link href="/tasks">Go to daily tasks</Link>
              </SecondaryButton>
            </EmptyState>
          </GlassCard>
        )}
        {hasScores ? (
          <AssessmentChart assessments={assessments} />
        ) : (
          <GlassCard>
            <EmptyState icon={ClipboardCheck} title="No assessment scores yet" text="Your average scores will be drawn here.">
              <TakeAssessment />
            </EmptyState>
          </GlassCard>
        )}
        {/* With the activity charts there is an odd number of cards, so the last one fills its row. */}
        <div className={cn("grid min-w-0 grid-cols-1", hasActivity && "xl:col-span-2")}>
          {improvements.length > 0 ? (
            <ImprovementChart skills={improvements} />
          ) : (
            <GlassCard>
              <EmptyState icon={TrendingUp} title="No improvement to compare yet" text="Assess a skill a second time to see how its score changed.">
                {hasScores && <TakeAssessment />}
              </EmptyState>
            </GlassCard>
          )}
        </div>
      </div>
      <Skills skills={skills} />
      {checkins.length > 0 && (
        <GlassCard>
          <SectionHeader title="Recent check-ins" />
          <ul className="mt-3 divide-y">
            {checkins.map((checkin) => (
              <CheckinRow key={checkin.date} checkin={checkin} />
            ))}
          </ul>
        </GlassCard>
      )}
    </div>
  );
};

export default AnalyticsPage;
