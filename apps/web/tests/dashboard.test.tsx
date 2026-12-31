import type { AssessmentSummary, CareerProfile, DailyTask, MySkill, PracticeQuizSummary, ProgressDashboard, Recommendation, StudyModule, StudyWeekSummary, TodayResponse } from "@careerpilot/shared-types";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DailyQuote } from "@/components/dashboard/daily-quote";
import { SkillGaps } from "@/components/dashboard/skill-gaps";
import { GoalCard, WeekCard } from "@/components/dashboard/progress-cards";
import { TodayHeader } from "@/components/dashboard/today-header";
import { WeekTimeline } from "@/components/dashboard/week-timeline";
import { RecommendationList } from "@/components/recommendations/recommendation-list";
import { listActivity } from "@/lib/activity";
import { addDaysTo } from "@/lib/format";
import { groupWork, listPhases } from "@/lib/roadmap";
import { headlineFor, partOfDay, startHeadline } from "@/lib/today";
import { QUOTES, quoteFor } from "@/lib/daily-quote";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const task = (over: Partial<DailyTask>): DailyTask => ({
  id: "t1", moduleId: null, scheduledFor: "2027-01-04", kind: "LEARN", estimatedMinutes: 90, actualSeconds: 0, title: "Vector search", objective: "", instructions: "",
  completionCriteria: "", difficulty: null, priority: "HIGH", status: "TODO", completedOn: null, notes: "", skills: [], ...over,
});
const day = (over: Partial<TodayResponse>): TodayResponse => ({ today: "2027-01-04", hasPlan: true, tasks: [], overdueCount: 0, checkin: null, ...over });
const next = { title: "Measure your skills", text: "No levels yet.", href: "/assessment", action: "Choose skills" };

describe("TodayHeader", () => {
  const show = (response: TodayResponse, hasTimer = false) =>
    render(<TodayHeader greeting="Monday morning, Asha" day={response} next={next} hasTimer={hasTimer} />);

  it("leads with the first unfinished task and its timer", () => {
    show(day({ tasks: [task({ status: "DONE", title: "Done" }), task({ id: "t2" }), task({ id: "t3", title: "Later" })] }));
    expect(screen.getByRole("heading")).toHaveTextContent("About three hours left today");
    expect(screen.getByText("Next is Vector search, 1 h 30 min.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start timer" })).toBeInTheDocument();
  });

  it("offers no second timer while one is open", () => {
    show(day({ tasks: [task({})] }), true);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("asks for a check-in after the last task, once", () => {
    const tasks = [task({ status: "DONE" })];
    const { unmount } = show(day({ tasks }));
    expect(screen.getByRole("link", { name: "Write today's check-in" })).toHaveAttribute("href", "/tasks#check-in");
    unmount();
    show(day({ tasks, checkin: { date: "2027-01-04", studied: "a", completed: "", difficult: "", confidence: 3, needsRevision: false } }));
    expect(screen.getByRole("link", { name: "Change today's check-in" })).toBeInTheDocument();
    expect(screen.getByText(/See you tomorrow/)).toBeInTheDocument();
  });

  it("shows the next step when there is no roadmap", () => {
    show(day({ hasPlan: false }));
    expect(screen.getByRole("link", { name: "Choose skills" })).toHaveAttribute("href", "/assessment");
  });
});

const week = (number: number, startDate: string, over: Partial<StudyWeekSummary> = {}): StudyWeekSummary => ({
  number, startDate, endDate: addDaysTo(startDate, 6), milestone: `Milestone ${number}`, plannedMinutes: 600, skillNames: [], taskCount: 10, doneTaskCount: 0, ...over,
});

describe("GoalCard", () => {
  const profile = { targetTitle: "AI Engineer", targetSalary: 1_500_000, startDate: "2027-01-04", durationDays: 90 } as CareerProfile;
  const card = (today: string) => <GoalCard profile={profile} plan={null} completion={0} today={today} />;

  it("shows the goal, the deadline and the time left, before, during and after the plan", () => {
    const { rerender } = render(card("2027-01-01"));
    expect(screen.getByRole("heading")).toHaveTextContent("AI Engineer");
    expect(screen.getByText("₹15 LPA, by 3 Apr")).toBeInTheDocument();
    expect(screen.getByText("Starts Mon, 4 Jan")).toBeInTheDocument();
    rerender(card("2027-01-12"));
    expect(screen.getByText("82 days to go")).toBeInTheDocument();
    rerender(card("2027-04-03"));
    expect(screen.getByText("1 day to go")).toBeInTheDocument();
    rerender(card("2027-04-04"));
    expect(screen.getByText("The time is up")).toBeInTheDocument();
  });
});

describe("WeekCard", () => {
  it("shows Monday to Sunday with the measured time of each day", () => {
    const progress = { weekSeconds: 9_000, weekPlannedToDateMinutes: 360 } as ProgressDashboard;
    const days = [{ date: "2027-01-03", seconds: 60 }, { date: "2027-01-04", seconds: 5_400 }, { date: "2027-01-06", seconds: 3_600 }].map((entry) => ({ ...entry, tasksDone: 0, completion: null }));
    render(<WeekCard progress={progress} days={days} today="2027-01-06" />);
    expect(screen.getByText("2 h 30 min of 6 h planned so far")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "1h 30mMon", "Tueno study time", "1hWed", "Thuno study time", "Frino study time", "Satno study time", "Sunno study time",
    ]);
  });
});

