import type {
  CareerProfileResponse,
  MySkillsResponse,
  ResumeResponse,
  SkillsResponse,
  TargetRolesResponse,
} from "@careerpilot/shared-types";
import type { Metadata } from "next";
import Link from "next/link";
import { FormSection } from "@/components/form-section";
import { PageHeader } from "@/components/page-header";
import { ProfileSections } from "@/components/profile/profile-sections";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Career profile" };

const ProfilePage = async () => {
  const { today } = await requireUser();
  const [{ profile }, mySkills, { skills }, { targetRoles }, { resume }] = await Promise.all([
    apiGet<CareerProfileResponse>("/career-profile"),
    apiGet<MySkillsResponse>("/skills/me"),
    apiGet<SkillsResponse>("/skills"),
    apiGet<TargetRolesResponse>("/target-roles"),
    apiGet<ResumeResponse>("/career-profile/resume"),
  ]);

  return (
    <div className="stagger grid gap-6">
      <PageHeader title="Career profile" description="Your roadmap, mentor and practice are built from what you write here." />
      <FormSection title="Resume" description="Upload a PDF to fill in this profile faster.">
        <p>{resume ? `${resume.fileName}, uploaded ${formatDate(resume.uploadedAt)}` : "No resume added yet."}</p>
        <Button asChild variant="secondary" className="justify-self-start">
          <Link href="/profile/resume">{resume ? "Manage resume" : "Add resume"}</Link>
        </Button>
      </FormSection>
      <ProfileSections profile={profile} mySkills={mySkills} catalogue={skills} targetRoles={targetRoles} today={today} />
    </div>
  );
};

export default ProfilePage;
