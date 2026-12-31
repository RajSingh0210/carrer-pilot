import type { CareerProfile, Resume, Skill } from "@careerpilot/shared-types";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionRunner } from "@/components/assessment/question-runner";
import { ObjectiveForm } from "@/components/profile/objective-form";
import { ProjectsForm } from "@/components/profile/projects-form";
import { ResumePanel } from "@/components/profile/resume-panel";
import { SkillsForm } from "@/components/profile/skills-form";
import { daysRemaining, formatSalary, splitList } from "@/lib/format";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const bodyOf = (index: number) => JSON.parse(String(fetchMock.mock.calls[index]?.[1]?.body));
const pathOf = (index: number) => fetchMock.mock.calls[index]?.[0];

const SKILL_ID = "019b6a3e-3c7e-7d51-b0f5-3f4f0a3f9c11";
const react: Skill = { id: SKILL_ID, slug: "react", name: "React", category: "FRONTEND", isAssessable: true };
const profile: CareerProfile = {
  fullName: "Ada", email: "ada@example.com", currentRole: null, yearsExperience: null, currentSalary: null, targetRole: null,
  targetTitle: null, targetSalary: null, startDate: null, durationDays: null, dailyMinutesMin: null, dailyMinutesMax: null,
  preferences: { studyStyle: "BALANCED", lightWeekday: 0, lightDayMode: "LIGHT", studyNotes: "" },
  projects: [], missingSections: [], completedAt: null,
};