describe("WeekTimeline", () => {
  const weeks = [week(1, "2027-01-04", { doneTaskCount: 10 }), week(2, "2027-01-11", { doneTaskCount: 9 }), week(3, "2027-01-18"), week(4, "2027-01-25")];
  const show = () =>
    render(<WeekTimeline planId="p1" weeks={weeks} today="2027-01-20" openWeek={3} openTasks={[task({ moduleId: "m1", scheduledFor: "2027-01-20" })]} moduleTitles={{ m1: "Retrieval" }} />);
  afterEach(() => vi.unstubAllGlobals());

  it("marks each week's state, opens at this week and loads the week you choose", async () => {
    const fetched = vi.fn(async () => Response.json({ week: { ...weeks[3], tasks: [task({ title: "Mock interview", scheduledFor: "2027-01-25" })] } }));
    vi.stubGlobal("fetch", fetched);
    show();
    expect(screen.getAllByRole("button", { name: /^Week/ }).map((button) => button.getAttribute("aria-label"))).toEqual(["Week 1, completed", "Week 2, ended", "Week 3, this week", "Week 4, upcoming"]);
    expect(screen.getByText("Goal: Milestone 3")).toBeInTheDocument();
    expect(screen.getByText("Retrieval")).toBeInTheDocument();
    expect(fetched).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Mock interview")).toBeInTheDocument();
    expect(fetched).toHaveBeenCalledWith("/api/v1/study-plans/p1/weeks/4", expect.anything());
    expect(screen.getByRole("link", { name: "Open week 4" })).toHaveAttribute("href", "/roadmap/p1?week=4");
    expect(screen.getByRole("button", { name: "Next week" })).toBeDisabled();
  });

  it("offers another try when a week cannot be loaded", async () => {
    const fetched = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockImplementation(async () => Response.json({ week: { ...weeks[1], tasks: [] } }));
    vi.stubGlobal("fetch", fetched);
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Week 2/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach CareerPilot");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No tasks this week.")).toBeInTheDocument();
  });
});

describe("groupWork", () => {
  const on = (id: string, day: number, over: Partial<DailyTask> = {}) => task({ id, moduleId: "rag", scheduledFor: `2027-01-0${day}`, ...over });
  const group = (tasks: DailyTask[]) => groupWork(tasks, { rag: "RAG", sql: "SQL" }, "2027-01-04", "2027-01-06").map(({ title, firstDay, lastDay, row, state }) => [title, firstDay, lastDay, row, state]);

  it("joins days in a row and starts again after a gap", () => {
    expect(group([on("a", 4, { status: "DONE" }), on("b", 5, { status: "DONE" }), on("c", 7), on("d", 7)])).toEqual([["RAG", 0, 1, 0, "Done"], ["RAG", 3, 3, 0, "Coming up"]]);
  });

  it("puts work on the same day in different rows", () => {
    expect(group([on("a", 5), on("b", 6), on("c", 6, { moduleId: "sql" }), on("d", 7, { moduleId: null, title: "Checkpoint" })])).toEqual([
      ["RAG", 1, 2, 0, "In progress"], ["SQL", 2, 2, 1, "Today"], ["Checkpoint", 3, 3, 0, "Coming up"],
    ]);
  });

  it("does not call missed or skipped work done", () => {
    expect(group([on("a", 4), on("b", 5, { status: "DONE" })])[0]?.[4]).toBe("Unfinished");
    expect(group([on("a", 4, { status: "SKIPPED" })])[0]?.[4]).toBe("Skipped");
  });
});

describe("listPhases", () => {
  const studyModule = (kind: StudyModule["kind"], weekNumbers: number[]): StudyModule => ({
    id: `${kind}-${weekNumbers.join()}`, kind, title: kind, skillName: null, objectives: [], completionCriteria: [], weekNumbers, plannedMinutes: 60,
  });

  it("joins modules of a kind and knows which phase is on", () => {
    const phases = listPhases([studyModule("PROJECT", [3, 4]), studyModule("SKILL", [1]), studyModule("SKILL", [1, 2]), studyModule("INTERVIEW", [5])], 3);
    expect(phases.map(({ kind, firstWeek, lastWeek, plannedMinutes, status }) => [kind, firstWeek, lastWeek, plannedMinutes, status])).toEqual([
      ["SKILL", 1, 2, 120, "PAST"],
      ["PROJECT", 3, 4, 60, "ACTIVE"],
      ["INTERVIEW", 5, 5, 60, "UPCOMING"],
    ]);
  });
});

