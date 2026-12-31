"use client";

import type { AssessmentSummary, ProgressHistory } from "@careerpilot/shared-types";
import { TrendChart } from "@/components/charts/trend-chart";
import { formatDate, formatShortDay, formatStudyTime } from "@/lib/format";

const HOUR = 3600;

/** The smallest even number that fits, so that the middle line is a whole number too. */
const evenScale = (values: number[], least: number): number => Math.max(least, Math.ceil(Math.max(0, ...values) / 2) * 2);
const formatHourTick = (hours: number): string => `${hours} h`;
const formatPercent = (percent: number): string => `${percent}%`;

const toHourPoint = (label: string, seconds: number) => ({ label, value: seconds / HOUR, display: formatStudyTime(seconds) });

export const ActivityCharts = ({ days, weeks }: Pick<ProgressHistory, "days" | "weeks">) => {
  const daily = days.map(({ date, seconds }) => toHourPoint(formatShortDay(date), seconds));
  const weekly = weeks.map(({ startDate, seconds }) => toHourPoint(formatShortDay(startDate), seconds));
  return (
    <>
      <TrendChart title="Daily study hours" description="The last 30 days" kind="area" valueHeading="Studied" points={daily} max={evenScale(daily.map(({ value }) => value), 2)} formatTick={formatHourTick} />
      <TrendChart
        title="Weekly study activity"
        description="The last 12 weeks, from Monday"
        kind="bars"
        color="var(--chart-alt)"
        labelHeading="Week of"
        valueHeading="Studied"
        points={weekly}
        max={evenScale(weekly.map(({ value }) => value), 2)}
        formatTick={formatHourTick}
      />
      <TrendChart
        title="Tasks finished each day"
        description="The last 30 days"
        kind="bars"
        valueHeading="Tasks"
        points={days.map(({ date, tasksDone }) => ({ label: formatShortDay(date), value: tasksDone, display: String(tasksDone) }))}
        max={evenScale(days.map((day) => day.tasksDone), 4)}
        formatTick={String}
      />
      <TrendChart
        title="Task completion"
        description="Share of your roadmap's tasks done"
        kind="area"
        color="var(--chart-alt)"
        valueHeading="Completed"
        points={days.map(({ date, completion }) => ({ label: formatShortDay(date), value: completion, display: completion === null ? "Not recorded" : formatPercent(completion) }))}
        max={100}
        formatTick={formatPercent}
      />
    </>
  );
};

type Scored = AssessmentSummary & { averageScore: number; submittedAt: string };
const isScored = (assessment: AssessmentSummary): assessment is Scored => assessment.averageScore !== null && assessment.submittedAt !== null;

/** Average scores, oldest first. Each assessment can cover other skills, and the description says so. */
export const AssessmentChart = ({ assessments }: { assessments: AssessmentSummary[] }) => {
  const scored = assessments.filter(isScored).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  return (
    <TrendChart
      title="Assessment performance"
      description="Average score of each assessment. They may cover different skills."
      kind="area"
      labelHeading="Assessment"
      valueHeading="Average"
      points={scored.map(({ averageScore, submittedAt }, index) => ({ label: `${index + 1}. ${formatDate(submittedAt)}`, value: averageScore, display: `${averageScore} out of 100` }))}
      max={100}
      formatTick={String}
    />
  );
};
