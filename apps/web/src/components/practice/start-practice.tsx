"use client";

import { PRACTICE_FORMATS, SKILL_CATEGORIES, type PracticeQuizResponse, type Skill } from "@careerpilot/shared-types";
import { MAX_TOPIC_LENGTH } from "@careerpilot/validation";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { FormField, SelectField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { CATEGORY_LABELS, DIFFICULTY_LABELS, PRACTICE_FORMAT_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";

type StartPracticeProps = { skills: Skill[]; initialSkillId: string; initialTopic: string; isAiConfigured: boolean };

export const StartPractice = ({ skills, initialSkillId, initialTopic, isAiConfigured }: StartPracticeProps) => {
  const router = useRouter();
  const { isBusy, error, run } = useAction();
  const [isOpening, setIsOpening] = useState(false);
  const [skillId, setSkillId] = useState(initialSkillId);
  const [topic, setTopic] = useState(initialTopic);
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [format, setFormat] = useState("MIXED");
  const isWorking = isBusy || isOpening;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { quiz } = await apiFetch<PracticeQuizResponse>("/practice", { method: "POST", body: { skillId, topic, difficulty, format } });
      setIsOpening(true);
      router.push(`/practice/${quiz.id}`);
    });
  };

  return (
    <Form onSubmit={onSubmit} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField id="skill" label="Skill" value={skillId} onChange={(event) => setSkillId(event.target.value)}>
          {SKILL_CATEGORIES.map((category) => (
            <optgroup key={category} label={CATEGORY_LABELS[category]}>
              {skills
                .filter((skill) => skill.category === category)
                .map((skill) => (
                  <option key={skill.id} value={skill.id}>
                    {skill.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </SelectField>
        <FormField id="topic" label="Topic (optional)" placeholder="Such as chunking strategies" maxLength={MAX_TOPIC_LENGTH} value={topic} onChange={(event) => setTopic(event.target.value)} />
        <SelectField id="difficulty" label="Difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField id="format" label="Questions" value={format} onChange={(event) => setFormat(event.target.value)}>
          {PRACTICE_FORMATS.map((value) => (
            <option key={value} value={value}>
              {PRACTICE_FORMAT_LABELS[value]}
            </option>
          ))}
        </SelectField>
      </div>
      <FormError message={error?.message} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!isAiConfigured || isWorking}>
          {isWorking ? "Writing questions…" : "Start practice"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {isAiConfigured ? isWorking && "This can take up to half a minute." : "Practice needs a Groq key. Add GROQ_API_KEY to the .env file and restart the API."}
        </p>
      </div>
    </Form>
  );
};
