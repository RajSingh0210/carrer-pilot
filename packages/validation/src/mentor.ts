import { z } from "zod";
import { requiredText } from "./text";

export const MAX_MENTOR_MESSAGE_LENGTH = 4000;
export const MAX_TOPIC_LENGTH = 200;

/** A new conversation can be about a task. An existing one keeps the task it started with. */
const target = { conversationId: z.uuid().nullable(), taskId: z.uuid().nullable().default(null) };

export const mentorChatSchema = z.object({ ...target, message: requiredText(MAX_MENTOR_MESSAGE_LENGTH, "Write a message") });
export const mentorTopicSchema = z.object({ ...target, topic: requiredText(MAX_TOPIC_LENGTH, "Name a topic") });

export type MentorTarget = { conversationId: string | null; taskId: string | null };
