/**
 * Points still needed to reach the target level. Null means unknown: either the role does not
 * need the skill, or it has not been assessed. A self-rating never fills in for a result.
 */
export const calculateGap = (assessedLevel: number | null, requiredLevel: number | null): number | null =>
  assessedLevel === null || requiredLevel === null ? null : Math.max(0, requiredLevel - assessedLevel);
