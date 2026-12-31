import type { LevelBasis, SelfRating, SkillCategory, SkillFocus, SkillPriority } from "@careerpilot/shared-types";

/** Only used for planning when a skill has no assessment, and always labelled as an estimate. */
const ESTIMATED_LEVELS: Record<SelfRating, number> = { NOVICE: 10, BASIC: 25, WORKING: 45, ADVANCED: 60, EXPERT: 70 };

const FOCUS_MULTIPLIERS: Record<SkillFocus, number> = { MORE: 1.75, NORMAL: 1, LESS: 0.5, SKIP: 0 };

export type RequiredSkill = {
  skillId: string;
  slug: string;
  name: string;
  category: SkillCategory;
  requiredLevel: number;
  importance: number;
  assessedLevel: number | null;
  selfRating: SelfRating | null;
};

export type WeighedSkill = Omit<SkillPriority, "plannedMinutes"> & {
  /** Importance times gap, adjusted by the user's focus. Zero means no study time. */
  weight: number;
};

const findLevel = ({ assessedLevel, selfRating }: RequiredSkill): { level: number; levelBasis: LevelBasis } => {
  if (assessedLevel !== null) return { level: assessedLevel, levelBasis: "MEASURED" };
  if (selfRating !== null) return { level: ESTIMATED_LEVELS[selfRating], levelBasis: "ESTIMATED" };
  return { level: 0, levelBasis: "UNKNOWN" };
};

/** Study time follows actual gaps, never equal shares. Heaviest first. */
export const weighSkills = (skills: RequiredSkill[], focusBySkillId: Map<string, SkillFocus>): WeighedSkill[] =>
  skills
    .map((skill) => {
      const { level, levelBasis } = findLevel(skill);
      const gap = Math.max(0, skill.requiredLevel - level);
      const focus = focusBySkillId.get(skill.skillId) ?? "NORMAL";
      const { skillId, slug, name, category, requiredLevel, importance } = skill;
      const weight = importance * gap * FOCUS_MULTIPLIERS[focus];
      return { skillId, slug, name, category, level, levelBasis, requiredLevel, importance, gap, focus, weight };
    })
    .sort((a, b) => b.weight - a.weight);
