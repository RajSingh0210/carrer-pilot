"use client";

import type { CareerProfile } from "@careerpilot/shared-types";
import { MAX_SALARY, personalSectionSchema } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { apiFetch } from "@/lib/api-client";
import { lakhToRupees, rupeesToLakh } from "@/lib/format";
import { showApiError, withoutPrefix } from "@/lib/form-errors";
import type { SectionFormProps } from "./section-form";

const formSchema = personalSectionSchema.omit({ currentSalary: true }).extend({
  salaryLakh: z
    .number("Enter a number, or leave this empty")
    .positive("Enter an amount above zero")
    .max(rupeesToLakh(MAX_SALARY), "Enter a smaller amount")
    .nullable(),
});
type FormValues = z.infer<typeof formSchema>;

type PersonalFormProps = SectionFormProps & { profile: CareerProfile };

export const PersonalForm = ({ profile, submitLabel, onSaved }: PersonalFormProps) => {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: profile.fullName,
      currentRole: profile.currentRole ?? "",
      yearsExperience: profile.yearsExperience ?? undefined,
      salaryLakh: profile.currentSalary === null ? null : rupeesToLakh(profile.currentSalary),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [isSaved, setIsSaved] = useState(false);

  const onSubmit = form.handleSubmit(async ({ salaryLakh, ...values }) => {
    setIsSaved(false);
    const personal = { ...values, currentSalary: salaryLakh === null ? null : lakhToRupees(salaryLakh) };
    try {
      await apiFetch("/career-profile", { method: "PUT", body: { personal } });
      form.reset({ salaryLakh, ...values });
      setIsSaved(true);
      await onSaved();
    } catch (error) {
      const toField = withoutPrefix("personal");
      showApiError(error, form.setError, (field) => (toField(field) === "currentSalary" ? "salaryLakh" : toField(field)));
    }
  });

  return (
    <Form onSubmit={onSubmit} className="grid gap-5">
      <FormError message={errors.root?.message} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="fullName" label="Full name" autoComplete="name" error={errors.fullName?.message} {...form.register("fullName")} />
        <FormField id="profile-email" label="Email" type="email" value={profile.email} readOnly disabled hint="You log in with this address" />
        <FormField
          id="currentRole"
          label="Current role"
          placeholder="Full Stack Developer"
          autoComplete="organization-title"
          error={errors.currentRole?.message}
          {...form.register("currentRole")}
        />
        <FormField
          id="yearsExperience"
          label="Years of experience"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.5}
          error={errors.yearsExperience?.message}
          {...form.register("yearsExperience", { valueAsNumber: true })}
        />
        <FormField
          id="salaryLakh"
          label="Current salary in LPA (optional)"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          error={errors.salaryLakh?.message}
          {...form.register("salaryLakh", {
            setValueAs: (value: string | number | null) => (value === "" || value === null ? null : Number(value)),
          })}
        />
      </div>
      <FormActions label={submitLabel} isBusy={isSubmitting} isSaved={isSaved && !isDirty} />
    </Form>
  );
};
