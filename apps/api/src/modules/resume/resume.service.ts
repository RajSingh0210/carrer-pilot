import type { Resume, ResumeAnalysisMethod, ResumeSuggestions } from "@careerpilot/shared-types";
import { MAX_PROJECTS, type ConfirmResumeInput } from "@careerpilot/validation";
import { analyseResume, type AiResumeAnalysis } from "../../ai/analyse-resume";
import type { Resume as ResumeRow } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { assertSkillsExist, listSkills, saveSelfRatings } from "../skills/skills.service";
import { buildSuggestions } from "./build-suggestions";
import { extractPdfText } from "./extract-pdf-text";
import { matchSkillKeywords } from "./match-keywords";

const toResume = (row: ResumeRow): Resume => ({
  fileName: row.fileName,
  pageCount: row.pageCount,
  text: row.text,
  analysisMethod: row.analysisMethod,
  // Written only by requestSuggestions below, which builds it from validated parts.
  suggestions: row.suggestions as ResumeSuggestions | null,
  uploadedAt: row.uploadedAt.toISOString(),
  confirmedAt: row.confirmedAt?.toISOString() ?? null,
});

export const getResume = async (userId: string): Promise<Resume | null> => {
  const row = await prisma.resume.findUnique({ where: { userId } });
  return row && toResume(row);
};

const requireResume = async (userId: string): Promise<ResumeRow> => {
  const row = await prisma.resume.findUnique({ where: { userId } });
  if (!row) throw new AppError(404, "NOT_FOUND", "Upload a resume first.");
  return row;
};

export const uploadResume = async (userId: string, file: { name: string; content: Buffer }): Promise<Resume> => {
  const { text, pageCount } = await extractPdfText(file.content);
  const fileName = file.name.replaceAll("\0", "").slice(0, 200) || "resume.pdf";
  const id = crypto.randomUUID();
  const [, row] = await prisma.$transaction([
    prisma.resume.deleteMany({ where: { userId } }),
    prisma.resume.create({ data: { id, userId, fileName, pageCount, text } }),
  ]);
  return toResume(row);
};

const keywordAnalysis = (text: string): AiResumeAnalysis => ({
  currentRole: null,
  yearsExperience: null,
  skills: matchSkillKeywords(text),
  otherSkills: [],
  projects: [],
});

export const requestSuggestions = async (userId: string, method: ResumeAnalysisMethod): Promise<Resume> => {
  const [resume, catalogue] = await Promise.all([requireResume(userId), listSkills()]);
  const [firstSlug, ...otherSlugs] = catalogue.map((skill) => skill.slug);
  if (!firstSlug) throw new Error("The skill catalogue is empty. Run `npm run db:seed`.");

  const analysis =
    method === "AI" ? await analyseResume(resume.text, [firstSlug, ...otherSlugs]) : keywordAnalysis(resume.text);
  const suggestions = buildSuggestions(analysis, catalogue);

  // Matching on id drops the result if the user uploaded a different resume in the meantime.
  const updated = await prisma.resume.updateManyAndReturn({
    where: { id: resume.id, userId },
    data: { analysisMethod: method, suggestions, analysedAt: new Date(), confirmedAt: null },
  });
  if (!updated[0]) throw new AppError(404, "NOT_FOUND", "This resume was replaced while it was being analysed. Analyse the new one.");
  return toResume(updated[0]);
};

/** Adds the reviewed suggestions to the profile. Nothing already there is removed. */
export const confirmResume = async (userId: string, input: ConfirmResumeInput): Promise<Resume> => {
  const resume = await requireResume(userId);
  if (!resume.suggestions) throw new AppError(409, "RESUME_NOT_ANALYSED", "Analyse the resume before confirming it.");
  await assertSkillsExist(input.skills.map((skill) => skill.skillId));

  return prisma.$transaction(async (tx) => {
    const [profile, existingProjects] = await Promise.all([
      tx.careerProfile.findUnique({ where: { userId } }),
      tx.project.findMany({ where: { userId } }),
    ]);

    const knownSkills = new Set(profile?.otherSkills.map((skill) => skill.toLowerCase()));
    const newSkills = input.otherSkills.filter((skill) => !knownSkills.has(skill.toLowerCase()));
    const data = {
      ...(input.currentRole !== null && { currentRole: input.currentRole }),
      ...(input.yearsExperience !== null && { yearsExperience: input.yearsExperience }),
      otherSkills: [...(profile?.otherSkills ?? []), ...newSkills].slice(0, 50),
    };
    await tx.careerProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    await saveSelfRatings(tx, userId, input.skills);

    const knownProjects = new Set(existingProjects.map((project) => project.name.toLowerCase()));
    const newProjects = input.projects.filter((project) => !knownProjects.has(project.name.toLowerCase()));
    if (existingProjects.length + newProjects.length > MAX_PROJECTS) {
      throw new AppError(400, "VALIDATION_ERROR", `A profile can hold ${MAX_PROJECTS} projects. Untick some and try again.`);
    }
    const nextPosition = Math.max(-1, ...existingProjects.map((project) => project.position)) + 1;
    await tx.project.createMany({
      data: newProjects.map((project, index) => ({ ...project, userId, position: nextPosition + index })),
    });

    return toResume(await tx.resume.update({ where: { userId }, data: { confirmedAt: new Date() } }));
  });
};

export const deleteResume = async (userId: string): Promise<void> => {
  await prisma.resume.deleteMany({ where: { userId } });
};
