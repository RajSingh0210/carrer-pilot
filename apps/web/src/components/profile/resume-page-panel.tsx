"use client";

import type { Resume } from "@careerpilot/shared-types";
import { useRouter } from "next/navigation";
import { ResumePanel } from "./resume-panel";

type ResumePagePanelProps = { resume: Resume | null; isAiConfigured: boolean };

export const ResumePagePanel = ({ resume, isAiConfigured }: ResumePagePanelProps) => {
  const router = useRouter();
  return <ResumePanel initialResume={resume} isAiConfigured={isAiConfigured} onConfirmed={() => router.push("/profile")} />;
};
