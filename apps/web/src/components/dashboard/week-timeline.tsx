"use client";

import type { DailyTask, StudyWeekResponse, StudyWeekSummary } from "@careerpilot/shared-types";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";
import { listDates } from "@/lib/format";
import { groupWork, WEEK_STATUS, weekStatus, type WeekStatus, type WorkRun, type WorkState } from "@/lib/roadmap";
import { cn } from "@/lib/utils";

const SEGMENTS: Record<WeekStatus, string> = { COMPLETED: "bg-progress", ACTIVE: "bg-lamp", ENDED: "bg-progress/45", UPCOMING: "bg-[#33373d]" };
const DOTS: Record<WorkState, string> = {
  Done: "bg-progress", Skipped: "bg-muted-foreground", Unfinished: "bg-destructive", "In progress": "bg-lamp", Today: "bg-lamp", "Coming up": "bg-muted-foreground",
};

const dayLabel = (date: string): string => {
  const day = new Date(date);
  return `${day.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })} ${day.getUTCDate()}`;
};

const WorkPill = ({ run: { title, firstDay, lastDay, row, state } }: { run: WorkRun }) => {
  const hasRoom = lastDay > firstDay;
  return (
    <li
      title={title}
      className="mr-2 flex min-h-12 min-w-0 items-center justify-between gap-2.5 rounded-3xl border border-[#34383e] bg-linear-to-b from-[#2b2e33] to-[#1d1f23] py-1.5 pr-1.5 pl-4 text-sm"
      style={{ gridColumn: `${firstDay + 1} / ${lastDay + 2}`, gridRow: row + 1 }}
    >
      <span className="line-clamp-2 min-w-0 leading-tight break-words">{title}</span>
      <span className={cn("flex shrink-0 items-center gap-2 text-[0.8125rem]", hasRoom ? "rounded-full bg-[#3a3d43] px-3 py-1" : "pr-2")}>
        <span aria-hidden className={cn("size-1.5 rounded-full", DOTS[state])} />
        <span className={cn(!hasRoom && "sr-only")}>{state}</span>
      </span>
    </li>
  );
};

type WeekTimelineProps = {
  planId: string;
  weeks: StudyWeekSummary[];
  today: string;
  /** The week to open with, and its tasks. The others are loaded when chosen. */
  openWeek: number;
  openTasks: DailyTask[];
  moduleTitles: Record<string, string>;
};

type Loaded = { week: number; tasks: DailyTask[] } | { week: number; error: string };

/** The roadmap one week at a time, with the work laid out over the days. */
export const WeekTimeline = ({ planId, weeks, today, openWeek, openTasks, moduleTitles }: WeekTimelineProps) => {
  const [selected, setSelected] = useState(openWeek);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  // The weeks are new after every refresh of the page, so a changed roadmap is loaded again.
  useEffect(() => {
    if (selected === openWeek) return;
    let isCurrent = true;
    apiFetch<StudyWeekResponse>(`/study-plans/${planId}/weeks/${selected}`)
      .then(({ week }) => isCurrent && setLoaded({ week: selected, tasks: week.tasks }))
      .catch((cause: unknown) => isCurrent && setLoaded({ week: selected, error: cause instanceof ApiError ? cause.message : "This week could not be shown." }));
    return () => {
      isCurrent = false;
    };
  }, [planId, selected, openWeek, weeks, attempt]);

  const week = weeks.find(({ number }) => number === selected);
  if (!week) return null;
  const shown: Loaded | null = selected === openWeek ? { week: openWeek, tasks: openTasks } : loaded?.week === selected ? loaded : null;
  const runs = shown && "tasks" in shown ? groupWork(shown.tasks, moduleTitles, week.startDate, today) : null;
  const dates = listDates(week.startDate, week.endDate);
  const columns = { gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))` };
  const retry = () => {
    setLoaded(null);
    setAttempt((count) => count + 1);
  };

  return (
    <section aria-labelledby="roadmap-week" className="glass min-w-0 rounded-lg px-4 py-6 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <h2 id="roadmap-week" className="text-xl font-normal">
            Week {week.number} of {weeks.length}
          </h2>
          <p aria-live="polite" className="mt-1 text-sm text-pretty text-muted-foreground">
            {week.milestone ? `Goal: ${week.milestone}` : "This week has no goal yet."}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={`/roadmap/${planId}?week=${week.number}`} className="mr-3 py-2 text-sm underline decoration-input hover:decoration-foreground">
            Open week {week.number}
          </Link>
          <Button variant="ghost" size="icon" aria-label="Previous week" disabled={selected <= 1} onClick={() => setSelected(selected - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Next week" disabled={selected >= weeks.length} onClick={() => setSelected(selected + 1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>
      <div role="group" aria-label="Weeks of your roadmap" className="mt-3 flex overflow-x-auto [scrollbar-width:none]">
        {weeks.map((item) => {
          const status = weekStatus(item, today);
          return (
            <button
              key={item.number}
              type="button"
              aria-pressed={item.number === selected}
              aria-label={`Week ${item.number}, ${WEEK_STATUS[status].label.toLowerCase()}`}
              onClick={() => setSelected(item.number)}
              className="group h-8 min-w-6 flex-1 cursor-pointer rounded-sm px-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:ring-inset"
            >
              <span className={cn("block h-[3px] rounded-full transition-[height] duration-200 group-hover:h-[7px]", SEGMENTS[status], item.number === selected && "h-[7px]")} />
            </button>
          );
        })}
      </div>
      {shown && "error" in shown ? (
        <div className="mt-4 grid justify-items-start gap-3">
          <FormError message={shown.error} />
          <Button variant="secondary" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="region" aria-label={`Work in week ${week.number}`} aria-busy={runs === null} tabIndex={0} className="mt-2 overflow-x-auto rounded-md outline-none [scrollbar-width:thin] focus-visible:ring-[3px] focus-visible:ring-ring/60">
          <div className="min-w-205">
            <div className="grid text-[0.8125rem] text-muted-foreground" style={columns}>
              {dates.map((date) => (
                <span key={date} className={cn(date === today && "text-lamp")}>
                  {date === today ? "Today" : dayLabel(date)}
                </span>
              ))}
            </div>
            <div className="relative mt-3">
              <div aria-hidden className="absolute inset-0 grid" style={columns}>
                {dates.map((date) => (
                  <span key={date} className="border-l border-secondary" />
                ))}
              </div>
              {runs && runs.length > 0 ? (
                <ul key={selected} className="relative grid min-h-32 animate-page auto-rows-min gap-y-2.5 py-3" style={columns}>
                  {runs.map((run) => (
                    <WorkPill key={run.key} run={run} />
                  ))}
                </ul>
              ) : (
                <p className="relative min-h-32 px-4 py-6 text-sm text-muted-foreground">{runs ? "No tasks this week." : "Loading the week…"}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
