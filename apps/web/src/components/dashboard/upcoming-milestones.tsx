import type { StudyWeekSummary } from "@careerpilot/shared-types";
import Link from "next/link";
import { formatShortDay } from "@/lib/format";

type UpcomingMilestonesProps = { planId: string; weeks: StudyWeekSummary[]; today: string };

export const UpcomingMilestones = ({ planId, weeks, today }: UpcomingMilestonesProps) => (
  <ol className="grid gap-x-14 gap-y-1 md:grid-cols-3">
    {weeks.map(({ number, startDate, endDate, milestone }) => (
      <li key={number} className="py-2">
        <Link href={`/roadmap/${planId}?week=${number}`} className="group block">
          <span className="block text-pretty group-hover:underline">{milestone}</span>
          <span className="block text-[0.8125rem] text-muted-foreground">
            {startDate <= today ? "This week" : `Week ${number}`}, by {formatShortDay(endDate)}
          </span>
        </Link>
      </li>
    ))}
  </ol>
);
