"use client";

import type { SkillFocus, StudyPlan, StudyPlanCreatedResponse } from "@careerpilot/shared-types";
import { MAX_PLAN_NOTE_LENGTH } from "@careerpilot/validation";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { SelectField, TextareaField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { toDateInput } from "@/lib/format";
import { FOCUS_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";

const FOCUS_OPTIONS = ["NORMAL", "MORE", "LESS", "SKIP"] as const satisfies SkillFocus[];

export const RebuildForm = ({ plan, isAiConfigured }: { plan: StudyPlan; isAiConfigured: boolean }) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const [instructions, setInstructions] = useState(plan.instructions);
  const [focus, setFocus] = useState(() => new Map<string, string>(plan.priorities.map((priority) => [priority.skillId, priority.focus])));
  const skills = [...plan.priorities].sort((a, b) => a.name.localeCompare(b.name));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await apiFetch<StudyPlanCreatedResponse>(`/study-plans/${plan.id}/revise`, {
        method: "POST",
        body: {
          type: "REBUILD",
          today: toDateInput(new Date()),
          instructions,
          focus: [...focus].filter(([, value]) => value !== "NORMAL").map(([skillId, value]) => ({ skillId, focus: value })),
        },
      });
      router.push("/roadmap");
    });
  };

  return (
    <Form onSubmit={onSubmit} className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map(({ skillId, name }) => (
          <SelectField
            key={skillId}
            id={`focus-${skillId}`}
            label={name}
            value={focus.get(skillId)}
            onChange={(event) => setFocus((current) => new Map(current).set(skillId, event.target.value))}
          >
            {FOCUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {FOCUS_LABELS[option]}
              </option>
            ))}
          </SelectField>
        ))}
      </div>
      <TextareaField
        id="instructions"
        label="Anything the new roadmap should do differently"
        maxLength={MAX_PLAN_NOTE_LENGTH}
        value={instructions}
        onChange={(event) => setInstructions(event.target.value)}
      />
      <FormError message={error?.message} />
      <Button type="submit" className="justify-self-start" disabled={!isAiConfigured || isBusy}>
        {isBusy ? "Sending…" : "Rebuild roadmap"}
      </Button>
    </Form>
  );
};
