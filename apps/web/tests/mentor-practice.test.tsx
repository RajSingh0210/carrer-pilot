import type { MentorEvent, PracticeResults as Results, Recommendation, Skill } from "@careerpilot/shared-types";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MentorChat } from "@/components/mentor/mentor-chat";
import { AiMarkdown } from "@/components/ai-markdown";
import { PracticeResults } from "@/components/practice/practice-results";
import { StartPractice } from "@/components/practice/start-practice";
import { RecommendationList } from "@/components/recommendations/recommendation-list";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

const callOf = (index: number) => {
  const [path, init] = fetchMock.mock.calls[index] ?? [];
  return { path, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined };
};
const failWith = (status: number, code: string, message: string) => new Response(JSON.stringify({ error: { code, message } }), { status });

/** A response whose lines the test sends one at a time. */
const openStream = () => {
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start: (created) => void (controller = created) });
  const write = (text: string) => controller.enqueue(new TextEncoder().encode(text));
  return { response: new Response(stream), write, send: (event: MentorEvent) => write(`${JSON.stringify(event)}\n`), close: () => controller.close() };
};

describe("AiMarkdown", () => {
  it("never renders HTML, images or script links from an answer", () => {
    const text = "<script>bad()</script>\n\n![x](https://evil.example/pixel.png)\n\n[bad](javascript:alert(1)) [good](https://react.dev)";
    const { container } = render(<AiMarkdown text={text} />);
    expect(container.querySelector("script, img")).toBeNull();
    expect(container.innerHTML).not.toContain("javascript:");
    expect(screen.getByRole("link", { name: "good" })).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("renders headings, code and tables", () => {
    const { container } = render(<AiMarkdown text={"## Concept\n\nUse `map`.\n\n```ts\nconst a = 1;\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |"} />);
    expect(screen.getByRole("heading", { name: "Concept" })).toBeInTheDocument();
    expect(container.querySelector("pre")).toHaveTextContent("const a = 1;");
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

describe("CodeBlock", () => {
  it("colours known languages and copies the plain code", async () => {
    const user = userEvent.setup();
    const { container } = render(<AiMarkdown text={"```ts\nconst a = 1;\nconst b = 2;\n```"} />);
    expect(screen.getByText("ts")).toBeInTheDocument();
    expect(container.querySelector(".hljs-keyword")).toHaveTextContent("const");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe("const a = 1;\nconst b = 2;");
  });

  it("says when the browser refuses", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    render(<AiMarkdown text={"```\nplain\n```"} />);
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByRole("button", { name: "Couldn't copy" })).toBeInTheDocument();
  });
});

describe("MentorChat", () => {
  const props = { conversationId: null, savedMessages: [], taskId: "t1", suggestions: [{ mode: "EXPLAIN" as const, text: "RAG" }], initialDraft: "" };

  it("shows the answer while it arrives, then opens the saved conversation", async () => {
    const stream = openStream();
    fetchMock.mockResolvedValueOnce(stream.response);
    render(<MentorChat {...props} />);
    await userEvent.setup().type(screen.getByLabelText("Message"), "What is RAG?{Enter}");
    expect(callOf(0)).toEqual({ path: "/api/v1/ai/mentor/chat", method: "POST", body: { conversationId: null, taskId: "t1", message: "What is RAG?" } });
    // One event split over two network chunks.
    stream.write('{"type":"delta","te');
    stream.write('xt":"Retrieval first"}\n');
    expect(await screen.findByText("Retrieval first")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    const createdAt = "2027-01-04T00:00:00Z";
    stream.send({ type: "done", conversationId: "c1", messages: [{ id: "m1", role: "USER", content: "What is RAG?", createdAt }, { id: "m2", role: "ASSISTANT", content: "Retrieval first.", createdAt }] });
    stream.close();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/mentor/c1"));
    expect(screen.getByText("Retrieval first.")).toBeInTheDocument();
  });

  it("keeps a mode chosen while an answer arrives", async () => {
    const stream = openStream();
    fetchMock.mockResolvedValueOnce(stream.response);
    render(<MentorChat {...props} conversationId="c1" />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Message"), "Why?{Enter}");
    await user.click(screen.getByRole("radio", { name: "Get an exercise" }));
    await user.type(screen.getByLabelText("Topic"), "Hooks");
    stream.send({ type: "done", conversationId: "c1", messages: [] });
    stream.close();
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeEnabled());
    fetchMock.mockResolvedValueOnce(failWith(503, "AI_UNAVAILABLE", "Not now"));
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(callOf(1)).toMatchObject({ path: "/api/v1/ai/mentor/exercise", body: { conversationId: "c1", topic: "Hooks" } });
  });

  it("uses the explain endpoint for a suggested topic", async () => {
    fetchMock.mockResolvedValueOnce(failWith(503, "AI_UNAVAILABLE", "Not now"));
    render(<MentorChat {...props} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Explain RAG" }));
    expect(callOf(0)).toMatchObject({ path: "/api/v1/ai/mentor/explain", body: { topic: "RAG" } });
    expect(await screen.findByLabelText("Topic")).toHaveValue("RAG");
  });

  it.each([
    ["the service fails mid-answer", (stream: ReturnType<typeof openStream>) => stream.send({ type: "error", error: { code: "AI_UNAVAILABLE", message: "It stopped." } }), "It stopped."],
    ["the connection ends early", () => undefined, "connection was lost"],
  ])("puts the question back when %s", async (_case, fail, message) => {
    const stream = openStream();
    fetchMock.mockResolvedValueOnce(stream.response);
    render(<MentorChat {...props} />);
    await userEvent.setup().type(screen.getByLabelText("Message"), "Why?{Enter}");
    stream.send({ type: "delta", text: "Half an" });
    await screen.findByText("Half an");
    fail(stream);
    stream.close();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Message")).toHaveValue("Why?");
    expect(screen.queryByText("Half an")).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("StartPractice", () => {
  const skill: Skill = { id: "s1", slug: "rag", name: "RAG", category: "AI_ML", isAssessable: true };
  const props = { skills: [skill], initialSkillId: "s1", initialTopic: "chunking", isAiConfigured: true };

  it("creates a quiz and opens it", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ quiz: { id: "q1" } }), { status: 201 }));
    render(<StartPractice {...props} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText("Questions"), "CODING");
    await user.click(screen.getByRole("button", { name: "Start practice" }));
    expect(callOf(0).body).toEqual({ skillId: "s1", topic: "chunking", difficulty: "MEDIUM", format: "CODING" });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/practice/q1"));
  });

  it("says what is missing without a key", () => {
    render(<StartPractice {...props} isAiConfigured={false} />);
    expect(screen.getByRole("button", { name: "Start practice" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("GROQ_API_KEY");
  });
});

describe("PracticeResults", () => {
  it("shows the score, its limits and what to revise", () => {
    const quiz = { id: "q1", status: "SUBMITTED", skill: { slug: "rag", name: "RAG" }, topic: "", difficulty: "HARD", score: 40 } as Results["quiz"];
    const question = {
      id: "p1", type: "CODING", skillName: "RAG", prompt: "Split text", code: null, options: null, answer: null, outcome: "AI_GRADED", score: 40,
      conceptsMet: [], conceptsMissed: [], feedback: null, correctOptionId: null, explanation: "```python\nreturn chunks\n```",
    } as unknown as Results["questions"][number];
    const { container } = render(<PracticeResults quiz={quiz} questions={[question]} revise={["Chunk size"]} />);
    expect(container.querySelector("pre code, pre")).toHaveTextContent("return chunks");
    expect(container.textContent).not.toContain("```");
    expect(screen.getByText("40 out of 100")).toBeInTheDocument();
    expect(screen.getByText(/Code was read, not run/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practise these topics" })).toHaveAttribute("href", "/practice?skill=rag&topic=Chunk+size");
  });
});

describe("RecommendationList", () => {
  const recommendation: Recommendation = {
    id: "r1", kind: "REINFORCE", title: "Strengthen RAG", reason: "Your last results were low.", evidence: ["Practice: 40 out of 100"], skills: [{ slug: "rag", name: "RAG" }],
    changes: [{ type: "MOVE", title: "Agents", date: "2027-01-06", fromDate: "2027-01-05", minutes: 60 }],
  };

  it("shows the reason and exact changes, and applies them only on request", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    render(<RecommendationList recommendations={[recommendation]} />);
    expect(within(screen.getByRole("list", { name: "Why" })).getByText("Practice: 40 out of 100")).toBeInTheDocument();
    expect(screen.getByText(/Move "Agents" from .* to .* \(1 h\)/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: "Change my roadmap" }));
    expect(callOf(0)).toMatchObject({ path: "/api/v1/recommendations/r1/apply", method: "POST" });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it("explains advice that is out of date", async () => {
    fetchMock.mockResolvedValueOnce(failWith(409, "RECOMMENDATION_CHANGED", "Your progress changed."));
    render(<RecommendationList recommendations={[recommendation]} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Change my roadmap" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your progress changed.");
  });

  it("links to the right page when there is nothing to change", () => {
    render(<RecommendationList recommendations={(["REINFORCE", "MEASURE", "PACE"] as const).map((kind) => ({ ...recommendation, id: kind, kind, changes: [] }))} />);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/practice?skill=rag", "/assessment?skills=rag", "/roadmap/revise"]);
  });
});
