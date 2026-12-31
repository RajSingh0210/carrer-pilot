"use client";

import type { Project } from "@careerpilot/shared-types";
import { MAX_PROJECTS, projectSchema } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { FormField, TextareaField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { splitList } from "@/lib/format";
import { showApiError } from "@/lib/form-errors";
import type { SectionFormProps } from "./section-form";

const { url } = projectSchema.shape;

const formSchema = z.object({
  projects: z.array(
    projectSchema.omit({ technologies: true, url: true }).extend({
      technologies: z
        .string()
        .refine((value) => splitList(value).length <= 30, "List 30 technologies or fewer")
        .refine((value) => splitList(value).every((item) => item.length <= 50), "Keep each technology under 50 characters"),
      url: z
        .string()
        .trim()
        .refine((value) => value === "" || url.safeParse(value).success, "Enter a full address starting with https://"),
    }),
  ),
});
type FormValues = z.infer<typeof formSchema>;

const EMPTY_PROJECT: FormValues["projects"][number] = { name: "", description: "", technologies: "", responsibilities: "", url: "" };

const toFormValues = (projects: Project[]): FormValues => ({
  projects: projects.map((project) => ({ ...project, technologies: project.technologies.join(", "), url: project.url ?? "" })),
});

const toProjects = ({ projects }: FormValues): Project[] =>
  projects.map((project) => ({ ...project, technologies: splitList(project.technologies), url: project.url || null }));

/** `projects.0.technologies.2` belongs to the single technologies input of project 0. */
const toFormField = (field: string) => (field.startsWith("projects.") ? field.split(".").slice(0, 3).join(".") : null);

type ProjectsFormProps = SectionFormProps & { projects: Project[] };

export const ProjectsForm = ({ projects, submitLabel, onSaved }: ProjectsFormProps) => {
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: toFormValues(projects) });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "projects" });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [isSaved, setIsSaved] = useState(false);

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaved(false);
    try {
      await apiFetch("/career-profile", { method: "PUT", body: { projects: toProjects(values) } });
      form.reset(values);
      setIsSaved(true);
      await onSaved();
    } catch (error) {
      showApiError(error, form.setError, toFormField);
    }
  });

  return (
    <Form onSubmit={onSubmit} className="grid gap-6">
      <FormError message={errors.root?.message} />
      {fields.length === 0 && <p className="text-muted-foreground">No projects added. This section is optional.</p>}
      {fields.map((field, index) => {
        const fieldErrors = errors.projects?.[index];
        const id = (name: string) => `project-${index}-${name}`;
        return (
          <fieldset key={field.id} className="grid gap-5 border-b pb-6">
            <div className="flex items-center justify-between">
              <legend className="font-semibold">Project {index + 1}</legend>
              <Button type="button" variant="ghost" size="sm" onClick={() => remove(index)} aria-label={`Remove project ${index + 1}`}>
                <Trash2 aria-hidden /> Remove
              </Button>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id={id("name")} label="Name" error={fieldErrors?.name?.message} {...form.register(`projects.${index}.name`)} />
              <FormField
                id={id("url")}
                label="GitHub or live link (optional)"
                type="url"
                placeholder="https://"
                error={fieldErrors?.url?.message}
                {...form.register(`projects.${index}.url`)}
              />
            </div>
            <TextareaField
              id={id("description")}
              label="What it does"
              error={fieldErrors?.description?.message}
              {...form.register(`projects.${index}.description`)}
            />
            <TextareaField
              id={id("responsibilities")}
              label="What you did (optional)"
              error={fieldErrors?.responsibilities?.message}
              {...form.register(`projects.${index}.responsibilities`)}
            />
            <FormField
              id={id("technologies")}
              label="Technologies"
              placeholder="React, Node.js, PostgreSQL"
              hint="Separate technologies with commas"
              error={fieldErrors?.technologies?.message}
              {...form.register(`projects.${index}.technologies`)}
            />
          </fieldset>
        );
      })}
      <div>
        <Button type="button" variant="secondary" onClick={() => append(EMPTY_PROJECT)} disabled={fields.length >= MAX_PROJECTS}>
          <Plus aria-hidden /> Add project
        </Button>
      </div>
      <FormActions label={submitLabel} isBusy={isSubmitting} isSaved={isSaved && !isDirty} />
    </Form>
  );
};
