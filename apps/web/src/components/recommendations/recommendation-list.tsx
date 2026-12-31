"use client";

import type { Recommendation, TaskChange } from "@careerpilot/shared-types";
import Link from "next/link";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { CardTitle } from "@/components/ui/glass-card";
import { apiFetch } from "@/lib/api-client";
import { formatDay, formatMinutes, plural } from "@/lib/format";
import { useRefreshingAction } from "@/lib/use-refreshing-action";

const describeChange = ({ type, title, date, fromDate, minutes }: TaskChange): string => {
  switch (type) {
    case "ADD":
      return `Add "${title}" on ${formatDay(date)} (${formatMinutes(minutes)})`;
    case "MOVE":
      return `Move "${title}" from ${formatDay(fromDate ?? date)} to ${formatDay(date)} (${formatMinutes(minutes)})`;
    case "SHORTEN":
      return `Shorten "${title}" on ${formatDay(date)} to ${formatMinutes(minutes)}`;
    case "SKIP":
      return `Skip "${title}" on ${formatDay(date)}`;
  }
};

/** Where to go when there is nothing to apply. */
const linkFor = ({ kind, skills }: Recommendation): { href: string; label: string } => {
  const slugs = skills.map((skill) => skill.slug).join();
  if (kind === "REINFORCE") return { href: `/practice?skill=${slugs}`, label: "Practise now" };
  if (kind === "MEASURE") return { href: `/assessment?skills=${slugs}`, label: "Choose assessment" };
  return { href: "/roadmap/revise", label: "Review rebuild options" };
};

const CHANGES_SHOWN = 4;

const ChangeList = ({ changes }: { changes: TaskChange[] }) => (
  <ul className="mt-1 list-disc pl-5 text-sm">
    {changes.map((change) => (
      <li key={describeChange(change)}>{describeChange(change)}</li>
    ))}
  </ul>
);

const RecommendationItem = ({ recommendation }: { recommendation: Recommendation }) => {
  const { id, title, reason, evidence, changes } = recommendation;
  const { isBusy, error, run } = useRefreshingAction();
  const decide = (action: "apply" | "dismiss") => void run(() => apiFetch(`/recommendations/${id}/${action}`, { method: "POST" }));
  const link = linkFor(recommendation);

  return (
    <article className="grid content-start gap-3">
      <h3 className="text-[1.3125rem] leading-snug font-light text-pretty">{title}</h3>
      <p className="max-w-prose text-[#c5c7cb]">{reason}</p>
      <ul aria-label="Why" className="list-disc pl-5 text-sm text-muted-foreground">
        {evidence.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {changes.length > 0 && (
        <div className="border-l pl-4">
          <h4>What will change in your roadmap</h4>
          <ChangeList changes={changes.slice(0, CHANGES_SHOWN)} />
          {changes.length > CHANGES_SHOWN && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-medium underline">See {plural(changes.length - CHANGES_SHOWN, "more change")}</summary>
              <ChangeList changes={changes.slice(CHANGES_SHOWN)} />
            </details>
          )}
        </div>
      )}
      <FormError message={error?.message} />
      <div className="flex flex-wrap gap-3">
        {changes.length > 0 ? (
          <Button variant="secondary" disabled={isBusy} onClick={() => decide("apply")}>
            Change my roadmap
          </Button>
        ) : (
          <Button asChild variant="secondary">
            <Link href={link.href}>{link.label}</Link>
          </Button>
        )}
        <Button variant="ghost" disabled={isBusy} onClick={() => decide("dismiss")}>
          Dismiss
        </Button>
      </div>
    </article>
  );
};

/** The most useful suggestion. The others wait behind it, so that there is one decision at a time. */
export const RecommendationList = ({ recommendations }: { recommendations: Recommendation[] }) => {
  const [first, ...others] = recommendations;
  if (!first) return null;
  return (
    <div className="grid content-start gap-3.5">
      <CardTitle>{first.changes.length > 0 ? "One change to consider" : "One thing to consider"}</CardTitle>
      <RecommendationItem key={first.id} recommendation={first} />
      {others.length > 0 && (
        <details className="mt-1">
          <summary className="w-fit cursor-pointer py-2 text-sm text-muted-foreground hover:text-foreground">See {plural(others.length, "more suggestion")}</summary>
          <div className="mt-3 grid gap-8 border-t pt-6">
            {others.map((recommendation) => (
              <RecommendationItem key={recommendation.id} recommendation={recommendation} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
