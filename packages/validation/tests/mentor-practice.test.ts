import { describe, expect, it } from "vitest";
import { createPracticeSchema, evaluateSchema, MAX_MENTOR_MESSAGE_LENGTH, MAX_TOPIC_LENGTH, mentorChatSchema, mentorTopicSchema } from "../src";

const id = "7f7b1f0e-52a0-4c5b-9a55-0d5f3f3f8a11";

describe("mentor schemas", () => {
  it("needs a message, and a conversation id or null", () => {
    expect(mentorChatSchema.parse({ conversationId: null, message: " Hi " })).toEqual({ conversationId: null, taskId: null, message: "Hi" });
    expect(mentorChatSchema.safeParse({ conversationId: null, message: "  " }).success).toBe(false);
    expect(mentorChatSchema.safeParse({ conversationId: "1", message: "Hi" }).success).toBe(false);
  });

  it("limits what is sent to the AI service", () => {
    expect(mentorChatSchema.safeParse({ conversationId: null, message: "a".repeat(MAX_MENTOR_MESSAGE_LENGTH + 1) }).success).toBe(false);
    expect(mentorTopicSchema.safeParse({ conversationId: null, topic: "a".repeat(MAX_TOPIC_LENGTH + 1) }).success).toBe(false);
  });
});

describe("practice schemas", () => {
  const quiz = { skillId: id, topic: "", difficulty: "MEDIUM", format: "MIXED" };
  it("accepts known formats and difficulties, with an optional topic", () => {
    expect(createPracticeSchema.safeParse(quiz).success).toBe(true);
    for (const change of [{ format: "ESSAY" }, { difficulty: "EXTREME" }, { skillId: "rag" }]) {
      expect(createPracticeSchema.safeParse({ ...quiz, ...change }).success).toBe(false);
    }
  });

  it("grades only against an explicit rubric", () => {
    const request = { question: "Why?", rubric: ["Names a cause"], answer: "Because" };
    expect(evaluateSchema.parse(request).code).toBeNull();
    for (const rubric of [[], [" "], Array.from({ length: 9 }, () => "Point")]) expect(evaluateSchema.safeParse({ ...request, rubric }).success).toBe(false);
  });
});
