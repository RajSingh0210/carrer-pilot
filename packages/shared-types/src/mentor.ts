import type { ApiErrorBody } from "./index";

export type MentorMessage = { id: string; role: "USER" | "ASSISTANT"; content: string; createdAt: string };
export type MentorConversationSummary = { id: string; title: string; updatedAt: string };
export type MentorConversation = MentorConversationSummary & { task: { id: string; title: string } | null; messages: MentorMessage[] };

export type MentorConversationsResponse = { conversations: MentorConversationSummary[] };
export type MentorConversationResponse = { conversation: MentorConversation };

/**
 * An answer arrives as one JSON object per line. Both messages are saved just before "done".
 * After "error", nothing was saved.
 */
export type MentorEvent =
  | { type: "delta"; text: string }
  | { type: "done"; conversationId: string; messages: MentorMessage[] }
  | ({ type: "error" } & ApiErrorBody);