describe("listActivity", () => {
  it("lists finished work newest first, by the user's own calendar", () => {
    const activities = listActivity({
      tasks: [task({ status: "DONE", completedOn: "2027-01-04" }), task({ id: "t2", status: "SKIPPED" })],
      // Late evening in UTC is already the next day in India.
      assessments: [{ id: "a1", submittedAt: "2027-01-05T20:00:00.000Z", averageScore: 60, skillNames: ["RAG"] } as AssessmentSummary],
      quizzes: [{ id: "q1", submittedAt: null } as PracticeQuizSummary],
      checkins: [],
      timeZone: "Asia/Kolkata",
    });
    expect(activities.map(({ kind, date }) => [kind, date])).toEqual([["ASSESSMENT", "2027-01-06"], ["TASK", "2027-01-04"]]);
  });
});

describe("the state of the day", () => {
  it("follows the clock where the user is", () => {
    const now = new Date("2027-01-04T04:00:00Z");
    expect(["Asia/Kolkata", "UTC", "Asia/Tokyo", "America/New_York"].map((zone) => partOfDay(now, zone))).toEqual(["Monday morning", "Monday night", "Monday afternoon", "Sunday evening"]);
  });

  it("says when a roadmap begins", () => {
    expect(["2027-01-05", "2027-01-08", "2027-01-11"].map((start) => startHeadline(start, "2027-01-04"))).toEqual(["You start tomorrow", "You start on Friday", "You start on 11 Jan"]);
  });

  it("counts the planned time that is left", () => {
    const headline = (...tasks: Partial<DailyTask>[]) => headlineFor(day({ tasks: tasks.map(task) }));
    expect(headline()).toBe("Nothing planned today");
    expect(headline({ status: "DONE" }, { status: "SKIPPED" })).toBe("That's today done");
    expect(headline({ estimatedMinutes: 120, actualSeconds: 3_600 })).toBe("About an hour left today");
    expect(headline({ estimatedMinutes: 90 })).toBe("About an hour and a half left today");
    expect(headline({ estimatedMinutes: 90 }, { estimatedMinutes: 65 })).toBe("About two and a half hours left today");
    expect(headline({ estimatedMinutes: 40 })).toBe("Under an hour left today");
    expect(headline({ estimatedMinutes: 40, actualSeconds: 9_000 })).toBe("Nearly done for today");
  });
});

describe("SkillGaps", () => {
  it("shows how sure the level is and links to practice", () => {
    const skill = { id: "s", slug: "rag", name: "RAG", assessedLevel: 12, requiredLevel: 80, confidence: "LOW", lastAssessedAt: "2027-01-02T10:00:00.000Z" } as MySkill;
    render(<SkillGaps skills={[skill]} />);
    expect(screen.getByText(/Low confidence, measured 2 Jan/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practise RAG" })).toHaveAttribute("href", "/practice?skill=rag");
  });
});

describe("RecommendationList", () => {
  it("shows the changes before the button that makes them", () => {
    const changes = ["A", "B", "C", "D", "E"].map((title) => ({ type: "SKIP" as const, title, date: "2027-01-04", minutes: 30, fromDate: null }));
    const recommendation: Recommendation = { id: "r", kind: "CATCH_UP", title: "Catch up", reason: "Behind", evidence: [], skills: [], changes };
    render(<RecommendationList recommendations={[recommendation]} />);
    expect(screen.getByText('Skip "A" on Mon, 4 Jan')).toBeVisible();
    expect(screen.getByText("See 1 more change")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change my roadmap" })).toBeInTheDocument();
  });
});

describe("DailyQuote", () => {
  const showOn = (day: number) => quoteFor(addDaysTo("2026-12-30", day));

  it("does not repeat for at least 90 days, then starts again", () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(90);
    expect(new Set(QUOTES.map((_quote, day) => showOn(day)?.text)).size).toBe(QUOTES.length);
    expect(showOn(QUOTES.length)).toBe(showOn(0));
  });

  it("does not quote the same author twice in a week", () => {
    QUOTES.forEach((_quote, day) => {
      const week = Array.from({ length: 7 }, (_, offset) => showOn(day + offset)?.author);
      expect(new Set(week).size, `week from day ${day}`).toBe(7);
    });
  });

  it("names who said it", () => {
    render(<DailyQuote today="2026-12-30" />);
    const quote = quoteFor("2026-12-30");
    expect(screen.getByRole("figure")).toHaveTextContent(`${quote?.text}${quote?.author}`);
  });
});
