"use client";

import type { StudyPlanCreatedResponse, StudyPlanPreview, StudyPreferences } from "@careerpilot/shared-types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { apiFetch } from "@/lib/api-client";
import { formatDay, formatHours, plural, toDateInput } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { AiDisclosure } from "./ai-disclosure";
import { PreferencesForm } from "./preferences-form";
import { TimeAllocation } from "./time-allocation";

type RoadmapSetupProps = { preferences: StudyPreferences; preview: StudyPlanPreview; isAiConfigured: boolean };

export const RoadmapSetup = ({ preferences, preview, isAiConfigured }: RoadmapSetupProps) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const unmeasured = preview.priorities.filter((priority) => priority.levelBasis !== "MEASURED").length;

  const generate = () =>
    run(async () => {
      await apiFetch<StudyPlanCreatedResponse>("/study-plans/generate", { method: "POST", body: { today: toDateInput(new Date()) } });
      router.refresh();
    });

  return (
    <>
      <GlassCard className="grid gap-5">
        <CardTitle>How you want to study</CardTitle>
        <PreferencesForm preferences={preferences} submitLabel="Save preferences" onSaved={() => router.refresh()} />
      </GlassCard>
      <GlassCard className="grid gap-5">
        <div>
          <CardTitle>Where your time will go</CardTitle>
          <p className="mt-1 text-muted-foreground">
            {plural(preview.weekCount, "week")} from {formatDay(preview.startDate)} to {formatDay(preview.endDate)}, about{" "}
            {formatHours(preview.plannedMinutes)} in all. Larger gaps in more important skills get more hours. The rest is for projects,
            revision, checkpoints and interview practice.
          </p>
        </div>
        {unmeasured > 0 && (
          <p className="rounded-md bg-secondary px-4 py-3">
            {plural(unmeasured, "skill")} {unmeasured === 1 ? "has" : "have"} no measured level, so the hours below are partly guesses.{" "}
            <Link href="/assessment" className="font-medium underline">
              Take an assessment first
            </Link>{" "}
            for a roadmap that fits you better.
          </p>
        )}
        <TimeAllocation priorities={preview.priorities} />
      </GlassCard>
      <GlassCard className="grid gap-4">
        <CardTitle>Create your roadmap</CardTitle>
        <AiDisclosure isAiConfigured={isAiConfigured} />
        <FormError message={error?.message} />
        <Button className="justify-self-start" disabled={!isAiConfigured || isBusy} onClick={() => void generate()}>
          {isBusy ? "Creating…" : "Create roadmap"}
        </Button>
      </GlassCard>
    </>
  );
};
