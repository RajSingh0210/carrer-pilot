import type { MentorConversationResponse } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { DeleteConversation } from "@/components/mentor/delete-conversation";
import { MentorChat } from "@/components/mentor/mentor-chat";
import { MentorShell } from "@/components/mentor/mentor-shell";
import { apiGet } from "@/lib/api-server";

export const metadata: Metadata = { title: "AI mentor" };

const ConversationPage = async ({ params }: PageProps<"/mentor/[id]">) => {
  const { id } = await params;
  const { conversation } = await apiGet<MentorConversationResponse>(`/ai/mentor/conversations/${encodeURIComponent(id)}`);
  return (
    <MentorShell
      title={conversation.title}
      subtitle={conversation.task ? `About your task: ${conversation.task.title}` : "AI answers can be wrong. Check what matters."}
      currentId={conversation.id}
      action={<DeleteConversation id={conversation.id} />}
    >
      <MentorChat key={conversation.id} conversationId={conversation.id} savedMessages={conversation.messages} taskId={null} suggestions={[]} initialDraft="" />
    </MentorShell>
  );
};

export default ConversationPage;
