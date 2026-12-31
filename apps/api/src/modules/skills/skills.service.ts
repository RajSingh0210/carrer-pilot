import type { MySkillsResponse, Skill, TargetRole } from "@careerpilot/shared-types";
import type { UpdateMySkillsInput } from "@careerpilot/validation";
import type { Prisma, Skill as SkillRow } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { isAssessable } from "../assessment/question-bank";
import { calculateGap } from "./skill-gap";

export const toSkill = ({ id, slug, name, category }: SkillRow): Skill => ({
  id,
  slug,
  name,
  category,
  isAssessable: isAssessable(slug),
});

export const listSkills = async (): Promise<Skill[]> =>
  (await prisma.skill.findMany({ orderBy: { position: "asc" } })).map(toSkill);

export const listTargetRoles = (): Promise<TargetRole[]> =>
  prisma.targetRole.findMany({ orderBy: { position: "asc" }, select: { id: true, slug: true, title: true } });

/** Every skill that the user has rated or been assessed in, or that their target role needs. */
export const getMySkills = async (userId: string): Promise<MySkillsResponse> => {
  const [skills, profile] = await Promise.all([
    prisma.skill.findMany({ orderBy: { position: "asc" }, include: { userSkills: { where: { userId } } } }),
    prisma.careerProfile.findUnique({ where: { userId }, include: { targetRole: { include: { skills: true } } } }),
  ]);
  const requirements = new Map(profile?.targetRole?.skills.map((entry) => [entry.skillId, entry]));

  return {
    otherSkills: profile?.otherSkills ?? [],
    skills: skills
      .filter((skill) => skill.userSkills.length > 0 || requirements.has(skill.id))
      .map((skill) => {
        const mine = skill.userSkills[0];
        const requirement = requirements.get(skill.id);
        const assessedLevel = mine?.assessedLevel ?? null;
        const requiredLevel = requirement?.requiredLevel ?? null;
        return {
          ...toSkill(skill),
          selfRating: mine?.selfRating ?? null,
          assessedLevel,
          confidence: mine?.confidence ?? null,
          lastAssessedAt: mine?.lastAssessedAt?.toISOString() ?? null,
          requiredLevel,
          importance: requirement?.importance ?? null,
          gap: calculateGap(assessedLevel, requiredLevel),
        };
      }),
  };
};

export const assertSkillsExist = async (skillIds: string[]): Promise<void> => {
  const found = await prisma.skill.count({ where: { id: { in: skillIds } } });
  if (found !== skillIds.length) {
    throw new AppError(400, "VALIDATION_ERROR", "One of those skills is no longer available. Reload and try again.");
  }
};

export const saveSelfRatings = async (
  tx: Prisma.TransactionClient,
  userId: string,
  skills: UpdateMySkillsInput["skills"],
): Promise<void> => {
  for (const { skillId, selfRating } of skills) {
    await tx.userSkill.upsert({
      where: { userId_skillId: { userId, skillId } },
      create: { userId, skillId, selfRating },
      update: { selfRating },
    });
  }
};

/** Replaces all self-ratings. Assessed levels are evidence, so removing a rating keeps them. */
export const updateMySkills = async (userId: string, { skills, otherSkills }: UpdateMySkillsInput): Promise<void> => {
  const skillIds = skills.map((skill) => skill.skillId);
  await assertSkillsExist(skillIds);
  const removed = { userId, skillId: { notIn: skillIds } };

  await prisma.$transaction(async (tx) => {
    await tx.careerProfile.upsert({ where: { userId }, create: { userId, otherSkills }, update: { otherSkills } });
    await tx.userSkill.deleteMany({ where: { ...removed, assessedLevel: null } });
    await tx.userSkill.updateMany({ where: removed, data: { selfRating: null } });
    await saveSelfRatings(tx, userId, skills);
  });
};
