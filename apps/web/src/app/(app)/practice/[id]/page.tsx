import type { PracticeQuizResponse, PracticeResults as Results } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { QuestionRunner } from "@/components/assessment/question-runner";
import { PracticeResults } from "@/components/practice/practice-results";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "Practice" };

const PracticeQuizPage = async ({ params }: PageProps<"/practice/[id]">) => {
  const path = `/practice/${encodeURIComponent((await params).id)}`;
  const { quiz } = await apiGet<PracticeQuizResponse>(path);
  if (quiz.status === "SUBMITTED") return <PracticeResults {...await apiGet<Results>(`${path}/results`)} />;
  return <QuestionRunner path={path} noun="quiz" questions={quiz.questions} savedAnswers={quiz.answers} />;
};

export default PracticeQuizPage;
