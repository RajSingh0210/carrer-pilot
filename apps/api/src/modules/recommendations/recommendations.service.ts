import { createHash } from "node:crypto";
import type { Recommendation, TaskChange } from "@careerpilot/shared-types";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { recordSnapshot } from "../progress/snapshot";
import { copyPlanWithChanges, extraTaskText } from "../study-plan/adjust-plan";
import { skillNameOf } from "../study-plan/task-text";
import { loadSignals } from "./load-signals";
import type { PlanTask } from "./plan-changes";
import { findRecommendations, type RuleResult } from "./rules";

export type Learner = { id: string; timeZone: string };
type OpenRecommendation = RuleResult & { view: Recommendation };

const changed = () => new AppError(409, "RECOMMENDATION_CHANGED", "Your progress has changed since this was suggested. Reload the page.");

const describeChanges = ({ changes, evidence: _evidence }: RuleResult, tasks: Map<string, PlanTask>): TaskChange[] =>
  changes.map((change) => {
    if (change.type === "ADD") {
      const { title } = extraTaskText(change.kind, change.slug, []);
      return { type: change.type, title, date: change.date, minutes: change.minutes, fromDate: null };
    }
    const task = tasks.get(change.trackingId);
    if (!task) throw new Error("A recommendation refers to an unknown task");
    return {
      type: change.type,
      title: task.title,
      date: change.date,
      minutes: "minutes" in change ? change.minutes : task.minutes,
      fromDate: change.type === "MOVE" ? change.fromDate : null,
    };
  });

/** Calculated from current data each time. The id covers the evidence and the changes, so the user applies exactly what they saw. */
const loadOpen = async ({ id: userId, timeZone }: Learner, today: string) => {
  const [signals, decisions] = await Promise.all([
    loadSignals(userId, timeZone, today),
    prisma.recommendationDecision.findMany({ where: { userId }, select: { key: true } }),
  ]);
  const decided = new Set(decisions.map(({ key }) => key));
  const tasks = new Map(signals.plan?.tasks.map((task) => [task.trackingId, task]));
  const open = findRecommendations(signals)
    .filter(({ key }) => !decided.has(key))
    .map((result): OpenRecommendation => {
      const { key, kind, title, reason, evidence, slugs, changes } = result;
      const view = {
        id: createHash("sha256").update(JSON.stringify([key, evidence, changes])).digest("hex"),
        kind,
        title,
        reason,
        evidence,
        skills: slugs.map((slug) => ({ slug, name: skillNameOf(slug) })),
        changes: describeChanges(result, tasks),
      };
      return { ...result, view };
    });
  return { signals, open };
};

export const listRecommendations = async (learner: Learner, today: string): Promise<Recommendation[]> =>
  (await loadOpen(learner, today)).open.map(({ view }) => view);

const toDecision = (userId: string, outcome: "APPLIED" | "DISMISSED", { key, kind, view }: OpenRecommendation) => ({
  userId,
  key,
  kind,
  outcome,
  title: view.title,
  reason: view.reason,
  evidence: view.evidence,
  changes: view.changes,
});

/** The unique key makes a second decision about the same situation fail. */
const refuseSecondDecision = (error: unknown): never => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw changed();
  throw error;
};

export const dismissRecommendation = async (learner: Learner, today: string, id: string): Promise<void> => {
  const recommendation = (await loadOpen(learner, today)).open.find(({ view }) => view.id === id);
  if (!recommendation) throw changed();
  await prisma.recommendationDecision.create({ data: toDecision(learner.id, "DISMISSED", recommendation) }).catch(refuseSecondDecision);
};

/** Creates a new roadmap version with only the listed changes. The old version stays as history. */
export const applyRecommendation = async (learner: Learner, today: string, id: string): Promise<void> => {
  const { signals, open } = await loadOpen(learner, today);
  const recommendation = open.find(({ view }) => view.id === id);
  if (!recommendation || !signals.plan || recommendation.changes.length === 0) throw changed();
  const { plan, skills } = signals;
  const mistakes = new Map(skills.map(({ slug, recentMistakes }) => [slug, recentMistakes]));

  await prisma
    .$transaction(async (tx) => {
      await tx.recommendationDecision.create({ data: toDecision(learner.id, "APPLIED", recommendation) });
      const isCopied = await copyPlanWithChanges(tx, learner.id, plan.id, { reason: recommendation.title, changes: recommendation.changes, mistakes });
      if (!isCopied) throw changed();
      await recordSnapshot(tx, learner.id, today);
    })
    .catch(refuseSecondDecision);
};
