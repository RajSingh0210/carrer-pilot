"use client";

import type { CareerProfile, MySkillsResponse, Skill, TargetRole } from "@careerpilot/shared-types";
import { useRouter } from "next/navigation";
import { FormSection } from "@/components/form-section";
import { ObjectiveForm } from "./objective-form";
import { PreferencesForm } from "@/components/roadmap/preferences-form";
import { PersonalForm } from "./personal-form";
import { ProjectsForm } from "./projects-form";
import { SkillsForm } from "./skills-form";

type ProfileSectionsProps = {
  profile: CareerProfile;
  mySkills: MySkillsResponse;
  catalogue: Skill[];
  targetRoles: TargetRole[];
  today: string;
};

export const ProfileSections = ({ profile, mySkills, catalogue, targetRoles, today }: ProfileSectionsProps) => {
  const router = useRouter();
  const shared = { submitLabel: "Save changes", onSaved: () => router.refresh() };

  return (
    <>
      <FormSection title="About you">
        <PersonalForm profile={profile} {...shared} />
      </FormSection>
      <FormSection title="Goal" description="The job, the deadline and the hours your roadmap is planned for.">
        <ObjectiveForm profile={profile} targetRoles={targetRoles} today={today} {...shared} />
      </FormSection>
      <FormSection title="Study preferences" description="Used the next time a roadmap is written.">
        <PreferencesForm preferences={profile.preferences} {...shared} />
      </FormSection>
      <FormSection title="Skills" description="Your own rating. Only an assessment measures a level.">
        <SkillsForm catalogue={catalogue} mySkills={mySkills} {...shared} />
      </FormSection>
      <FormSection title="Projects">
        <ProjectsForm projects={profile.projects} {...shared} />
      </FormSection>
    </>
  );
};
