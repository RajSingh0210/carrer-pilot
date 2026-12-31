"use client";

import type { CareerProfile, TargetRole } from "@careerpilot/shared-types";
import { MAX_SALARY, objectiveSectionSchema, type ObjectiveSection } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { FormField, SelectField } from "@/components/forms/form-field";
import { apiFetch } from "@/lib/api-client";
import { lakhToRupees, rupeesToLakh } from "@/lib/format";
import { showApiError, withoutPrefix } from "@/lib/form-errors";
import type { SectionFormProps } from "./section-form";

const { targetRoleId, targetTitle, startDate, durationDays } = objectiveSectionSchema.shape;
const hours = z.number("Enter a number of hours").min(0.25, "Allow at least 15 minutes").max(16, "Use 16 hours or fewer");

const formSchema = z
  .object({
    targetRoleId,
    targetTitle,
    startDate,
    durationDays,
    salaryLakh: z
      .number("Enter your target salary")
      .positive("Enter an amount above zero")
      .max(rupeesToLakh(MAX_SALARY), "Enter a smaller amount"),
    hoursMin: hours,
    hoursMax: hours,
  })
  .refine((value) => value.hoursMax >= value.hoursMin, { path: ["hoursMax"], message: "This can't be less than the minimum" });
type FormValues = z.infer<typeof formSchema>;

const FORM_FIELDS: Record<string, keyof FormValues> = {
  targetSalary: "salaryLakh",
  dailyMinutesMin: "hoursMin",
  dailyMinutesMax: "hoursMax",
};

const toHours = (minutes: number | null): number | undefined => (minutes === null ? undefined : minutes / 60);

type ObjectiveFormProps = SectionFormProps & { profile: CareerProfile; targetRoles: TargetRole[]; today: string };

export const ObjectiveForm = ({ profile, targetRoles, today, submitLabel, onSaved }: ObjectiveFormProps) => {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      targetRoleId: profile.targetRole?.id ?? "",
      targetTitle: profile.targetTitle ?? "",
      salaryLakh: profile.targetSalary === null ? undefined : rupeesToLakh(profile.targetSalary),
      startDate: profile.startDate ?? today,
      durationDays: profile.durationDays ?? 90,
      hoursMin: toHours(profile.dailyMinutesMin),
      hoursMax: toHours(profile.dailyMinutesMax),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [isSaved, setIsSaved] = useState(false);

  /** Fills in the job title from the role, but never replaces one the user typed. */
  const suggestTitle = (roleId: string) => {
    const current = form.getValues("targetTitle");
    const isOurs = current === "" || targetRoles.some((role) => role.title === current);
    const role = targetRoles.find((candidate) => candidate.id === roleId);
    if (role && isOurs) form.setValue("targetTitle", role.title, { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaved(false);
    const objective: ObjectiveSection = {
      targetRoleId: values.targetRoleId,
      targetTitle: values.targetTitle,
      startDate: values.startDate,
      durationDays: values.durationDays,
      targetSalary: lakhToRupees(values.salaryLakh),
      dailyMinutesMin: Math.round(values.hoursMin * 60),
      dailyMinutesMax: Math.round(values.hoursMax * 60),
    };
    try {
      await apiFetch("/career-profile", { method: "PUT", body: { objective } });
      form.reset(values);
      setIsSaved(true);
      await onSaved();
    } catch (error) {
      showApiError(error, form.setError, (apiField) => {
        const field = withoutPrefix("objective")(apiField);
        return field && (FORM_FIELDS[field] ?? field);
      });
    }
  });

  return (
    <Form onSubmit={onSubmit} className="grid gap-5">
      <FormError message={errors.root?.message} />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          id="targetRoleId"
          label="Closest role"
          hint="Sets which skills you need and to what level"
          error={errors.targetRoleId?.message}
          {...form.register("targetRoleId", { onChange: (event: { target: { value: string } }) => suggestTitle(event.target.value) })}
        >
          <option value="">Choose a role</option>
          {targetRoles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.title}
            </option>
          ))}
        </SelectField>
        <FormField id="targetTitle" label="Target job title" error={errors.targetTitle?.message} {...form.register("targetTitle")} />
        <FormField
          id="targetSalary"
          label="Target salary in LPA"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder="15"
          error={errors.salaryLakh?.message}
          {...form.register("salaryLakh", { valueAsNumber: true })}
        />
        <FormField id="startDate" label="Start date" type="date" error={errors.startDate?.message} {...form.register("startDate")} />
        <FormField
          id="durationDays"
          label="Preparation time in days"
          type="number"
          inputMode="numeric"
          min={14}
          max={365}
          error={errors.durationDays?.message}
          {...form.register("durationDays", { valueAsNumber: true })}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            id="hoursMin"
            label="Least hours a day"
            type="number"
            inputMode="decimal"
            step={0.5}
            placeholder="4"
            error={errors.hoursMin?.message}
            {...form.register("hoursMin", { valueAsNumber: true })}
          />
          <FormField
            id="hoursMax"
            label="Most hours a day"
            type="number"
            inputMode="decimal"
            step={0.5}
            placeholder="5"
            error={errors.hoursMax?.message}
            {...form.register("hoursMax", { valueAsNumber: true })}
          />
        </div>
      </div>
      <FormActions label={submitLabel} isBusy={isSubmitting} isSaved={isSaved && !isDirty} />
    </Form>
  );
};
