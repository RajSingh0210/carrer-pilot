import type { ActiveStudyPlanResponse, AiStatusResponse } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { AiDisclosure } from "@/components/roadmap/ai-disclosure";
import { RebuildForm } from "@/components/roadmap/rebuild-form";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "Change roadmap" };

const RevisePage = async () => {
  const [{ active, unfinished }, ai] = await Promise.all([
    apiGet<ActiveStudyPlanResponse>("/study-plans/active"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  if (!active || unfinished) redirect("/roadmap");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Change roadmap"
        parent={{ href: "/roadmap", label: "Study roadmap" }}
        description={
          <p>
            A rebuild plans the time from today to your end date again, using your current{" "}
            <Link href="/profile" className="text-foreground underline">
              career profile
            </Link>{" "}
            and skill levels. It doesn&apos;t know what you have studied since your last assessment, so{" "}
            <Link href="/assessment" className="text-foreground underline">
              reassess those skills
            </Link>{" "}
            first. To change only one week, open that week instead.
          </p>
        }
      />
      <GlassCard className="grid gap-5">
        <CardTitle>Time for each skill</CardTitle>
        <AiDisclosure isAiConfigured={ai.configured} />
        <RebuildForm plan={active} isAiConfigured={ai.configured} />
      </GlassCard>
    </div>
  );
};

export default RevisePage;
