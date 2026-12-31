"use client";

import { SKILL_CATEGORIES, type AssessmentResponse, type MySkill, type Skill, type SkillCategory } from "@careerpilot/shared-types";
import { AppWindow, Blocks, Braces, BrainCircuit, Cloud, Database, Server, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { plural } from "@/lib/format";
import { CATEGORY_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";

const QUESTIONS_PER_SKILL = 3;

const CATEGORY_ICONS: Record<SkillCategory, LucideIcon> = {
  PROGRAMMING_LANGUAGES: Braces,
  FRONTEND: AppWindow,
  BACKEND: Server,
  DATABASES: Database,
  CLOUD_DEVOPS: Cloud,
  AI_ML: BrainCircuit,
  FUNDAMENTALS: Blocks,
};

type StartAssessmentProps = {
  catalogue: Skill[];
  mySkills: MySkill[];
  isAiConfigured: boolean;
  /** Skills to select at first, such as those of a weekly checkpoint. */
  suggestedSlugs?: string[];
};

export const StartAssessment = ({ catalogue, mySkills, isAiConfigured, suggestedSlugs = [] }: StartAssessmentProps) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const [isOpening, setIsOpening] = useState(false);
  const mine = new Map(mySkills.map((skill) => [skill.id, skill]));
  const available = catalogue.filter((skill) => skill.isAssessable);
  const unmeasured = available.filter((skill) => {
    const entry = mine.get(skill.id);
    return entry?.requiredLevel != null && entry.assessedLevel === null;
  });
  const suggested = available.filter((skill) => suggestedSlugs.includes(skill.slug));
  const [selected, setSelected] = useState(() => new Set((suggested.length > 0 ? suggested : unmeasured).map((skill) => skill.id)));
  const [includeWritten, setIncludeWritten] = useState(false);

  const toggle = (skillId: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(skillId)) next.add(skillId);
      return next;
    });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      const { assessment } = await apiFetch<AssessmentResponse>("/assessments", {
        method: "POST",
        body: { skillIds: [...selected], includeWritten },
      });
      setIsOpening(true);
      router.push(`/assessment/${assessment.id}`);
    });
  };

  const questionCount = selected.size * QUESTIONS_PER_SKILL;

  return (
    <Form onSubmit={onSubmit} className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(new Set(unmeasured.map((skill) => skill.id)))}>
          Role skills not measured yet
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(new Set(available.map((skill) => skill.id)))}>
          All skills
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
          Clear
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {SKILL_CATEGORIES.map((category) => {
          const skills = available.filter((skill) => skill.category === category);
          if (skills.length === 0) return null;
          const Icon = CATEGORY_ICONS[category];
          return (
            <fieldset key={category} className="min-w-0 rounded-md bg-[#0b0c0e] p-4 transition-colors has-checked:border-highlight/35 sm:p-5">
              {/* Floated, so that the border goes around the legend. */}
              <legend className="float-left mb-3 flex w-full items-center gap-3 font-semibold">
                <Icon className="size-4 text-highlight" aria-hidden />
                {CATEGORY_LABELS[category]}
                <span className="ml-auto text-sm font-normal text-muted-foreground tabular-nums">
                  {skills.filter((skill) => mine.get(skill.id)?.assessedLevel != null).length} of {skills.length} measured
                </span>
              </legend>
              <div className="clear-both">
                {skills.map((skill) => {
                  const level = mine.get(skill.id)?.assessedLevel;
                  return (
                    <label key={skill.id} className="-mx-2 flex cursor-pointer items-center gap-3 rounded-sm px-2 py-1.5 transition-colors hover:bg-accent">
                      <input type="checkbox" checked={selected.has(skill.id)} onChange={() => toggle(skill.id)} />
                      <span>{skill.name}</span>
                      {level != null && <span className="ml-auto text-sm text-muted-foreground tabular-nums">Measured at {level}</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      <div className="border-t pt-5">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-0.5"
            disabled={!isAiConfigured}
            checked={includeWritten}
            onChange={(event) => setIncludeWritten(event.target.checked)}
          />
          <span>
            Add up to five written and coding questions
            <span className="block text-sm text-muted-foreground">
              {isAiConfigured
                ? "AI (Groq) compares your answers with a rubric. Code is read, not run."
                : "Unavailable, because grading them needs a Groq key."}
            </span>
          </span>
        </label>
      </div>
      <FormError message={error?.message} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={selected.size === 0 || isBusy || isOpening}>
          {isBusy || isOpening ? "Preparing questions…" : "Start assessment"}
        </Button>
        <p className="text-sm text-muted-foreground">
          {selected.size === 0
            ? "Choose at least one skill."
            : `${questionCount} multiple-choice questions, about ${plural(questionCount, "minute")}. You can stop and come back.`}
        </p>
      </div>
    </Form>
  );
};
