import type { MySkill, MySkillsResponse, TaskResponse, TodayResponse } from "@careerpilot/shared-types";
import { MAX_MENTOR_MESSAGE_LENGTH } from "@careerpilot/validation";
import type { Metadata } from "next";
import { MentorChat, type Suggestion } from "@/components/mentor/mentor-chat";
import { MentorShell } from "@/components/mentor/mentor-shell";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "AI mentor" };

const weightOf = ({ gap, importance }: MySkill): number => (gap ?? 0) * (importance ?? 0);

/** Starts from today's work and the most important measured gap. */
const suggest = (day: TodayResponse, skills: MySkill[]): Suggestion[] => {
  const todaysTopic = day.tasks.find((task) => task.status === "TODO" && task.skills.length > 0)?.skills[0]?.name;
  const byNeed = skills.filter((skill) => skill.requiredLevel !== null).sort((a, b) => weightOf(b) - weightOf(a));
  const weakest = byNeed[0]?.name;
  const topic = todaysTopic ?? weakest;
  return [
    ...(topic ? [{ mode: "EXPLAIN" as const, text: topic }] : []),
    ...(weakest ? [{ mode: "EXERCISE" as const, text: weakest }] : []),
    { mode: "CHAT", text: "What should I revise first, and why?" },
  ];
};

const first = (value: string | string[] | undefined): string => [value ?? ""].flat()[0] ?? "";

const MentorPage = async ({ searchParams }: PageProps<"/mentor">) => {
  const query = await searchParams;
  const taskId = first(query.task);
  const [day, { skills }, opened] = await Promise.all([
    apiGet<TodayResponse>("/tasks/today"),
    apiGet<MySkillsResponse>("/skills/me"),
    taskId ? apiGet<TaskResponse>(`/tasks/${encodeURIComponent(taskId)}`) : null,
  ]);
  const task = opened?.task;
  const suggestions: Suggestion[] = task
    ? [{ mode: "CHAT", text: "Help me get started with this task." }, { mode: "EXPLAIN", text: task.title }, { mode: "EXERCISE", text: task.title }]
    : suggest(day, skills);

  return (
    <MentorShell
      title="AI mentor"
      subtitle={
        <>
          {task && <p className="mb-1 text-foreground">About your task: {task.title}</p>}
          <p className="text-sm">
            Answers come from AI (Groq) and can be wrong. It receives your messages, goal, experience, current tasks, assessed levels and recent mistakes, but not your
            name, email, salary or resume.
          </p>
        </>
      }
    >
      <MentorChat
        key={`${taskId}-${first(query.ask)}`}
        conversationId={null}
        savedMessages={[]}
        taskId={task?.id ?? null}
        suggestions={suggestions}
        initialDraft={first(query.ask).slice(0, MAX_MENTOR_MESSAGE_LENGTH)}
      />
    </MentorShell>
  );
};

export default MentorPage;
