"use client";

import type { StudyPlanCreatedResponse } from "@careerpilot/shared-types";
import { MAX_PLAN_NOTE_LENGTH } from "@careerpilot/validation";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { TextareaField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

type RewriteWeekProps = { planId: string; weekNumber: number };

export const RewriteWeek = ({ planId, weekNumber }: RewriteWeekProps) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const [instructions, setInstructions] = useState("");

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await apiFetch<StudyPlanCreatedResponse>(`/study-plans/${planId}/revise`, {
        method: "POST",
        body: { type: "REWRITE_WEEK", weekNumber, instructions },
      });
      router.push("/roadmap");
    });
  };

  return (
    <Form onSubmit={onSubmit} className="grid gap-4">
      <TextareaField
        id="instructions"
        label="What should change?"
        hint="Dates, times, skills and finished tasks stay the same. Your current version is kept."
        placeholder="For example: I already know the basics, so make the exercises harder."
        maxLength={MAX_PLAN_NOTE_LENGTH}
        value={instructions}
        error={error?.fields.instructions?.[0] ?? error?.message}
        onChange={(event) => setInstructions(event.target.value)}
      />
      <Button type="submit" variant="secondary" className="justify-self-start" disabled={isBusy || instructions.trim() === ""}>
        {isBusy ? "Sending…" : `Rewrite week ${weekNumber}`}
      </Button>
    </Form>
  );
};
