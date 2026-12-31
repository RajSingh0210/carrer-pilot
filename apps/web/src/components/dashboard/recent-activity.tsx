import Link from "next/link";
import type { Activity } from "@/lib/activity";
import { addDaysTo, formatShortDay } from "@/lib/format";

const describeDay = (date: string, today: string): string => {
  if (date === today) return "Today";
  return date === addDaysTo(today, -1) ? "Yesterday" : formatShortDay(date);
};

export const RecentActivity = ({ activities, today }: { activities: Activity[]; today: string }) => (
  <ul className="grid grid-cols-1">
    {activities.map(({ id, kind, date, title, detail, href }) => (
      <li key={`${kind}-${id}`}>
        <Link href={href} className="group block py-2">
          <span className="block truncate group-hover:underline">{title}</span>
          <span className="block text-[0.8125rem] text-muted-foreground">
            {describeDay(date, today)}, {detail.toLowerCase()}
          </span>
        </Link>
      </li>
    ))}
  </ul>
);
