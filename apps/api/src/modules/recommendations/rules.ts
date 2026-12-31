import type { RecommendationKind } from "@careerpilot/shared-types";
import { daysBetween } from "../../lib/dates";
import { allPrerequisites } from "../study-plan/prerequisites";
import { countMissedRevision, findNextSession, findOverdue, planCatchUp, planReinforcement, type Pace, type PlanChange, type PlanTask } from "./plan-changes";

export type SkillEvidence = {
  slug: string;
  name: string;
  isAssessable: boolean;
  assessedLevel: number | null;
  lastAssessedOn: string | null;
  /** Assessment and practice scores, newest first. */
  scores: { id: string; source: "Assessment" | "Practice"; date: string; score: number }[];
  /** Dates of recent check-ins that name this skill as difficult, newest first. */
  struggledOn: string[];
  recentMistakes: string[];
};

export type PlanSignals = Pace & {
  id: string;
  tasks: (PlanTask & { completedOn: string | null; actualSeconds: number })[];
  /** Skill slug to the level the roadmap was calculated from. */
  plannedLevels: Map<string, number>;
};

export type Signals = { today: string; skills: SkillEvidence[]; plan: PlanSignals | null };

export type RuleResult = {
  /** Names the situation. A decision about it stays valid until the evidence changes the key. */
  key: string;
  kind: RecommendationKind;
  title: string;
  reason: string;
  evidence: string[];
  slugs: string[];
  changes: PlanChange[];
};

const POOR_SCORE = 60;
const SCORES_CONSIDERED = 2;
const SIGNALS_NEEDED = 2;
const MAX_REINFORCED = 2;
const MIN_OVERDUE = 2;
const LEVEL_CHANGE = 20;
const MIN_LEVELS_CHANGED = 3;
const PACE_DAYS = 14;
const MIN_TIMED_TASKS = 5;
const SLOW_RATIO = 1.35;
const MIN_TIMED_SECONDS = 60;
const MIN_SESSIONS_TO_MEASURE = 2;
const MAX_EVIDENCE = 5;

const count = (value: number, noun: string): string => `${value} ${noun}${value === 1 ? "" : "s"}`;
const showDate = (date: string): string =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const listNames = (names: string[]): string => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

/** Repeated poor results in one skill, or one poor result and a check-in that says the same. */
const reinforce = ({ today, skills, plan }: Signals): RuleResult[] =>
  skills
    .flatMap((skill): (RuleResult & { score: number })[] => {
      const poor = skill.scores.slice(0, SCORES_CONSIDERED).filter(({ score }) => score < POOR_SCORE);
      const [latest] = poor;
      if (!latest || poor.length + skill.struggledOn.length < SIGNALS_NEEDED) return [];

      const next = plan && findNextSession(plan.tasks, skill.slug, today);
      const changes = plan && !next ? planReinforcement(plan.tasks, plan, today, skill.slug) : [];
      const postponed = changes.some((change) => change.type === "MOVE");
      const plans = next
        ? `Your roadmap returns to it on ${showDate(next.date)}. Practise it until then.`
        : changes.length === 0
          ? "Practise it again before you build on it."
          : `Your roadmap has no more sessions on it, so this adds a short revision and an exercise${postponed ? ", and moves topics that build on it to later in the week" : ""}.`;
      return [
        {
          key: `reinforce:${skill.slug}:${latest.id}:${skill.struggledOn[0] ?? ""}`,
          kind: "REINFORCE",
          title: `Strengthen ${skill.name}`,
          reason: `${skill.name} keeps causing trouble. ${plans}`,
          evidence: [
            ...poor.map(({ source, date, score }) => `${source} on ${showDate(date)}: ${score} out of 100`),
            ...skill.struggledOn.slice(0, 1).map((date) => `Your check-in on ${showDate(date)} says it was difficult`),
            ...(skill.recentMistakes.length > 0 ? [`Recent mistakes: ${skill.recentMistakes.join("; ")}`] : []),
          ],
          slugs: [skill.slug],
          changes,
          score: latest.score,
        },
      ];
    })
    // A shaky foundation comes before what builds on it, then the lowest score.
    .sort((a, b) => {
      const [first = "", second = ""] = [a.slugs[0], b.slugs[0]];
      if (allPrerequisites(second).has(first)) return -1;
      return allPrerequisites(first).has(second) ? 1 : a.score - b.score;
    })
    .slice(0, MAX_REINFORCED)
    .map(({ score: _score, ...result }) => result);

const findChangedLevels = ({ skills, plan }: Signals): string[] =>
  skills.flatMap(({ slug, name, assessedLevel }) => {
    const planned = plan?.plannedLevels.get(slug);
    if (assessedLevel === null || planned === undefined || Math.abs(assessedLevel - planned) < LEVEL_CHANGE) return [];
    return [`${name}: planned for level ${planned}, now measured at ${assessedLevel}`];
  });

