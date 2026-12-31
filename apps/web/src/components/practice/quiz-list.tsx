"use client";

import type { PracticeQuizSummary } from "@careerpilot/shared-types";
import Link from "next/link";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { apiFetch } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { DIFFICULTY_LABELS, DIFFICULTY_TONES } from "@/lib/labels";
import { useRefreshingAction } from "@/lib/use-refreshing-action";

const QuizRow = ({ quiz }: { quiz: PracticeQuizSummary }) => {
  const { isBusy, error, run } = useRefreshingAction();
  const isOpen = quiz.status === "IN_PROGRESS";
  return (
    <li className="grid grid-cols-1 gap-2 rounded-md bg-[#0b0c0e] px-4 py-3 transition-colors hover:bg-[#0e1012]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <Link href={`/practice/${quiz.id}`} className="font-medium hover:underline">
            {quiz.skill.name}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {formatDate(quiz.submittedAt ?? quiz.createdAt)}
            {quiz.topic && `, ${quiz.topic}`}
          </p>
        </div>
        <StatusBadge tone={DIFFICULTY_TONES[quiz.difficulty]}>{DIFFICULTY_LABELS[quiz.difficulty]}</StatusBadge>
        {isOpen ? (
          <div className="flex shrink-0 items-center gap-2 text-sm">
            <span className="text-muted-foreground tabular-nums">
              {quiz.answeredCount} of {quiz.questionCount} answered
            </span>
            <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => void run(() => apiFetch(`/practice/${quiz.id}`, { method: "DELETE" }))}>
              Discard
            </Button>
          </div>
        ) : (
          <div className="w-32 shrink-0 text-right text-sm tabular-nums">
            {quiz.score === null ? "Not scored" : `${quiz.score} out of 100`}
            {quiz.score !== null && <ProgressBar value={quiz.score} className="mt-1.5" />}
          </div>
        )}
      </div>
      <FormError message={error?.message} />
    </li>
  );
};

export const QuizList = ({ quizzes }: { quizzes: PracticeQuizSummary[] }) => (
  <ul className="mt-5 grid grid-cols-1 gap-2.5">
    {quizzes.map((quiz) => (
      <QuizRow key={quiz.id} quiz={quiz} />
    ))}
  </ul>
);
