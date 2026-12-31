"use client";

import {
  SELF_RATINGS,
  SKILL_CATEGORIES,
  type MySkillsResponse,
  type SelfRating,
  type Skill,
} from "@careerpilot/shared-types";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { FormActions } from "@/components/forms/form-actions";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Select } from "@/components/ui/select";
import { apiFetch } from "@/lib/api-client";
import { splitList } from "@/lib/format";
import { CATEGORY_LABELS, RATING_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";
import type { SectionFormProps } from "./section-form";

type SkillsFormProps = SectionFormProps & { catalogue: Skill[]; mySkills: MySkillsResponse };

const isSelfRating = (value: string): value is SelfRating => SELF_RATINGS.some((rating) => rating === value);

export const SkillsForm = ({ catalogue, mySkills, submitLabel, onSaved }: SkillsFormProps) => {
  const [ratings, setRatings] = useState<Partial<Record<string, SelfRating>>>(() =>
    Object.fromEntries(mySkills.skills.flatMap((skill) => (skill.selfRating ? [[skill.id, skill.selfRating]] : []))),
  );
  const [otherSkills, setOtherSkills] = useState(mySkills.otherSkills.join(", "));
  const [isSaved, setIsSaved] = useState(false);
  const { isBusy, error, run } = useAction();

  const setRating = (skillId: string, value: string) => {
    setIsSaved(false);
    setRatings((current) => ({ ...current, [skillId]: isSelfRating(value) ? value : undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const skills = Object.entries(ratings).flatMap(([skillId, selfRating]) => (selfRating ? [{ skillId, selfRating }] : []));
    const succeeded = await run(async () => {
      await apiFetch("/skills/me", { method: "PUT", body: { skills, otherSkills: splitList(otherSkills) } });
      await onSaved();
    });
    setIsSaved(succeeded);
  };

  return (
    <Form onSubmit={onSubmit} className="grid gap-8">
      <FormError message={error?.message} />
      {SKILL_CATEGORIES.map((category) => (
        <fieldset key={category}>
          <legend className="mb-3 font-semibold">{CATEGORY_LABELS[category]}</legend>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {catalogue
              .filter((skill) => skill.category === category)
              .map((skill) => (
                <div key={skill.id} className="grid grid-cols-[1fr_10rem] items-center gap-3">
                  <label htmlFor={`rating-${skill.slug}`} className="text-sm">
                    {skill.name}
                  </label>
                  <Select
                    id={`rating-${skill.slug}`}
                    className="h-10 text-sm"
                    value={ratings[skill.id] ?? ""}
                    onChange={(event) => setRating(skill.id, event.target.value)}
                  >
                    <option value="">Not used</option>
                    {SELF_RATINGS.map((rating) => (
                      <option key={rating} value={rating}>
                        {RATING_LABELS[rating]}
                      </option>
                    ))}
                  </Select>
                </div>
              ))}
          </div>
        </fieldset>
      ))}
      <FormField
        id="otherSkills"
        label="Other skills"
        placeholder="Kafka, GraphQL"
        hint="Separate skills with commas"
        value={otherSkills}
        onChange={(event) => {
          setIsSaved(false);
          setOtherSkills(event.target.value);
        }}
        error={Object.entries(error?.fields ?? {}).find(([field]) => field.startsWith("otherSkills"))?.[1][0]}
      />
      <FormActions label={submitLabel} isBusy={isBusy} isSaved={isSaved} />
    </Form>
  );
};