/** Small backlogs are fitted into the coming days. A rebuild is suggested only when that fails, or the levels it was based on are wrong. */
const adjustSchedule = (signals: Signals): RuleResult[] => {
  const { today, plan } = signals;
  if (!plan) return [];
  const overdue = findOverdue(plan.tasks, today);
  const [oldest] = overdue;
  const missedRevision = countMissedRevision(plan.tasks, today);
  const isBehind = oldest !== undefined && overdue.length >= MIN_OVERDUE;
  const { changes, unplaced } = isBehind ? planCatchUp(plan.tasks, plan, today) : { changes: [], unplaced: [] };
  // One leftover day of work is no reason to plan everything again.
  const isTooMuch = unplaced.length > 0 && (changes.length === 0 || unplaced.reduce((sum, task) => sum + task.minutes, 0) > plan.dailyMinutesMax);
  const levels = findChangedLevels(signals);
  const levelsChanged = levels.length >= MIN_LEVELS_CHANGED;
  const daysLeft = Math.max(0, daysBetween(today, plan.endDate) + 1);
  const backlog = `${count(overdue.length, "unfinished task")} from earlier days, the oldest from ${showDate(oldest?.date ?? today)}`;

  if (isTooMuch || levelsChanged) {
    return [
      {
        key: `rebuild:${plan.id}:${isTooMuch ? "late" : ""}:${levelsChanged ? "levels" : ""}`,
        kind: "REBUILD",
        title: "Rebuild your roadmap",
        reason:
          isTooMuch
            ? `You have more unfinished work than the next two weeks have room for. A rebuild spreads what matters most over the ${count(daysLeft, "day")} you have left.`
            : "Your measured levels differ a lot from the ones this roadmap was planned for. A rebuild moves time to your real gaps.",
        evidence: [...(isTooMuch ? [backlog] : []), ...(levelsChanged ? levels.slice(0, MAX_EVIDENCE) : [])],
        slugs: [],
        changes: [],
      },
    ];
  }
  if (!isBehind) return [];
  const skipped = changes.filter((change) => change.type === "SKIP").length;
  return [
    {
      key: `catch-up:${oldest.trackingId}:${oldest.date}`,
      kind: "CATCH_UP",
      title: "Catch up on unfinished tasks",
      reason: `This finds room for ${unplaced.length > 0 ? "most of them" : "them"} in the next two weeks${skipped > 0 ? " by skipping less important work" : " without skipping anything"}, so your end date stays the same.`,
      evidence: [
        backlog,
        ...(missedRevision > 0 ? [`${count(missedRevision, "missed revision session")} left out, because later sessions repeat them`] : []),
        ...(unplaced.length > 0 ? [`${count(unplaced.length, "task")} found no room and will stay on your overdue list`] : []),
        `${count(daysLeft, "day")} left in your roadmap`,
      ],
      slugs: [],
      changes,
    },
  ];
};

const checkPace = ({ today, plan }: Signals): RuleResult[] => {
  const timed = (plan?.tasks ?? []).filter(
    ({ completedOn, actualSeconds }) => completedOn !== null && daysBetween(completedOn, today) < PACE_DAYS && actualSeconds >= MIN_TIMED_SECONDS,
  );
  const planned = timed.reduce((sum, task) => sum + task.minutes, 0);
  const ratio = timed.reduce((sum, task) => sum + task.actualSeconds / 60, 0) / planned;
  if (!plan || timed.length < MIN_TIMED_TASKS || ratio < SLOW_RATIO) return [];
  return [
    {
      key: `pace:${plan.id}`,
      kind: "PACE",
      title: "Your tasks need more time than planned",
      reason: "At this pace you will run out of time before the end. Give fewer skills more time: rebuild the roadmap and leave out what matters least to you.",
      evidence: [`${count(timed.length, "timed task")} in the last two weeks took ${Math.round(ratio * 100)}% of the planned time`],
      slugs: [],
      changes: [],
    },
  ];
};

/** Finished sessions are not proof of a level, so the last one is followed by a test. */
const measure = ({ today, skills, plan }: Signals): RuleResult[] => {
  const ready = skills.flatMap((skill) => {
    const sessions = (plan?.tasks ?? []).filter(({ kind, skillSlugs }) => (kind === "LEARN" || kind === "PRACTICE") && skillSlugs.includes(skill.slug));
    const doneDates = sessions.flatMap((task) => task.completedOn ?? []).sort();
    const lastDone = doneDates.at(-1);
    const isFinished = !sessions.some((task) => task.status === "TODO" && task.date >= today);
    const isNew = lastDone !== undefined && (skill.lastAssessedOn === null || lastDone > skill.lastAssessedOn);
    return skill.isAssessable && isFinished && isNew && doneDates.length >= MIN_SESSIONS_TO_MEASURE ? [{ ...skill, lastDone, sessions: doneDates.length }] : [];
  });
  if (ready.length === 0) return [];
  return [
    {
      key: `measure:${ready.map(({ slug, lastDone }) => `${slug}@${lastDone}`).join()}`.slice(0, 300),
      kind: "MEASURE",
      title: `Measure your progress in ${listNames(ready.slice(0, 3).map(({ name }) => name))}`,
      reason: "You finished the planned sessions, but only an assessment shows whether your level changed. The result also updates your priorities.",
      evidence: ready
        .slice(0, MAX_EVIDENCE)
        .map(({ name, sessions, lastAssessedOn }) => `${name}: ${count(sessions, "session")} finished, ${lastAssessedOn ? `last assessed on ${showDate(lastAssessedOn)}` : "never assessed"}`),
      slugs: ready.map(({ slug }) => slug),
      changes: [],
    },
  ];
};

/** Most urgent first. The same signals always give the same advice. */
export const findRecommendations = (signals: Signals): RuleResult[] => [
  ...reinforce(signals),
  ...adjustSchedule(signals),
  ...checkPace(signals),
  ...measure(signals),
];
