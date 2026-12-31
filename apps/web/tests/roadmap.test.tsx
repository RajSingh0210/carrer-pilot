import type { DailyTask, SkillPriority, StudyPlan, StudyPlanPreview, StudyPlanSummary } from "@careerpilot/shared-types";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DayTasks } from "@/components/roadmap/day-tasks";
import { PlanProgress } from "@/components/roadmap/plan-progress";
import { PreferencesForm } from "@/components/roadmap/preferences-form";
import { RebuildForm } from "@/components/roadmap/rebuild-form";
import { RewriteWeek } from "@/components/roadmap/rewrite-week";
import { WeekCard } from "@/components/roadmap/week-card";
import { RoadmapSetup } from "@/components/roadmap/roadmap-setup";
import { findCurrentWeek, formatDay, formatMinutes, listDates } from "@/lib/format";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  // Motion restores the scroll position, which jsdom does not support.
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => vi.useRealTimers());

const bodyOf = (index: number) => JSON.parse(String(fetchMock.mock.calls[index]?.[1]?.body));

const preferences = { studyStyle: "BALANCED", lightWeekday: 0, lightDayMode: "LIGHT", studyNotes: "" } as const;
const priority = (slug: string, values: Partial<SkillPriority> = {}): SkillPriority => ({
  skillId: `id-${slug}`, slug, name: slug.toUpperCase(), category: "AI_ML", level: 25, levelBasis: "ESTIMATED", requiredLevel: 80,
  importance: 5, gap: 55, focus: "NORMAL", plannedMinutes: 600, ...values,
});
const preview: StudyPlanPreview = {
  startDate: "2027-01-01", endDate: "2027-03-31", weekCount: 13, plannedMinutes: 20_000,
  priorities: [priority("rag"), priority("aws", { plannedMinutes: 0 }), priority("react", { gap: 0, plannedMinutes: 0, levelBasis: "MEASURED" })],
};
const summary: StudyPlanSummary = {
  id: "plan-1", version: 1, status: "GENERATING", reason: "First roadmap", startDate: "2027-01-01", endDate: "2027-03-31",
  weekCount: 13, writtenWeekCount: 4, pauseReason: null, createdAt: "2027-01-01T00:00:00Z", activatedAt: null,
};

