import { SKILL_CATALOGUE } from "../skills/catalogue";

const MAX_EVIDENCE_LENGTH = 200;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Letters, digits, + and # may not touch the term, so "Java" never matches "JavaScript". */
const termPattern = (term: string, flags: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}+#])${escapeRegExp(term)}(?![\\p{L}\\p{N}+#])`, `u${flags}`);

const MATCHERS = SKILL_CATALOGUE.map(({ slug, aliases, exactAliases = [] }) => ({
  slug,
  patterns: [...aliases.map((term) => termPattern(term, "i")), ...exactAliases.map((term) => termPattern(term, ""))],
}));

/** Finds catalogue skills by name. It reads words, not meaning, so the user still reviews the result. */
export const matchSkillKeywords = (resumeText: string): { slug: string; evidence: string }[] => {
  const lines = resumeText.split("\n").map((line) => line.trim());
  return MATCHERS.flatMap(({ slug, patterns }) => {
    const line = lines.find((candidate) => patterns.some((pattern) => pattern.test(candidate)));
    return line ? [{ slug, evidence: line.slice(0, MAX_EVIDENCE_LENGTH) }] : [];
  });
};
