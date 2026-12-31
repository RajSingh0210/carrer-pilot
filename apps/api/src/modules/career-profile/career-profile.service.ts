import type { CareerProfile, ProfileSection } from "@careerpilot/shared-types";
import type { ProjectInput, UpdateCareerProfileInput } from "@careerpilot/validation";
import type { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { fromIsoDate, toIsoDate } from "../../lib/dates";
import { prisma } from "../../lib/prisma";

const loadUser = (userId: string) =>
  prisma.user.findUniqueOrThrow({
    where: { id: userId },
    omit: { passwordHash: true },
    include: {
      profile: { include: { targetRole: { select: { id: true, slug: true, title: true } } } },
      projects: { orderBy: { position: "asc" } },
      _count: { select: { skills: { where: { selfRating: { not: null } } } } },
    },
  });

const findMissingSections = ({ profile, _count }: Awaited<ReturnType<typeof loadUser>>): ProfileSection[] => {
  const isPresent: Record<ProfileSection, boolean> = {
    personal: Boolean(profile?.currentRole),
    skills: _count.skills > 0 || (profile?.otherSkills.length ?? 0) > 0,
    objective: Boolean(profile?.targetRoleId),
  };
  return (["personal", "skills", "objective"] as const).filter((section) => !isPresent[section]);
};

export const getCareerProfile = async (userId: string): Promise<CareerProfile> => {
  const user = await loadUser(userId);
  const { profile } = user;
  return {
    fullName: user.fullName,
    email: user.email,
    currentRole: profile?.currentRole ?? null,
    yearsExperience: profile?.yearsExperience?.toNumber() ?? null,
    currentSalary: profile?.currentSalary ?? null,
    targetRole: profile?.targetRole ?? null,
    targetTitle: profile?.targetTitle ?? null,
    targetSalary: profile?.targetSalary ?? null,
    startDate: profile?.startDate ? toIsoDate(profile.startDate) : null,
    durationDays: profile?.durationDays ?? null,
    dailyMinutesMin: profile?.dailyMinutesMin ?? null,
    dailyMinutesMax: profile?.dailyMinutesMax ?? null,
    preferences: {
      studyStyle: profile?.studyStyle ?? "BALANCED",
      lightWeekday: profile?.lightWeekday ?? 0,
      lightDayMode: profile?.lightDayMode ?? "LIGHT",
      studyNotes: profile?.studyNotes ?? "",
    },
    projects: user.projects.map(({ name, description, technologies, responsibilities, url }) => ({
      name,
      description,
      technologies,
      responsibilities,
      url,
    })),
    missingSections: findMissingSections(user),
    completedAt: profile?.completedAt?.toISOString() ?? null,
  };
};

export const replaceProjects = async (
  tx: Prisma.TransactionClient,
  userId: string,
  projects: ProjectInput[],
): Promise<void> => {
  await tx.project.deleteMany({ where: { userId } });
  await tx.project.createMany({ data: projects.map((project, position) => ({ ...project, userId, position })) });
};

export const updateCareerProfile = async (
  userId: string,
  { personal, objective, preferences, projects }: UpdateCareerProfileInput,
): Promise<void> => {
  if (objective && !(await prisma.targetRole.findUnique({ where: { id: objective.targetRoleId } }))) {
    const message = "That role is no longer available. Choose another.";
    throw new AppError(400, "VALIDATION_ERROR", message, { "objective.targetRoleId": [message] });
  }

  const data = {
    ...(personal && {
      currentRole: personal.currentRole,
      yearsExperience: personal.yearsExperience,
      currentSalary: personal.currentSalary,
    }),
    ...(objective && { ...objective, startDate: fromIsoDate(objective.startDate) }),
    ...preferences,
  };

  await prisma.$transaction(async (tx) => {
    if (personal) await tx.user.update({ where: { id: userId }, data: { fullName: personal.fullName } });
    await tx.careerProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    if (projects) await replaceProjects(tx, userId, projects);
  });
};

export const completeOnboarding = async (userId: string): Promise<void> => {
  const { missingSections, completedAt } = await getCareerProfile(userId);
  if (missingSections.length > 0) {
    throw new AppError(409, "PROFILE_INCOMPLETE", `Finish these sections first: ${missingSections.join(", ")}.`);
  }
  if (!completedAt) await prisma.careerProfile.update({ where: { userId }, data: { completedAt: new Date() } });
};
