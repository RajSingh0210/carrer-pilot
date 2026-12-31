import type { DailyTask, StudySession } from "@careerpilot/shared-types";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImprovementChart } from "@/components/charts/improvement-chart";
import { StudyCalendar } from "@/components/charts/study-calendar";
import { TrendChart } from "@/components/charts/trend-chart";
import { ActiveTimer } from "@/components/tracking/active-timer";
import { CheckinForm } from "@/components/tracking/checkin-form";
import { TaskBoard } from "@/components/tracking/task-board";
import { TaskItem } from "@/components/tracking/task-item";
import { TimeZoneSync } from "@/components/tracking/time-zone-sync";
import { formatClock, formatStudyTime, toPercent } from "@/lib/format";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.useRealTimers());

const callOf = (index: number) => {
  const [path, init] = fetchMock.mock.calls[index] ?? [];
  return { path, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};

const task: DailyTask = {
  id: "t1", moduleId: null, scheduledFor: "2027-01-04", kind: "LEARN", estimatedMinutes: 90, actualSeconds: 1500, title: "Vector search",
  objective: "Explain it", instructions: "Read", completionCriteria: "Explained", difficulty: "HARD", priority: "HIGH", status: "TODO",
  completedOn: null, notes: "", skills: [{ slug: "rag", name: "RAG", isAssessable: true }],
};
const session: StudySession = { id: "s1", status: "RUNNING", task: { id: "t1", title: "Vector search" }, studyDate: "2027-01-04", activeSeconds: 65 };

describe("durations", () => {
  it("formats clocks, study time and percentages", () => {
    expect(formatClock(3909)).toBe("1:05:09");
    expect([0, 30, 3900].map(formatStudyTime)).toEqual(["0 min", "under 1 min", "1 h 5 min"]);
    expect([toPercent(1, 3), toPercent(5, 2), toPercent(1, 0)]).toEqual([33, 100, 0]);
  });
});

describe("TaskItem", () => {
  it("shows time and priority, and marks the task done", async () => {
    render(<TaskItem task={task} isOpen canTrack />);
    expect(screen.getByText("25 min of 1 h 30 min")).toBeInTheDocument();
    expect(screen.getByText("High priority, covers RAG")).toBeInTheDocument();
    expect(screen.getByText("Hard")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("checkbox", { name: "Done: Vector search" }));
    expect(callOf(0)).toEqual({ path: "/api/v1/tasks/t1/status", method: "PATCH", body: { status: "DONE" } });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("explains a refused timer", async () => {
    const error = { code: "SESSION_OPEN", message: "A study timer is already open." };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error }), { status: 409 }));
    render(<TaskItem task={task} isOpen canTrack />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Start timer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already open");
  });

  it("is read-only in an older roadmap", () => {
    render(<TaskItem task={{ ...task, notes: "Mine" }} isOpen canTrack={false} />);
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Your notes: Mine")).toBeInTheDocument();
  });

  it("saves notes only after a change", async () => {
    const user = userEvent.setup();
    render(<TaskItem task={task} isOpen canTrack />);
    expect(screen.queryByRole("button", { name: "Save notes" })).toBeNull();
    await user.type(screen.getByLabelText("Your notes"), "Try pgvector");
    await user.click(screen.getByRole("button", { name: "Save notes" }));
    expect(callOf(0)).toMatchObject({ method: "PUT", body: { notes: "Try pgvector" } });
  });
});

describe("ActiveTimer", () => {
  it("counts on from the server's time while running, and stands still when paused", () => {
    vi.useFakeTimers();
    const { unmount } = render(<ActiveTimer session={session} />);
    expect(screen.getByRole("timer")).toHaveTextContent("0:01:05");
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("timer")).toHaveTextContent("0:01:10");
    unmount();
    render(<ActiveTimer session={{ ...session, status: "PAUSED" }} />);
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("timer")).toHaveTextContent("0:01:05");
    expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();
  });

  it("asks how long you studied when the timer was forgotten", async () => {
    const user = userEvent.setup();
    render(<ActiveTimer session={{ ...session, status: "PAUSED", activeSeconds: 36_000 }} />);
    await user.click(screen.getByRole("button", { name: "Stop and save" }));
    expect(fetchMock).not.toHaveBeenCalled();
    const input = screen.getByLabelText(/ran for 10 h/);
    await user.type(input, "700");
    expect(screen.getByRole("button", { name: "Save time" })).toBeDisabled();
    await user.clear(input);
    await user.type(input, "90");
    await user.click(screen.getByRole("button", { name: "Save time" }));
    expect(callOf(0)).toEqual({ path: "/api/v1/study-sessions/s1/stop", method: "POST", body: { activeSeconds: 5400 } });
  });

  it("asks before discarding", async () => {
    const user = userEvent.setup();
    render(<ActiveTimer session={session} />);
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard this time?" }));
    expect(callOf(0)).toMatchObject({ path: "/api/v1/study-sessions/s1", method: "DELETE" });
  });
});

