import type { Project, ResumeSuggestions, Skill } from "@careerpilot/shared-types";
import { MAX_PROJECTS, projectSchema, yearsExperienceSchema } from "@careerpilot/validation";
import type { AiResumeAnalysis } from "../../ai/analyse-resume";

const clean = (value: string, max: number): string => value.replaceAll("\0", "").trim().slice(0, max);

const toHalfYears = (years: number | null): number | null => {
  if (years === null) return null;
  const rounded = Math.round(years * 2) / 2;
  return yearsExperienceSchema.safeParse(rounded).success ? rounded : null;
};

const toProject = (project: AiResumeAnalysis["projects"][number]): Project[] => {
  const name = clean(project.name, 120);
  const candidate = {
    name,
    description: clean(project.description, 2000) || name,
    technologies: project.technologies.map((item) => clean(item, 50)).filter(Boolean).slice(0, 30),
    responsibilities: clean(project.responsibilities, 2000),
    url: project.url,
  };
  // A bad link should not cost the user the whole project.
  const withUrl = projectSchema.safeParse(candidate);
  const result = withUrl.success ? withUrl : projectSchema.safeParse({ ...candidate, url: null });
  return result.success ? [result.data] : [];
};

/** Fits model output to the limits of the confirmation form, so what we suggest can always be saved. */
export const buildSuggestions = (analysis: AiResumeAnalysis, catalogue: Skill[]): ResumeSuggestions => {
  const bySlug = new Map(catalogue.map((skill) => [skill.slug, skill]));
  const knownNames = new Set(catalogue.map((skill) => skill.name.toLowerCase()));
  const evidenceBySlug = new Map(analysis.skills.map(({ slug, evidence }) => [slug, clean(evidence, 200)]));
  const otherSkills = analysis.otherSkills.map((name) => clean(name, 50)).filter((name) => name && !knownNames.has(name.toLowerCase()));

  return {
    currentRole: analysis.currentRole ? clean(analysis.currentRole, 100) || null : null,
    yearsExperience: toHalfYears(analysis.yearsExperience),
    skills: [...evidenceBySlug].flatMap(([slug, evidence]) => {
      const skill = bySlug.get(slug);
      return skill ? [{ skillId: skill.id, name: skill.name, evidence }] : [];
    }),
    otherSkills: [...new Map(otherSkills.map((name) => [name.toLowerCase(), name])).values()].slice(0, 50),
    projects: analysis.projects.flatMap(toProject).slice(0, MAX_PROJECTS),
  };
};