describe("ObjectiveForm", () => {
  const roles = [{ id: SKILL_ID, slug: "ai", title: "AI Full Stack Engineer" }];
  const setup = () => {
    const onSaved = vi.fn();
    render(<ObjectiveForm profile={profile} targetRoles={roles} today="2027-01-01" submitLabel="Save" onSaved={onSaved} />);
    return { user: userEvent.setup(), onSaved };
  };

  it("fills in the title and converts lakhs and hours for the API", async () => {
    const { user, onSaved } = setup();
    await user.selectOptions(screen.getByLabelText("Closest role"), "AI Full Stack Engineer");
    expect(screen.getByLabelText("Target job title")).toHaveValue("AI Full Stack Engineer");
    await user.type(screen.getByLabelText("Target salary in LPA"), "15");
    await user.type(screen.getByLabelText("Least hours a day"), "4");
    await user.type(screen.getByLabelText("Most hours a day"), "5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Target job title"), "!");
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    expect(bodyOf(0)).toEqual({
      objective: {
        targetRoleId: SKILL_ID, targetTitle: "AI Full Stack Engineer", targetSalary: 1_500_000, startDate: "2027-01-01",
        durationDays: 90, dailyMinutesMin: 240, dailyMinutesMax: 300,
      },
    });
  });

  it("explains missing values without calling the API", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter your target salary")).toBeInTheDocument();
    expect(screen.getByText("Choose the closest role")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("SkillsForm", () => {
  it("sends only rated skills and does not claim success after a failure", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<SkillsForm catalogue={[react]} mySkills={{ skills: [], otherSkills: [] }} submitLabel="Save" onSaved={onSaved} />);
    await user.selectOptions(screen.getByLabelText("React"), "Advanced");
    await user.type(screen.getByLabelText("Other skills"), "Kafka, , GraphQL");
    fetchMock.mockResolvedValueOnce(json(500, { error: { code: "INTERNAL_ERROR", message: "Try again." } }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again.");
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(bodyOf(1)).toEqual({ skills: [{ skillId: SKILL_ID, selfRating: "ADVANCED" }], otherSkills: ["Kafka", "GraphQL"] });
  });
});

describe("ProjectsForm", () => {
  it("adds a project and shows an API error on the right field", async () => {
    const user = userEvent.setup();
    render(<ProjectsForm projects={[]} submitLabel="Save" onSaved={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Add project" }));
    await user.type(screen.getByLabelText("Name"), "Invoices");
    await user.type(screen.getByLabelText("What it does"), "PDFs");
    await user.type(screen.getByLabelText("Technologies"), "React, Node.js");
    const message = "Remove the empty technology";
    fetchMock.mockResolvedValueOnce(json(400, { error: { code: "VALIDATION_ERROR", message: "x", fields: { "projects.0.technologies.1": [message] } } }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(bodyOf(0).projects[0]).toMatchObject({ technologies: ["React", "Node.js"], url: null });
  });
});

describe("ResumePanel", () => {
  const resume: Resume = {
    fileName: "cv.pdf", pageCount: 1, text: "Ada", analysisMethod: "KEYWORD", uploadedAt: "2026-12-29T00:00:00Z", confirmedAt: null,
    suggestions: { currentRole: "Engineer", yearsExperience: 3, skills: [{ skillId: SKILL_ID, name: "React", evidence: "React apps" }], otherSkills: ["Kafka"], projects: [] },
  };

  it("offers only keyword search without an AI key", () => {
    render(<ResumePanel initialResume={{ ...resume, suggestions: null }} isAiConfigured={false} onConfirmed={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Analyse with AI" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find skills by keyword" })).toBeEnabled();
    expect(screen.getByText(/no Groq key is set/)).toBeInTheDocument();
  });

  it("shows why an upload was rejected", async () => {
    fetchMock.mockResolvedValue(json(422, { error: { code: "FILE_REJECTED", message: "That file isn't a PDF." } }));
    render(<ResumePanel initialResume={null} isAiConfigured={false} onConfirmed={vi.fn()} />);
    await userEvent.upload(screen.getByLabelText("Resume PDF"), new File(["x"], "cv.pdf", { type: "application/pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't a PDF");
    expect(screen.getByRole("button", { name: "Choose a PDF" })).toBeEnabled();
  });

  it("saves only what the user kept, with their corrections", async () => {
    const user = userEvent.setup();
    const onConfirmed = vi.fn();
    render(<ResumePanel initialResume={resume} isAiConfigured={false} onConfirmed={onConfirmed} />);
    await user.click(screen.getByRole("checkbox", { name: /Kafka/ }));
    await user.click(screen.getByRole("checkbox", { name: "Years of experience" }));
    await user.selectOptions(screen.getByLabelText("Your level in React"), "Basic");
    await user.click(screen.getByRole("button", { name: "Add to my profile" }));
    await waitFor(() => expect(onConfirmed).toHaveBeenCalled());
    expect(bodyOf(0)).toEqual({
      currentRole: "Engineer", yearsExperience: null, skills: [{ skillId: SKILL_ID, selfRating: "BASIC" }], otherSkills: [], projects: [],
    });
  });
});

describe("QuestionRunner", () => {
  const question = (id: string) => ({
    id, skillId: SKILL_ID, skillName: "React", type: "MULTIPLE_CHOICE" as const, prompt: `Prompt ${id}`, code: null,
    options: [{ id: "option-1", text: "Yes" }, { id: "option-2", text: "No" }],
  });
  const props = { path: "/assessments/a1", noun: "assessment" as const, questions: [question("q1"), question("q2")], savedAnswers: {} };
  beforeEach(() => fetchMock.mockImplementation(async (url) => (String(url).endsWith("/answers") ? new Response(null, { status: 204 }) : json(200, {}))));

  it("saves each answer, then submits", async () => {
    const user = userEvent.setup();
    render(<QuestionRunner {...props} />);
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    expect(bodyOf(0)).toEqual({ answers: { q1: "option-1" } });
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "I don't know, skip" }));
    expect(screen.getByText(/1 question without an answer/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit assessment" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(pathOf(1)).toBe("/api/v1/assessments/a1/submit");
  });

  it("keeps an answer that failed to save and does not submit without it", async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(<QuestionRunner {...props} questions={[question("q1")]} />);
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    expect(await screen.findByText("Not saved")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Submit assessment" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls.every(([url]) => String(url).endsWith("/answers"))).toBe(true);

    fetchMock.mockImplementation(async (url) => (String(url).endsWith("/answers") ? new Response(null, { status: 204 }) : json(200, {})));
    await user.click(screen.getByRole("button", { name: "Submit assessment" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(bodyOf(3)).toEqual({ answers: { q1: "option-1" } });
  });

  it("offers to submit without AI grading when the AI service fails", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(json(502, { error: { code: "AI_UNAVAILABLE", message: "AI is down." } }));
    render(<QuestionRunner {...props} savedAnswers={{ q1: "option-1", q2: "option-1" }} />);
    await user.click(screen.getByRole("button", { name: "Submit assessment" }));
    await user.click(await screen.findByRole("button", { name: "Submit without grading written answers" }));
    expect(bodyOf(1)).toEqual({ skipWritten: true });
  });
});

describe("format helpers", () => {
  it("formats salaries, lists and remaining days", () => {
    expect(formatSalary(1_550_000)).toBe("₹15.5 LPA");
    expect(splitList(" React, ,Node.js ")).toEqual(["React", "Node.js"]);
    expect(daysRemaining("2027-01-01", 90, "2027-01-11")).toBe(80);
    expect(daysRemaining("2026-01-01", 30, "2027-01-11")).toBe(0);
  });
});
