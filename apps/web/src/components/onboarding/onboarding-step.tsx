"use client";

import type { CareerProfile, MySkillsResponse, Resume, Skill, TargetRole } from "@careerpilot/shared-types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ObjectiveForm } from "@/components/profile/objective-form";
import { PersonalForm } from "@/components/profile/personal-form";
import { ProjectsForm } from "@/components/profile/projects-form";
import { ResumePanel } from "@/components/profile/resume-panel";
import { SkillsForm } from "@/components/profile/skills-form";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import type { OnboardingStepId } from "./steps";

type OnboardingStepProps = {
  step: OnboardingStepId;
  profile: CareerProfile;
  mySkills: MySkillsResponse;
  catalogue: Skill[];
  targetRoles: TargetRole[];
  resume: Resume | null;
  isAiConfigured: boolean;
  today: string;
};

export const OnboardingStep = ({ step, profile, mySkills, catalogue, targetRoles, resume, isAiConfigured, today }: OnboardingStepProps) => {
  const router = useRouter();
  const goTo = (next: OnboardingStepId) => () => router.push(`/onboarding?step=${next}`);

  const finish = async () => {
    await apiFetch("/career-profile/complete", { method: "POST" });
    router.push("/assessment");
  };

  switch (step) {
    case "resume":
      return (
        <div className="grid gap-6">
          <ResumePanel initialResume={resume} isAiConfigured={isAiConfigured} onConfirmed={goTo("personal")} />
          <div>
            <Button asChild variant="ghost" className="-ml-4">
              <Link href="/onboarding?step=personal">Next: about you</Link>
            </Button>
          </div>
        </div>
      );
    case "personal":
      return <PersonalForm profile={profile} submitLabel="Save and continue" onSaved={goTo("skills")} />;
    case "skills":
      return <SkillsForm catalogue={catalogue} mySkills={mySkills} submitLabel="Save and continue" onSaved={goTo("projects")} />;
    case "projects":
      return <ProjectsForm projects={profile.projects} submitLabel="Save and continue" onSaved={goTo("objective")} />;
    case "objective":
      return <ObjectiveForm profile={profile} targetRoles={targetRoles} today={today} submitLabel="Save and finish" onSaved={finish} />;
  }
};
