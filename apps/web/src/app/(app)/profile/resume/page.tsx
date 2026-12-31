import type { AiStatusResponse, ResumeResponse } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ResumePagePanel } from "@/components/profile/resume-page-panel";
import { GlassCard } from "@/components/ui/glass-card";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "Resume" };

const ResumePage = async () => {
  const [{ resume }, ai] = await Promise.all([
    apiGet<ResumeResponse>("/career-profile/resume"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  return (
    <div className="grid gap-6">
      <PageHeader title="Resume" parent={{ href: "/profile", label: "Career profile" }} />
      <GlassCard>
        <ResumePagePanel resume={resume} isAiConfigured={ai.configured} />
      </GlassCard>
    </div>
  );
};

export default ResumePage;
