"use client";

import type { AssessmentSummary } from "@careerpilot/shared-types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

export const UnfinishedAssessment = ({ assessment }: { assessment: AssessmentSummary }) => {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const { isBusy, error, run } = useAction();

  const discard = () =>
    run(async () => {
      await apiFetch(`/assessments/${assessment.id}/abandon`, { method: "POST" });
      router.refresh();
    });

  return (
    <GlassCard className="grid gap-4">
      <CardTitle>You have an unfinished assessment</CardTitle>
      <p className="text-muted-foreground">
        {assessment.answeredCount} of {assessment.questionCount} questions answered. Finish or discard it before starting another.
      </p>
      <FormError message={error?.message} />
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`/assessment/${assessment.id}`}>Continue assessment</Link>
        </Button>
        {isConfirming ? (
          <>
            <Button variant="secondary" disabled={isBusy} onClick={() => void discard()}>
              {isBusy ? "Discarding…" : "Discard my answers"}
            </Button>
            <Button variant="ghost" disabled={isBusy} onClick={() => setIsConfirming(false)}>
              Keep it
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => setIsConfirming(true)}>
            Discard
          </Button>
        )}
      </div>
    </GlassCard>
  );
};
