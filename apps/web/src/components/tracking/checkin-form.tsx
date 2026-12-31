"use client";

import type { Checkin } from "@careerpilot/shared-types";
import { checkinSchema, MAX_CHECKIN_ANSWER_LENGTH, type CheckinInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { SelectField, TextareaField } from "@/components/forms/form-field";
import { apiFetch } from "@/lib/api-client";
import { showApiError } from "@/lib/form-errors";
import { CONFIDENCE_ANSWERS } from "@/lib/labels";

type CheckinFormProps = {
  checkin: Checkin | null;
  /** Titles of the tasks finished today, offered as a first draft. */
  finishedTitles: string[];
};

export const CheckinForm = ({ checkin, finishedTitles }: CheckinFormProps) => {
  const router = useRouter();
  const [isSaved, setIsSaved] = useState(false);
  const form = useForm<CheckinInput>({
    resolver: zodResolver(checkinSchema),
    defaultValues: checkin ?? {
      studied: "",
      completed: finishedTitles.join("\n").slice(0, MAX_CHECKIN_ANSWER_LENGTH),
      difficult: "",
      needsRevision: false,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaved(false);
    try {
      await apiFetch("/check-ins/today", { method: "PUT", body: values });
      form.reset(values);
      setIsSaved(true);
      router.refresh();
    } catch (error) {
      showApiError(error, form.setError, (field) => (field in checkinSchema.shape ? field : null));
    }
  });
  const answer = { rows: 2, maxLength: MAX_CHECKIN_ANSWER_LENGTH };

  return (
    <Form onSubmit={onSubmit} className="grid gap-5">
      <FormError message={errors.root?.message} />
      <TextareaField id="studied" label="What did you study today?" {...answer} error={errors.studied?.message} {...form.register("studied")} />
      <TextareaField id="completed" label="What did you complete?" {...answer} error={errors.completed?.message} {...form.register("completed")} />
      <TextareaField id="difficult" label="What was difficult?" {...answer} error={errors.difficult?.message} {...form.register("difficult")} />
      <SelectField
        id="confidence"
        label="How confident are you in what you studied?"
        error={errors.confidence?.message}
        {...form.register("confidence", { valueAsNumber: true })}
      >
        <option value="">Choose an answer</option>
        {CONFIDENCE_ANSWERS.map((label, value) =>
          value === 0 ? null : (
            <option key={label} value={value}>
              {label}
            </option>
          ),
        )}
      </SelectField>
      <label className="flex items-center gap-3">
        <input type="checkbox" {...form.register("needsRevision")} />I need to revise this
      </label>
      <FormActions label={checkin ? "Update check-in" : "Save check-in"} isBusy={isSubmitting} isSaved={isSaved && !isDirty} />
    </Form>
  );
};
