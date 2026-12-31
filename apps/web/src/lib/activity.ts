import type { AssessmentSummary, Checkin, DailyTask, PracticeQuizSummary } from "@careerpilot/shared-types";

export type Activity = {
  id: string;
  kind: "TASK" | "ASSESSMENT" | "PRACTICE" | "CHECKIN";
  /** Where the user is, as YYYY-MM-DD. */
  date: string;
  title: string;
  detail: string;
  href: string;
};

type Sources = { tasks: DailyTask[]; assessments: AssessmentSummary[]; quizzes: PracticeQuizSummary[]; checkins: Checkin[]; timeZone: string };

/** What the user did last, newest first. */
export const listActivity = ({ tasks, assessments, quizzes, checkins, timeZone }: Sources): Activity[] => {
  // Swedish dates are written as YYYY-MM-DD.
  const dayOf = (iso: string): string => new Date(iso).toLocaleDateString("sv-SE", { timeZone });
  const scoreText = (score: number | null): string => (score === null ? "Not scored" : `${score} out of 100`);
  return [
    ...tasks.flatMap(({ id, title, status, completedOn }): Activity[] =>
      status === "DONE" && completedOn ? [{ id, kind: "TASK", date: completedOn, title, detail: "Task completed", href: "/tasks?view=finished" }] : [],
    ),
    ...assessments.flatMap(({ id, submittedAt, averageScore, skillNames }): Activity[] =>
      submittedAt
        ? [{ id, kind: "ASSESSMENT", date: dayOf(submittedAt), title: `Assessed ${skillNames.join(", ")}`, detail: `Average ${scoreText(averageScore).toLowerCase()}`, href: `/assessment/${id}` }]
        : [],
    ),
    ...quizzes.flatMap(({ id, submittedAt, skill, score }): Activity[] =>
      submittedAt ? [{ id, kind: "PRACTICE", date: dayOf(submittedAt), title: `Practised ${skill.name}`, detail: scoreText(score), href: `/practice/${id}` }] : [],
    ),
    ...checkins.map(({ date }): Activity => ({ id: `checkin-${date}`, kind: "CHECKIN", date, title: "Checked in", detail: "Daily check-in", href: "/analytics" })),
  ].sort((a, b) => b.date.localeCompare(a.date));
};
