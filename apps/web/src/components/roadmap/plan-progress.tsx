"use client";

import type { StudyPlanSummary } from "@careerpilot/shared-types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

const REFRESH_MS = 5_000;

/** A roadmap that is still being written, or that stopped and needs the user. */
export const PlanProgress = ({ plan, hasActivePlan }: { plan: StudyPlanSummary; hasActivePlan: boolean }) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);
  const isWriting = plan.status === "GENERATING";

  useEffect(() => {
    if (!isWriting) return;
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [isWriting, router]);

  const send = (action: "resume" | "discard") =>
    run(async () => {
      await apiFetch(`/study-plans/${plan.id}/${action}`, { method: "POST" });
      router.refresh();
    });

  return (
    <GlassCard className="grid gap-4">
      <CardTitle>{isWriting ? "Your roadmap is being written" : "Your roadmap is paused"}</CardTitle>
      <ProgressBar label="Weeks written" value={plan.writtenWeekCount} max={plan.weekCount} className="h-2" />
      <p role="status">
        {plan.writtenWeekCount} of {plan.weekCount} weeks written.{" "}
        <span className="text-muted-foreground">
          {isWriting ? "This page updates by itself, and you can leave it." : plan.pauseReason}
          {hasActivePlan && " Your current roadmap stays in use until this one is finished."}
        </span>
      </p>
      <FormError message={error?.message} />
      <div className="flex flex-wrap gap-3">
        {!isWriting && (
          <Button disabled={isBusy} onClick={() => void send("resume")}>
            Resume
          </Button>
        )}
        {isConfirming ? (
          <>
            <Button variant="secondary" disabled={isBusy} onClick={() => void send("discard")}>
              {isBusy ? "Discarding…" : "Discard this roadmap"}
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