describe("dates and durations", () => {
  it("formats them without shifting the day", () => {
    expect(formatMinutes(135)).toBe("2 h 15 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatDay("2027-01-01")).toMatch(/Fri.*1 Jan/);
    expect(listDates("2027-02-27", "2027-03-01")).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
  });

  it("finds the current week, also before the start and after the end", () => {
    const weeks = [{ endDate: "2027-01-07" }, { endDate: "2027-01-14" }];
    expect(["2026-12-01", "2027-01-08", "2027-05-01"].map((today) => findCurrentWeek(weeks, today))).toEqual([weeks[0], weeks[1], weeks[1]]);
  });
});

describe("PreferencesForm", () => {
  it("sends the weekday as a number", async () => {
    const user = userEvent.setup();
    render(<PreferencesForm preferences={preferences} submitLabel="Save" onSaved={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText("Easier day each week"), "Wednesday");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(bodyOf(0)).toEqual({ preferences: { ...preferences, lightWeekday: 3 } });
  });
});

describe("RoadmapSetup", () => {
  it("explains each skill's time and warns about unmeasured skills", () => {
    render(<RoadmapSetup preferences={preferences} preview={preview} isAiConfigured />);
    expect(screen.getByText("10 h")).toBeInTheDocument();
    expect(screen.getByText("No time left")).toBeInTheDocument();
    expect(screen.getByText("On target")).toBeInTheDocument();
    expect(screen.getByText(/2 skills have no measured level/)).toBeInTheDocument();
  });

  it("cannot generate without a key and says how to add one", () => {
    render(<RoadmapSetup preferences={preferences} preview={preview} isAiConfigured={false} />);
    expect(screen.getByRole("button", { name: "Create roadmap" })).toBeDisabled();
    expect(screen.getByText(/Add GROQ_API_KEY/)).toBeInTheDocument();
  });
});

describe("PlanProgress", () => {
  it("refreshes while writing and stops when paused", () => {
    vi.useFakeTimers();
    const { rerender } = render(<PlanProgress plan={summary} hasActivePlan={false} />);
    expect(screen.getByRole("progressbar", { name: "Weeks written" })).toHaveAttribute("aria-valuenow", "4");
    act(() => vi.advanceTimersByTime(5_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    rerender(<PlanProgress plan={{ ...summary, status: "PAUSED", pauseReason: "The usage limit was reached." }} hasActivePlan />);
    act(() => vi.advanceTimersByTime(20_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/The usage limit was reached/)).toBeInTheDocument();
  });

  it("asks before discarding", async () => {
    const user = userEvent.setup();
    render(<PlanProgress plan={summary} hasActivePlan={false} />);
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard this roadmap" }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/study-plans/plan-1/discard");
  });
});

describe("DayTasks", () => {
  const task: DailyTask = {
    id: "t", moduleId: null, scheduledFor: "2027-01-01", kind: "CHECKPOINT", estimatedMinutes: 45, title: "Weekly checkpoint",
    objective: "<img src=x onerror=alert(1)>", instructions: "Steps", completionCriteria: "Done", difficulty: null,
    actualSeconds: 0, priority: "HIGH", status: "TODO", completedOn: null, notes: "",
    skills: [{ slug: "rag", name: "RAG", isAssessable: true }, { slug: "git", name: "Git", isAssessable: false }],
  };

  it("shows AI text as plain text and links a checkpoint to its assessment", () => {
    const { container } = render(<DayTasks date="2027-01-01" tasks={[task]} isToday canTrack />);
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Choose this week's assessment" })).toHaveAttribute("href", "/assessment?skills=rag");
  });

  it("says when there is nothing to do or nothing written", () => {
    render(<DayTasks date="2027-01-02" tasks={[]} isToday={false} canTrack />);
    expect(screen.getByText("Rest day")).toBeInTheDocument();
    render(<DayTasks date="2027-01-01" tasks={[{ ...task, kind: "LEARN", objective: "" }]} isToday canTrack />);
    expect(screen.getByText(/aren't written yet/)).toBeInTheDocument();
  });
});

describe("WeekCard", () => {
  const week = { number: 2, startDate: "2027-01-08", endDate: "2027-01-14", milestone: "Search works", plannedMinutes: 600, skillNames: ["RAG"], taskCount: 2, doneTaskCount: 1 };

  it("loads the daily tasks when it is opened", async () => {
    const tasks = [{ id: "a", title: "Embeddings", status: "DONE", scheduledFor: "2027-01-08", estimatedMinutes: 60 }, { id: "b", title: "Ranking", status: "TODO", scheduledFor: "2027-01-09", estimatedMinutes: 45 }];
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ week: { ...week, tasks } }), { status: 200 }));
    render(<WeekCard planId="plan-1" week={week} today="2027-01-10" />);
    expect(fetchMock).not.toHaveBeenCalled();
    const toggle = screen.getByRole("button", { name: "Daily tasks of week 2" });
    await userEvent.setup().click(toggle);
    expect(await screen.findByText("Embeddings")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Done" })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/study-plans/plan-1/weeks/2");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  it("says when the tasks could not be loaded", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Something went wrong." } }), { status: 500 }));
    render(<WeekCard planId="plan-1" week={week} today="2027-01-10" />);
    await userEvent.setup().click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
  });
});

describe("changing a roadmap", () => {
  it("sends only the skills whose focus changed", async () => {
    const user = userEvent.setup();
    const plan: StudyPlan = { ...summary, status: "ACTIVE", targetTitle: "AI Engineer", instructions: "", weeks: [], priorities: preview.priorities };
    render(<RebuildForm plan={plan} isAiConfigured />);
    await user.selectOptions(screen.getByLabelText("RAG"), "More time");
    await user.click(screen.getByRole("button", { name: "Rebuild roadmap" }));
    expect(bodyOf(0)).toMatchObject({ type: "REBUILD", instructions: "", focus: [{ skillId: "id-rag", focus: "MORE" }] });
    expect(router.push).toHaveBeenCalledWith("/roadmap");
  });

  it("shows why a week could not be rewritten and stays on the page", async () => {
    const user = userEvent.setup();
    const error = { code: "PLAN_IN_PROGRESS", message: "A roadmap is already being written." };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error }), { status: 409 }));
    render(<RewriteWeek planId="plan-1" weekNumber={3} />);
    expect(screen.getByRole("button", { name: "Rewrite week 3" })).toBeDisabled();
    await user.type(screen.getByLabelText("What should change?"), "Harder");
    await user.click(screen.getByRole("button", { name: "Rewrite week 3" }));
    expect(await screen.findByText("A roadmap is already being written.")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });
});
