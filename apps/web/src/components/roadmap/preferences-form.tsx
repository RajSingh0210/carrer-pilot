"use client";

import { STUDY_STYLES, type StudyPreferences } from "@careerpilot/shared-types";
import { MAX_PLAN_NOTE_LENGTH, studyPreferencesSchema, type StudyPreferencesInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { SelectField, TextareaField } from "@/components/forms/form-field";
import type { SectionFormProps } from "@/components/profile/section-form";
import { apiFetch } from "@/lib/api-client";
import { showApiError, withoutPrefix } from "@/lib/form-errors";
import { STUDY_STYLE_LABELS, WEEKDAY_LABELS } from "@/lib/labels";

type PreferencesFormProps = SectionFormProps & { preferences: StudyPreferences };

export const PreferencesForm = ({ preferences, submitLabel, onSaved }: PreferencesFormProps) => {
  const form = useForm<StudyPreferencesInput>({ resolver: zodResolver(studyPreferencesSchema), defaultValues: preferences });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [isSaved, setIsSaved] = useState(false);

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaved(false);
    try {
      await apiFetch("/career-profile", { method: "PUT", body: { preferences: values } });
      form.reset(values);
      setIsSaved(true);
      await onSaved();
    } catch (error) {
      showApiError(error, form.setError, withoutPrefix("preferences"));
    }
  });

  return (
    <Form onSubmit={onSubmit} className="grid gap-5">
      <FormError message={errors.root?.message} />
      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField id="studyStyle" label="How you like to learn" error={errors.studyStyle?.message} {...form.register("studyStyle")}>
          {STUDY_STYLES.map((style) => (
            <option key={style} value={style}>
              {STUDY_STYLE_LABELS[style]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="lightWeekday"
          label="Easier day each week"
          error={errors.lightWeekday?.message}
          {...form.register("lightWeekday", { valueAsNumber: true })}
        >
          {WEEKDAY_LABELS.map((label, weekday) => (
            <option key={label} value={weekday}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField id="lightDayMode" label="On that day" error={errors.lightDayMode?.message} {...form.register("lightDayMode")}>
          <option value="LIGHT">Short revision only</option>
          <option value="OFF">No study</option>
        </SelectField>
      </div>
      <TextareaField
        id="studyNotes"
        label="Anything else your roadmap should consider"
        placeholder="For example: I work with invoices, so use examples from finance."
        maxLength={MAX_PLAN_NOTE_LENGTH}
        error={errors.studyNotes?.message}
        {...form.register("studyNotes")}
      />
      <FormActions label={submitLabel} isBusy={isSubmitting} isSaved={isSaved && !isDirty} />
    </Form>
  );
};
