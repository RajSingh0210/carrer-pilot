import type { TaskKind, TaskStatus } from "@careerpilot/shared-types";
import { SKILL_CATALOGUE } from "../skills/catalogue";

type TaskText = { title: string; objective: string; instructions: string; completionCriteria: string };

const NAMES = new Map(SKILL_CATALOGUE.map(({ slug, name }) => [slug, name]));

export const skillNameOf = (slug: string): string => NAMES.get(slug) ?? slug;

const joinNames = (slugs: string[]): string =>
  new Intl.ListFormat("en", { type: "conjunction" }).format(slugs.map(skillNameOf));

const DRAFT_TITLES: Record<Exclude<TaskKind, "REVISION" | "CHECKPOINT">, (topics: string) => string> = {
  LEARN: (topics) => `Learn ${topics}`,
  PRACTICE: (topics) => `Practise ${topics}`,
  PROJECT: () => "Build a project",
  INTERVIEW: () => "Practise interview questions",
};

/** These tasks work the same way every time, so the AI is not asked to write them. */
export const isFixedTask = (kind: TaskKind): kind is "REVISION" | "CHECKPOINT" => kind === "REVISION" || kind === "CHECKPOINT";

/** Whether the AI may write this task. Finished work is never rewritten. */
export const isWritable = ({ kind, status }: { kind: TaskKind; status: TaskStatus }): boolean =>
  !isFixedTask(kind) && status !== "DONE";

/** Text for a new task: final for fixed tasks, a plain title until the AI has written the others. */
export const initialTaskText = (kind: TaskKind, slugs: string[]): TaskText => {
  const [first = "", ...others] = slugs;
  const topics = slugs.length > 0 ? joinNames(slugs) : "your strongest skills";
  if (kind === "REVISION") {
    return {
      title: others.length === 0 ? `Revise ${skillNameOf(first)}` : `Revise ${slugs.length} skills`,
      objective: `Recall what you studied in ${topics} without looking it up.`,
      instructions:
        "Close your notes and write down the main ideas from memory. Compare them with your notes and mark what you missed. Then redo the exercise you found hardest.",
      completionCriteria: "You can explain each marked point aloud in your own words.",
    };
  }
  if (kind === "CHECKPOINT") {
    return {
      title: "Weekly checkpoint",
      objective: `Find out how well you know ${topics}.`,
      instructions:
        "Take a short skill assessment in this week's skills. Read the explanation for every answer you got wrong, and note one thing to revise for each.",
      completionCriteria: "You have a new result, and a written list of what to revise.",
    };
  }
  return { title: DRAFT_TITLES[kind](topics).slice(0, 160), objective: "", instructions: "", completionCriteria: "" };
};
