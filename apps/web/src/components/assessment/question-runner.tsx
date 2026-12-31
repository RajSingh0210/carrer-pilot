"use client";

import type { AssessmentQuestion } from "@careerpilot/shared-types";
import { MAX_ANSWER_LENGTH } from "@careerpilot/validation";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CodeBlock } from "@/components/code-block";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-client";
import { plural } from "@/lib/format";
import { QUESTION_TYPE_LABELS } from "@/lib/labels";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { PromptText } from "./prompt-text";
import { useAutosave } from "./use-autosave";

type AnswerInputProps = { question: AssessmentQuestion; answer: string; onChange: (answer: string) => void; onBlur: () => void };

const AnswerInput = ({ question, answer, onChange, onBlur }: AnswerInputProps) => {
  if (!question.options) {
    return (
      <Textarea
        aria-labelledby="question-prompt"
        rows={question.type === "SHORT_ANSWER" ? 8 : 14}
        maxLength={MAX_ANSWER_LENGTH}
        spellCheck={question.type !== "CODING"}
        className={cn(question.type === "CODING" && "font-mono text-sm")}
        value={answer}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    );
  }
  return (
    <div role="radiogroup" aria-labelledby="question-prompt" className="grid gap-3">
      {question.options.map((option) => (
        <label
          key={option.id}
          className="flex cursor-pointer items-start gap-3.5 rounded-md border border-input/70 bg-background/35 p-4 transition duration-200 hover:border-highlight/50 hover:bg-highlight/5 has-checked:border-progress has-checked:bg-primary/20 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/60"
        >
          <input
            type="radio"
            name={question.id}
            className="mt-0.5"
            checked={answer === option.id}
            onChange={() => onChange(option.id)}
          />
          <span className="min-w-0">
            <PromptText text={option.text} />
          </span>
        </label>
      ))}
    </div>
  );
};

const SAVE_LABELS = { saved: "All answers saved", saving: "Saving…", failed: "Not saved" } as const;

type QuestionRunnerProps = {
  /** API path of the assessment or quiz. It takes `/answers` and `/submit`. */
  path: string;
  noun: "assessment" | "quiz";
  questions: AssessmentQuestion[];
  savedAnswers: Record<string, string>;
};

export const QuestionRunner = ({ path, noun, questions, savedAnswers }: QuestionRunnerProps) => {
  const router = useRouter();
  const [answers, setAnswers] = useState(savedAnswers);
  const [position, setPosition] = useState(() => {
    const firstOpen = questions.findIndex((question) => !savedAnswers[question.id]);
    return firstOpen === -1 ? questions.length : firstOpen;
  });
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const autosave = useAutosave(path);
  const submission = useAction();

  const question = questions[position];
  const unanswered = questions.flatMap((item, index) => (answers[item.id] ? [] : [index]));
  const isSubmitting = submission.isBusy || isLoadingResults;

  const change = (questionId: string, answer: string, isFinal: boolean) => {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
    autosave.record(questionId, answer);
    if (isFinal) void autosave.flush();
  };

  const goTo = (next: number) => {
    void autosave.flush();
    setPosition(next);
  };

  const submit = async (skipWritten: boolean) => {
    if (!(await autosave.flush())) return;
    await submission.run(async () => {
      await apiFetch(`${path}/submit`, { method: "POST", body: { skipWritten } });
      setIsLoadingResults(true);
      // The same page now renders the results.
      router.refresh();
    });
  };

  return (
    <div className="grid gap-6">
      <div className="glass grid gap-4 rounded-lg p-4 sm:px-5">
        <div className="flex justify-between gap-4 text-sm">
          <p className="font-medium">{question ? `Question ${position + 1} of ${questions.length}` : "Review"}</p>
          <p role="status" className="text-muted-foreground">
            {SAVE_LABELS[autosave.state.status]}
          </p>
        </div>
        <ProgressBar label="Questions answered" value={questions.length - unanswered.length} max={questions.length} />
      </div>
      <FormError message={autosave.state.message ? `${autosave.state.message} Your answers stay on this page until they are saved.` : undefined} />

      {question ? (
        <GlassCard key={question.id} className="grid animate-rise gap-7 rounded-xl sm:p-8">
          <div className="grid gap-4">
            <p className="flex flex-wrap gap-2">
              <StatusBadge tone="info">{question.skillName}</StatusBadge>
              <StatusBadge>{QUESTION_TYPE_LABELS[question.type]}</StatusBadge>
            </p>
            <h1 id="question-prompt" className="max-w-prose text-xl leading-snug font-medium sm:text-2xl">
              <PromptText text={question.prompt} />
            </h1>
            {question.code && <CodeBlock>{question.code}</CodeBlock>}
          </div>
          <AnswerInput
            key={question.id}
            question={question}
            answer={answers[question.id] ?? ""}
            onChange={(answer) => change(question.id, answer, question.options !== null)}
            onBlur={() => void autosave.flush()}
          />
          <div className="flex items-center justify-between gap-3">
            <Button variant="ghost" disabled={position === 0} onClick={() => goTo(position - 1)}>
              Back
            </Button>
            <Button variant={answers[question.id] ? "default" : "secondary"} onClick={() => goTo(position + 1)}>
              {answers[question.id] ? "Next" : "I don't know, skip"}
            </Button>
          </div>
        </GlassCard>
      ) : (
        <GlassCard className="grid gap-6">
          <div>
            <h1 className="text-2xl font-semibold">Ready to submit?</h1>
            <p className="mt-2 text-muted-foreground">
              {unanswered.length === 0
                ? "You answered every question."
                : `${plural(unanswered.length, "question")} without an answer will count as not known.`}{" "}
              You can&apos;t change answers after submitting.
            </p>
          </div>
          {unanswered.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {unanswered.map((index) => (
                <Button key={index} variant="secondary" size="sm" aria-label={`Go to question ${index + 1}`} onClick={() => goTo(index)}>
                  {index + 1}
                </Button>
              ))}
            </div>
          )}
          <FormError message={submission.error?.message} />
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={isSubmitting} onClick={() => void submit(false)}>
              {isSubmitting ? "Grading…" : `Submit ${noun}`}
            </Button>
            {submission.error?.code.startsWith("AI_") && (
              <Button variant="secondary" disabled={isSubmitting} onClick={() => void submit(true)}>
                Submit without grading written answers
              </Button>
            )}
            <Button variant="ghost" disabled={isSubmitting} onClick={() => goTo(questions.length - 1)}>
              Back to questions
            </Button>
          </div>
        </GlassCard>
      )}
    </div>
  );
};
