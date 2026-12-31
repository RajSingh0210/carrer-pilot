"use client";

import {
  SELF_RATINGS,
  type Resume,
  type ResumeSuggestions,
  type SelfRating,
} from "@careerpilot/shared-types";
import type { ConfirmResumeInput } from "@careerpilot/validation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiFetch } from "@/lib/api-client";
import { RATING_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";

type CheckRowProps = { label: string; isChecked: boolean; onChange: (isChecked: boolean) => void; detail?: string; children?: ReactNode };

const CheckRow = ({ label, isChecked, onChange, detail, children }: CheckRowProps) => (
  <div className="flex flex-wrap items-center gap-3 py-2">
    <label className="flex min-w-0 flex-1 basis-56 items-start gap-3">
      <input type="checkbox" className="mt-0.5" checked={isChecked} onChange={(event) => onChange(event.target.checked)} />
      <span className="min-w-0">
        <span className="font-medium">{label}</span>
        {detail && <span className="block text-sm break-words text-muted-foreground">{detail}</span>}
      </span>
    </label>
    {isChecked && children}
  </div>
);

const toggle = (set: Set<string>, key: string, isIncluded: boolean): Set<string> => {
  const next = new Set(set);
  if (isIncluded) next.add(key);
  else next.delete(key);
  return next;
};

/** Keys carry the kind of suggestion, because a project can share its name with a skill. */
const allKeys = (suggestions: ResumeSuggestions): string[] => [
  ...(suggestions.currentRole ? ["role"] : []),
  ...(suggestions.yearsExperience === null ? [] : ["years"]),
  ...suggestions.skills.map((skill) => `skill:${skill.skillId}`),
  ...suggestions.otherSkills.map((name) => `other:${name}`),
  ...suggestions.projects.map((_project, index) => `project:${index}`),
];

type ResumeReviewProps = { suggestions: ResumeSuggestions; method: Resume["analysisMethod"]; onConfirmed: () => void | Promise<void> };

export const ResumeReview = ({ suggestions, method, onConfirmed }: ResumeReviewProps) => {
  const [included, setIncluded] = useState(() => new Set(allKeys(suggestions)));
  const [role, setRole] = useState(suggestions.currentRole ?? "");
  const [years, setYears] = useState(String(suggestions.yearsExperience ?? ""));
  const [ratings, setRatings] = useState<Record<string, SelfRating>>({});
  const { isBusy, error, run } = useAction();

  const row = (key: string) => ({
    isChecked: included.has(key),
    onChange: (isChecked: boolean) => setIncluded((current) => toggle(current, key, isChecked)),
  });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const input: ConfirmResumeInput = {
      currentRole: included.has("role") ? role : null,
      yearsExperience: included.has("years") ? Number.parseFloat(years) : null,
      skills: suggestions.skills
        .filter((skill) => included.has(`skill:${skill.skillId}`))
        .map(({ skillId }) => ({ skillId, selfRating: ratings[skillId] ?? "WORKING" })),
      otherSkills: suggestions.otherSkills.filter((name) => included.has(`other:${name}`)),
      projects: suggestions.projects.filter((_project, index) => included.has(`project:${index}`)),
    };
    await run(async () => {
      await apiFetch("/career-profile/resume/confirm", { method: "POST", body: input });
      await onConfirmed();
    });
  };

  if (allKeys(suggestions).length === 0) {
    return <p className="text-muted-foreground">Nothing was found that we can add. Continue and fill in your profile by hand.</p>;
  }

  return (
    <Form onSubmit={onSubmit} className="grid gap-6">
      <p className="text-muted-foreground">
        {method === "AI"
          ? "AI read these details from your resume, and it can make mistakes. Untick anything wrong. Only what you keep is saved."
          : "These skill names appear in your resume. Untick any you don't have. Only what you keep is saved."}
      </p>
      <FormError message={error ? (Object.values(error.fields)[0]?.[0] ?? error.message) : undefined} />
      {(suggestions.currentRole || suggestions.yearsExperience !== null) && (
        <fieldset>
          <legend className="mb-1 font-semibold">About you</legend>
          {suggestions.currentRole && (
            <CheckRow label="Current role" {...row("role")}>
              <Input aria-label="Current role" className="h-10 basis-72 text-sm" value={role} onChange={(event) => setRole(event.target.value)} />
            </CheckRow>
          )}
          {suggestions.yearsExperience !== null && (
            <CheckRow label="Years of experience" {...row("years")}>
              <Input
                aria-label="Years of experience"
                type="number"
                step={0.5}
                min={0}
                className="h-10 basis-24 text-sm"
                value={years}
                onChange={(event) => setYears(event.target.value)}
              />
            </CheckRow>
          )}
        </fieldset>
      )}
      {suggestions.skills.length > 0 && (
        <fieldset>
          <legend className="mb-1 font-semibold">Skills</legend>
          {suggestions.skills.map((skill) => (
            <CheckRow key={skill.skillId} label={skill.name} detail={`“${skill.evidence}”`} {...row(`skill:${skill.skillId}`)}>
              <Select
                aria-label={`Your level in ${skill.name}`}
                className="h-10 basis-40 text-sm"
                value={ratings[skill.skillId] ?? "WORKING"}
                onChange={(event) => {
                  const rating = SELF_RATINGS.find((candidate) => candidate === event.target.value);
                  if (rating) setRatings((current) => ({ ...current, [skill.skillId]: rating }));
                }}
              >
                {SELF_RATINGS.map((rating) => (
                  <option key={rating} value={rating}>
                    {RATING_LABELS[rating]}
                  </option>
                ))}
              </Select>
            </CheckRow>
          ))}
        </fieldset>
      )}
      {suggestions.otherSkills.length > 0 && (
        <fieldset>
          <legend className="mb-1 font-semibold">Other skills</legend>
          <div className="grid sm:grid-cols-2">
            {suggestions.otherSkills.map((name) => (
              <CheckRow key={name} label={name} {...row(`other:${name}`)} />
            ))}
          </div>
        </fieldset>
      )}
      {suggestions.projects.length > 0 && (
        <fieldset>
          <legend className="mb-1 font-semibold">Projects</legend>
          {suggestions.projects.map((project, index) => (
            <CheckRow key={index} label={project.name} detail={project.description} {...row(`project:${index}`)} />
          ))}
        </fieldset>
      )}
      <div>
        <Button type="submit" disabled={isBusy}>
          {isBusy ? "Adding…" : "Add to my profile"}
        </Button>
      </div>
    </Form>
  );
};
