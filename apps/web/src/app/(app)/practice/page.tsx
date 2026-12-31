import type { AiStatusResponse, MySkillsResponse, PracticeQuizzesResponse, SkillsResponse } from "@careerpilot/shared-types";
import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { QuizList } from "@/components/practice/quiz-list";
import { StartPractice } from "@/components/practice/start-practice";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { SectionHeader } from "@/components/ui/section-header";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "Practice" };

const first = (value: string | string[] | undefined): string => [value ?? ""].flat()[0] ?? "";

const PracticePage = async ({ searchParams }: PageProps<"/practice">) => {
  const query = await searchParams;
  const [{ quizzes }, { skills }, { skills: mySkills }, ai] = await Promise.all([
    apiGet<PracticeQuizzesResponse>("/practice"),
    apiGet<SkillsResponse>("/skills"),
    apiGet<MySkillsResponse>("/skills/me"),
    apiGet<AiStatusResponse>("/ai/status"),
  ]);
  const largestGap = mySkills.reduce((widest, skill) => ((skill.gap ?? 0) > (widest?.gap ?? 0) ? skill : widest), mySkills[0]);
  const chosen = skills.find((skill) => skill.slug === first(query.skill)) ?? largestGap ?? skills[0];
  const topic = first(query.topic).slice(0, 200);

  return (
    <div className="stagger grid gap-6">
      <PageHeader
        title="Practice"
        description="AI (Groq) writes new questions for you each time and pays attention to your recent mistakes. Practice doesn't change your measured level."
      />
      <GlassCard className="grid gap-5">
        <SectionHeader title="New quiz" description="Pick a skill, or narrow it down to one topic." />
        <StartPractice key={`${chosen?.id}-${topic}`} skills={skills} initialSkillId={chosen?.id ?? ""} initialTopic={topic} isAiConfigured={ai.configured} />
      </GlassCard>
      <GlassCard>
        <SectionHeader title="Your practice" />
        {quizzes.length === 0 ? <EmptyState icon={Dumbbell} title="No quizzes yet" text="Your quizzes and scores will be listed here." /> : <QuizList quizzes={quizzes} />}
      </GlassCard>
    </div>
  );
};

export default PracticePage;
