/** Skill slug to the skills that should come before it. Editorial reference data, like the catalogue. */
export const PREREQUISITES: Record<string, string[]> = {
  typescript: ["javascript"],
  react: ["javascript", "html-css"],
  nextjs: ["react", "typescript"],
  nodejs: ["javascript"],
  express: ["nodejs"],
  "rest-apis": ["nodejs"],
  "database-design": ["postgresql"],
  redis: ["nodejs"],
  aws: ["docker"],
  "ci-cd": ["docker", "git"],
  "llm-apis": ["typescript"],
  "prompt-engineering": ["llm-apis"],
  "structured-outputs": ["prompt-engineering"],
  "tool-calling": ["structured-outputs"],
  embeddings: ["llm-apis"],
  "vector-databases": ["embeddings", "postgresql"],
  rag: ["vector-databases", "prompt-engineering"],
  "ai-agents": ["tool-calling"],
  "ai-evaluation": ["prompt-engineering"],
  "system-design": ["database-design", "rest-apis"],
};

/** Everything a skill builds on, directly or not. */
export const allPrerequisites = (slug: string): Set<string> => {
  const found = new Set<string>();
  const visit = (current: string): void => {
    for (const prerequisite of PREREQUISITES[current] ?? []) {
      if (found.has(prerequisite)) continue;
      found.add(prerequisite);
      visit(prerequisite);
    }
  };
  visit(slug);
  return found;
};

/**
 * Orders skills so that prerequisites come first. Among skills that are ready, the one that is
 * most important, or that unlocks the most important one, comes first.
 */
export const orderByPrerequisites = <T extends { slug: string; weight: number }>(skills: T[]): T[] => {
  const prerequisites = new Map(skills.map(({ slug }) => [slug, allPrerequisites(slug)]));
  const urgency = new Map(
    skills.map(({ slug, weight }) => {
      const unlocked = skills.filter((other) => prerequisites.get(other.slug)?.has(slug));
      return [slug, Math.max(weight, ...unlocked.map((other) => other.weight))];
    }),
  );
  const remaining = [...skills].sort(
    (a, b) => (urgency.get(b.slug) ?? 0) - (urgency.get(a.slug) ?? 0) || b.weight - a.weight,
  );
  const ordered: T[] = [];
  while (remaining.length > 0) {
    const ready = remaining.findIndex(({ slug }) => !remaining.some((other) => prerequisites.get(slug)?.has(other.slug)));
    if (ready === -1) throw new Error("Skill prerequisites contain a cycle");
    ordered.push(...remaining.splice(ready, 1));
  }
  return ordered;
};