describe("CheckinForm", () => {
  it("drafts the finished tasks and needs the other answers", async () => {
    const user = userEvent.setup();
    render(<CheckinForm checkin={null} finishedTitles={["Vector search"]} />);
    expect(screen.getByLabelText("What did you complete?")).toHaveValue("Vector search");
    await user.click(screen.getByRole("button", { name: "Save check-in" }));
    expect(await screen.findByText("Choose how confident you are")).toBeInTheDocument();
    expect(screen.getByText(/Write what you studied/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("What did you study today?"), "Embeddings");
    await user.selectOptions(screen.getByLabelText(/How confident/), "Mostly");
    await user.click(screen.getByLabelText("I need to revise this"));
    await user.click(screen.getByRole("button", { name: "Save check-in" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(callOf(0).body).toEqual({ studied: "Embeddings", completed: "Vector search", difficult: "", confidence: 4, needsRevision: true });
  });
});

describe("TaskBoard", () => {
  it("filters by type and difficulty, and clears the filters", async () => {
    const user = userEvent.setup();
    render(<TaskBoard today="2027-01-04" tasks={[task, { ...task, id: "t2", kind: "PROJECT", difficulty: "EASY", title: "Build a chatbot" }]} />);
    expect(screen.getByRole("status")).toHaveTextContent("2 tasks");
    await user.selectOptions(screen.getByLabelText("Filter by type"), "Build");
    expect(screen.queryByText("Vector search")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2 tasks");
    await user.selectOptions(screen.getByLabelText("Filter by difficulty"), "Hard");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });
});

describe("charts", () => {
  // Recharts measures its box, and boxes have no size here. The table holds every value.
  beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));
  const readTable = () => within(screen.getByRole("table", { hidden: true })).getAllByRole("row", { hidden: true }).map((row) => [...row.children].map((cell) => cell.textContent));

  it("gives every value of a trend in a table", () => {
    const points = [{ label: "1 Jan", value: null, display: "Not recorded" }, { label: "2 Jan", value: 5, display: "5 h" }];
    render(<TrendChart title="Study time" kind="bars" points={points} max={10} formatTick={String} valueHeading="Studied" />);
    expect(readTable()).toEqual([["Date", "Studied"], ["1 Jan", "Not recorded"], ["2 Jan", "5 h"]]);
  });

  it("puts the first and latest score of a skill side by side", () => {
    render(<ImprovementChart skills={[{ name: "RAG", first: 20, latest: 55 }, { name: "SQL", first: 60, latest: 50 }]} />);
    expect(readTable()).toEqual([["Skill", "First", "Latest", "Change"], ["RAG", "20", "55", "Up 35"], ["SQL", "60", "50", "Down 10"]]);
  });

  it("counts a day with only a finished task as active", () => {
    const days = [{ date: "2027-01-04", seconds: 3600, tasksDone: 1, completion: 1 }, { date: "2027-01-05", seconds: 0, tasksDone: 1, completion: 2 }, { date: "2027-01-06", seconds: 0, tasksDone: 0, completion: 2 }];
    render(<StudyCalendar days={days} streakDays={0} />);
    expect(screen.getByText(/Active on 2 of the last 3 days/)).toBeInTheDocument();
    expect(readTable()[1]).toEqual(["4 Jan", "1 h", "1"]);
  });
});

describe("TimeZoneSync", () => {
  it("saves the browser's zone only when it differs", async () => {
    const current = Intl.DateTimeFormat().resolvedOptions().timeZone;
    render(<TimeZoneSync timeZone={current} />);
    expect(fetchMock).not.toHaveBeenCalled();
    render(<TimeZoneSync timeZone="Etc/GMT+12" />);
    await vi.waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(callOf(0)).toEqual({ path: "/api/v1/auth/me", method: "PATCH", body: { timeZone: current } });
  });
});
