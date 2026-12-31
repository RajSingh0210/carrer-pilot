import type { AssessmentResponse, AssessmentResultsResponse } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AssessmentResults } from "@/components/assessment/assessment-results";
import { QuestionRunner } from "@/components/assessment/question-runner";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "Skill assessment" };

const AssessmentDetailPage = async ({ params }: PageProps<"/assessment/[id]">) => {
  const path = `/assessments/${encodeURIComponent((await params).id)}`;
  const { assessment } = await apiGet<AssessmentResponse>(path);
  if (assessment.status === "ABANDONED") redirect("/assessment");
  if (assessment.status === "SUBMITTED") {
    return <AssessmentResults {...await apiGet<AssessmentResultsResponse>(`${path}/results`)} />;
  }
  return <QuestionRunner path={path} noun="assessment" questions={assessment.questions} savedAnswers={assessment.answers} />;
};

export default AssessmentDetailPage;
