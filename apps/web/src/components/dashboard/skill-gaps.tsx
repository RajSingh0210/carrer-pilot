import type { MySkill } from "@careerpilot/shared-types";
import Link from "next/link";
import { LevelBar } from "@/components/level-bar";
import { formatShortDay } from "@/lib/format";
import { CONFIDENCE_LABELS } from "@/lib/labels";

const describeMeasurement = ({ confidence, lastAssessedAt }: MySkill): string =>
  [confidence && CONFIDENCE_LABELS[confidence], lastAssessedAt && `measured ${formatShortDay(lastAssessedAt)}`].filter(Boolean).join(", ");

/** Each gap with how sure the measurement is, and a way to work on it. */
export const SkillGaps = ({ skills }: { skills: MySkill[] }) => (
  <ul>
    {skills.map((skill) => (
      <li key={skill.id} className="grid gap-1 py-2.5">
        <p className="flex items-baseline justify-between gap-4">
          <span>{skill.name}</span>
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {skill.assessedLevel}, needs {skill.requiredLevel}
          </span>
        </p>
        <LevelBar name={skill.name} level={skill.assessedLevel} target={skill.requiredLevel} />
        <p className="flex items-baseline justify-between gap-4 text-[0.8125rem] text-muted-foreground">
          {describeMeasurement(skill)}
          <Link href={`/practice?skill=${skill.slug}`} aria-label={`Practise ${skill.name}`} className="shrink-0 text-highlight hover:underline">
            Practise
          </Link>
        </p>
      </li>
    ))}
  </ul>
);
