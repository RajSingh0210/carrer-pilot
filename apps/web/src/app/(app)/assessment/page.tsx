import type { AiStatusResponse, AssessmentsResponse, MySkillsResponse, SkillsResponse } from "@careerpilot/shared-types";
import { ClipboardCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StartAssessment } from "@/components/assessment/start-assessment";
import { UnfinishedAssessment } from "@/components/assessment/unfinished-assessment";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ProgressRing } from "@/components/ui/progress-ring";
import { SectionHeader } from "@/components/ui/section-header";
import { apiGet } from "@/lib/api-server";
import { formatDate, plural, splitList, toPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Skill assessment" };

type AssessmentPageProps = { searchParams: Promise<{ skills?: string | string[] }> };

const AssessmentPage = async ({ searchParams }: AssessmentPageProps) => {
  const suggestedSlugs = [(await searchParams).skills ?? []].flat().flatMap(splitList);
  const [{ assessments }, { skills: mySkills }, { skills }, ai] = await Promise.all([
    apiGet<AssessmentsResponse>("/assessments"),
    apiGet<MySkillsResponse>("/skills/me"),
    apiGet<SkillsResponse>("/skills"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  const unfinished = assessments.find((assessment) => assessment.status === "IN_PROGRESS");
  const finished = assessments.filter((assessment) => assessment.status === "SUBMITTED");
  const required = mySkills.filter((skill) => skill.requiredLevel !== null && skill.isAssessable);
  const measured = required.filter((skill) => skill.assessedLevel !== null);

  return (
    <div className="stagger grid gap-6">
      <PageHeader title="Skill assessment" description="Three short questions for each skill show where you stand against your target role." />
      <GlassCard className="flex flex-wrap items-center gap-x-8 gap-y-5">
        <ProgressRing label="Required skills measured" percent={toPercent(measured.length, required.length)} className="size-24" />
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-lg font-semibold">Your baseline</h2>
          <p className="mt-1 max-w-prose text-muted-foreground">
            {required.length > 0
              ? `${measured.length} of the ${required.length} skills your target role needs are measured.`
              : "Set a target role in your career profile to see which skills it needs."}
          </p>
        </div>
      </GlassCard>
      {unfinished ? (
        <UnfinishedAssessment assessment={unfinished} />
      ) : (
        <GlassCard className="grid gap-5">
          <SectionHeader title="Choose skills to measure" />
          {/* The key resets the suggested selection when new results arrive. */}
          <StartAssessment
            key={`${finished.length}-${suggestedSlugs.join()}`}
            catalogue={skills}
            mySkills={mySkills}
            isAiConfigured={ai.configured}
            suggestedSlugs={suggestedSlugs}
          />
        </GlassCard>
      )}
      <GlassCard>
        <SectionHeader title="Assessment history" />
        {finished.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No results yet" text="Your results will be listed here after your first assessment." />
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-2.5">
            {finished.map((assessment) => (
              <li key={assessment.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-md bg-[#0b0c0e] px-4 py-3.5 transition-colors hover:bg-[#0e1012]">
                <div className="min-w-0 flex-1 basis-56">
                  <Link href={`/assessment/${assessment.id}`} className="font-medium hover:underline">
                    {formatDate(assessment.submittedAt ?? assessment.createdAt)}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">
                    {plural(assessment.skillNames.length, "skill")}: {assessment.skillNames.join(", ")}
                  </p>
                </div>
                <div className="w-36 text-right text-sm tabular-nums">
                  Average {assessment.averageScore ?? "not scored"}
                  {assessment.averageScore !== null && <ProgressBar value={assessment.averageScore} className="mt-1.5" />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
};

export default AssessmentPage;
