import type { PracticeResults as Results } from "@careerpilot/shared-types";
import Link from "next/link";
import { PromptText } from "@/components/assessment/prompt-text";
import { ReviewItem } from "@/components/assessment/question-review";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { DIFFICULTY_LABELS } from "@/lib/labels";

const MAX_TOPIC_IN_LINK = 200;

export const PracticeResults = ({ quiz, questions, revise }: Results) => {
  const topics = revise.join(", ").slice(0, MAX_TOPIC_IN_LINK);
  const again = new URLSearchParams({ skill: quiz.skill.slug, ...(topics && { topic: topics }) });
  const ask = new URLSearchParams({ ask: `Help me understand these ${quiz.skill.name} topics, one at a time: ${topics}` });
  return (
    <div className="grid gap-6">
      <PageHeader
        title={`${quiz.skill.name} practice`}
        parent={{ href: "/practice", label: "All practice" }}
        description={`${DIFFICULTY_LABELS[quiz.difficulty]}${quiz.topic && `, on ${quiz.topic}`}`}
      />
      <GlassCard className="flex flex-wrap items-center gap-x-8 gap-y-5">
        {quiz.score !== null && <ProgressRing label="Score" percent={quiz.score} />}
        <div className="grid min-w-0 flex-1 basis-64 gap-2">
          <CardTitle className="text-2xl">{quiz.score === null ? "Not scored" : `${quiz.score} out of 100`}</CardTitle>
          <p className="max-w-prose text-sm text-muted-foreground">
            AI wrote these questions and their answers, and judged written answers against a rubric. Code was read, not run. Treat the score as a guide. Your measured level
            changes only with an assessment.
          </p>
        </div>
      </GlassCard>
      <GlassCard className="grid gap-4">
        <CardTitle>{revise.length > 0 ? "Revise these topics" : "Nothing to revise"}</CardTitle>
        {revise.length > 0 ? (
          <ul className="list-disc pl-5">
            {revise.map((topic) => (
              <li key={topic}>
                <PromptText text={topic} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No question went badly. Try a harder quiz, or measure your level with an assessment.</p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={`/practice?${again}`}>{revise.length > 0 ? "Practise these topics" : "Practise again"}</Link>
          </Button>
          {revise.length > 0 && (
            <Button asChild variant="secondary">
              <Link href={`/mentor?${ask}`}>Ask the mentor</Link>
            </Button>
          )}
        </div>
      </GlassCard>
      <GlassCard>
        <CardTitle className="mb-5">Answers and explanations</CardTitle>
        <div className="grid gap-2.5">
          {questions.map((question) => (
            <ReviewItem key={question.id} question={question} />
          ))}
        </div>
      </GlassCard>
    </div>
  );
};
