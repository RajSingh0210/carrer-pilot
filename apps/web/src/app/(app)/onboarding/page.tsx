import type {
  AiStatusResponse,
  CareerProfileResponse,
  MySkillsResponse,
  ResumeResponse,
  SkillsResponse,
  TargetRolesResponse,
} from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { OnboardingStep } from "@/components/onboarding/onboarding-step";
import { StepNav } from "@/components/onboarding/step-nav";
import { ONBOARDING_STEPS, parseStep } from "@/components/onboarding/steps";
import { PageHeader } from "@/components/page-header";
import { GlassCard } from "@/components/ui/glass-card";
import { apiGet } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";

export const metadata: Metadata = { title: "Set up your profile" };

const OnboardingPage = async ({ searchParams }: PageProps<"/onboarding">) => {
  const { today } = await requireUser();
  const step = parseStep((await searchParams).step);
  const [{ profile }, mySkills, { skills }, { targetRoles }, { resume }, ai] = await Promise.all([
    apiGet<CareerProfileResponse>("/career-profile"),
    apiGet<MySkillsResponse>("/skills/me"),
    apiGet<SkillsResponse>("/skills"),
    apiGet<TargetRolesResponse>("/target-roles"),
    apiGet<ResumeResponse>("/career-profile/resume"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  const { title, intro } = ONBOARDING_STEPS.find((candidate) => candidate.id === step) ?? ONBOARDING_STEPS[0];

  return (
    <div className="grid gap-8">
      <StepNav current={step} />
      <PageHeader title={title} description={intro} />
      <GlassCard>
        <OnboardingStep
          key={step}
          step={step}
          profile={profile}
          mySkills={mySkills}
          catalogue={skills}
          targetRoles={targetRoles}
          resume={resume}
          isAiConfigured={ai.configured}
          today={today}
        />
      </GlassCard>
    </div>
  );
};

export default OnboardingPage;
