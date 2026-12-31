import type { AssessmentResultsResponse, SkillResult } from "@careerpilot/shared-types";
import { LevelBar } from "@/components/level-bar";
import { PageHeader } from "@/components/page-header";
import { CardTitle, GlassCard } from "@/components/ui/glass-card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate, plural } from "@/lib/format";
import { CONFIDENCE_LABELS } from "@/lib/labels";
import { ReviewItem } from "./question-review";

const describeGap = ({ gap, requiredLevel }: SkillResult): string => {
  if (gap === null) return "Not needed for your target role";
  return gap === 0 ? `Meets the target of ${requiredLevel}` : `${gap} below the target of ${requiredLevel}`;
};

const SkillRow = ({ result }: { result: SkillResult }) => (
  <li className="grid content-start gap-2 border-t py-4">
    <div className="flex items-baseline justify-between gap-4">
      <h3 className="flex flex-wrap items-center gap-2 font-medium">
        {result.name}
        {result.gap !== null && <StatusBadge tone={result.gap === 0 ? "success" : "warning"}>{result.gap === 0 ? "On target" : "Gap"}</StatusBadge>}
      </h3>
      <p className="text-lg font-semibold tabular-nums">{result.score}</p>
    </div>
    <LevelBar name={result.name} level={result.score} target={result.requiredLevel} />
    <p className="flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground">
      <span>
        {describeGap(result)}
        {result.previousScore !== null && `, previously ${result.previousScore}`}
      </span>
      <span>{CONFIDENCE_LABELS[result.confidence]}</span>
    </p>
  </li>
);

const Summary = ({ averageScore, skills }: { averageScore: number | null; skills: SkillResult[] }) => {
  const needed = skills.filter((skill) => skill.gap !== null);
  const onTarget = needed.filter((skill) => skill.gap === 0).length;
  const [widest] = needed;
  return (
    <GlassCard className="flex flex-wrap items-center gap-x-8 gap-y-5 sm:p-8">
      {averageScore !== null && (
        <ProgressRing label="Average score" percent={averageScore}>
          <span className="block text-2xl font-semibold tabular-nums">{averageScore}</span>
          <span className="text-xs text-muted-foreground">average</span>
        </ProgressRing>
      )}
      <div className="min-w-0 flex-1 basis-64">
        <CardTitle className="text-xl">
          {needed.length > 0 ? `${onTarget} of ${plural(needed.length, "skill")} on target` : `${plural(skills.length, "skill")} measured`}
        </CardTitle>
        <p className="mt-1.5 max-w-prose text-muted-foreground">
          {widest?.gap ? `Your largest gap is ${widest.name}, ${widest.gap} below what your target role needs.` : "No measured skill is below what your target role needs."}
        </p>
      </div>
    </GlassCard>
  );
};

export const AssessmentResults = ({ assessment, skills, questions }: AssessmentResultsResponse) => {
  // Largest gap first. Skills the role does not need come last.
  const sorted = [...skills].sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1));
  return (
    <div className="stagger grid gap-6">
      <PageHeader
        title="Assessment results"
        parent={{ href: "/assessment", label: "All assessments" }}
        description={assessment.submittedAt && `Submitted ${formatDate(assessment.submittedAt)}`}
      />
      <Summary averageScore={assessment.averageScore} skills={sorted} />
      <GlassCard>
        <CardTitle>Skill gaps</CardTitle>
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">
          The coloured bar is your level, and the upright mark is what your target role needs. Three questions give a rough reading, which is why
          confidence is shown.
        </p>
        <ul className="mt-3 grid gap-x-10 md:grid-cols-2">
          {sorted.map((result) => (
            <SkillRow key={result.skillId} result={result} />
          ))}
        </ul>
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
