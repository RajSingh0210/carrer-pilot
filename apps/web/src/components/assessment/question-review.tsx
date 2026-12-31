import type { QuestionOutcome, QuestionReview } from "@careerpilot/shared-types";
import { ChevronDown } from "lucide-react";
import { AiMarkdown } from "@/components/ai-markdown";
import { CodeBlock } from "@/components/code-block";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { PromptText } from "./prompt-text";

/** AI model answers can contain whole code blocks. */
const CODE_FENCE = "```";

const OUTCOMES: Record<QuestionOutcome, { label: string; tone: BadgeTone }> = {
  CORRECT: { label: "Correct", tone: "success" },
  INCORRECT: { label: "Incorrect", tone: "danger" },
  UNANSWERED: { label: "Not answered", tone: "warning" },
  AI_GRADED: { label: "Graded by AI", tone: "info" },
  NOT_GRADED: { label: "Not graded", tone: "neutral" },
};

const ConceptList = ({ title, concepts }: { title: string; concepts: string[] }) =>
  concepts.length > 0 && (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
        {concepts.map((concept) => (
          <li key={concept}>
            <PromptText text={concept} />
          </li>
        ))}
      </ul>
    </div>
  );

export const ReviewItem = ({ question }: { question: QuestionReview }) => {
  const outcome = OUTCOMES[question.outcome];
  const optionText = (id: string | null) => question.options?.find((option) => option.id === id)?.text;
  const chosen = optionText(question.answer);
  const correct = optionText(question.correctOptionId);
  return (
    <details className="group rounded-md bg-[#0b0c0e] px-4 transition-colors hover:bg-[#0e1012]">
      <summary className="flex cursor-pointer list-none items-start gap-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge tone={outcome.tone}>
              {outcome.label}
              {question.score !== null && ` (${question.score} out of 100)`}
            </StatusBadge>
            {question.skillName}
          </span>
          <PromptText text={question.prompt} />
        </span>
        <ChevronDown aria-hidden className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t pt-4 pb-5">
        {question.code && <CodeBlock>{question.code}</CodeBlock>}
        {chosen && question.outcome === "INCORRECT" && (
          <p>
            <span className="font-medium">Your answer:</span> <PromptText text={chosen} />
          </p>
        )}
        {correct && (
          <p>
            <span className="font-medium">Correct answer:</span> <PromptText text={correct} />
          </p>
        )}
        {!question.options && question.answer && (
          <div>
            <p className="font-medium">Your answer</p>
            <pre className="mt-1 font-sans whitespace-pre-wrap text-muted-foreground">{question.answer}</pre>
          </div>
        )}
        <ConceptList title="Covered" concepts={question.conceptsMet} />
        <ConceptList title="Missing" concepts={question.conceptsMissed} />
        {question.feedback && (
          <p>
            <span className="font-medium">AI feedback:</span> {question.feedback}
          </p>
        )}
        {question.explanation.includes(CODE_FENCE) ? (
          <AiMarkdown text={question.explanation} className="text-muted-foreground" />
        ) : (
          <p className="max-w-prose text-muted-foreground">
            <PromptText text={question.explanation} />
          </p>
        )}
      </div>
    </details>
  );
};
