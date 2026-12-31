import { ROLE_CATALOGUE, SKILL_CATALOGUE } from "../modules/skills/catalogue";
import { prisma } from "../lib/prisma";

/** Safe to run repeatedly. Updates catalogue rows by slug and never touches user data. */
export const seedReferenceData = () =>
  prisma.$transaction(
    async (tx) => {
      const skillIds = new Map<string, string>();
      for (const [position, { slug, name, category }] of SKILL_CATALOGUE.entries()) {
        const skill = await tx.skill.upsert({
          where: { slug },
          create: { slug, name, category, position },
          update: { name, category, position },
        });
        skillIds.set(slug, skill.id);
      }

      for (const [position, { slug, title, skills }] of ROLE_CATALOGUE.entries()) {
        const role = await tx.targetRole.upsert({
          where: { slug },
          create: { slug, title, position },
          update: { title, position },
        });
        const requirements = Object.entries(skills).map(([skillSlug, [requiredLevel, importance]]) => {
          const skillId = skillIds.get(skillSlug);
          if (!skillId) throw new Error(`Role "${slug}" requires unknown skill "${skillSlug}"`);
          return { targetRoleId: role.id, skillId, requiredLevel, importance };
        });
        await tx.roleSkill.deleteMany({ where: { targetRoleId: role.id } });
        await tx.roleSkill.createMany({ data: requirements });
      }
      return { skills: SKILL_CATALOGUE.length, roles: ROLE_CATALOGUE.length };
    },
    { timeout: 30_000 },
  );
