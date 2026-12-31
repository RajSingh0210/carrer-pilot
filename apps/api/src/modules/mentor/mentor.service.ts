import type { MentorConversation, MentorConversationSummary, MentorMessage } from "@careerpilot/shared-types";
import type { MentorTarget } from "@careerpilot/validation";
import { streamMentorReply, type MentorMode } from "../../ai/mentor-reply";
import type { AiMessage, Prisma } from "../../generated/prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { loadBackground } from "./mentor-background";

const MAX_LISTED = 50;
/** More than ever fits in a request. */
const HISTORY_READ = 20;
const MAX_TITLE_LENGTH = 80;

const notFound = () => new AppError(404, "NOT_FOUND", "That conversation doesn't exist.");

const toMessage = ({ id, role, content, createdAt }: AiMessage): MentorMessage => ({ id, role, content, createdAt: createdAt.toISOString() });

export const listConversations = async (userId: string): Promise<MentorConversationSummary[]> =>
  (
    await prisma.aiConversation.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: MAX_LISTED,
      select: { id: true, title: true, updatedAt: true },
    })
  ).map(({ updatedAt, ...conversation }) => ({ ...conversation, updatedAt: updatedAt.toISOString() }));

export const getConversation = async (userId: string, id: string): Promise<MentorConversation> => {
  const row = await prisma.aiConversation.findFirst({
    where: { id, userId },
    include: { task: { select: { id: true, title: true } }, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!row) throw notFound();
  return { id, title: row.title, updatedAt: row.updatedAt.toISOString(), task: row.task, messages: row.messages.map(toMessage) };
};

export const deleteConversation = async (userId: string, id: string): Promise<void> => {
  const { count } = await prisma.aiConversation.deleteMany({ where: { id, userId } });
  if (count === 0) throw notFound();
};

const loadTarget = async (userId: string, { conversationId, taskId }: MentorTarget) => {
  if (conversationId) {
    const conversation = await prisma.aiConversation.findFirst({
      where: { id: conversationId, userId },
      include: { task: true, messages: { orderBy: { createdAt: "desc" }, take: HISTORY_READ } },
    });
    if (!conversation) throw notFound();
    return { task: conversation.task, messages: conversation.messages.reverse() };
  }
  const task = taskId ? await prisma.dailyTask.findFirst({ where: { id: taskId, week: { plan: { userId } } } }) : null;
  if (taskId && !task) throw new AppError(404, "NOT_FOUND", "That task doesn't exist.");
  return { task, messages: [] };
};

const makeTitle = (message: string): string => {
  const line = message.replace(/\s+/g, " ").trim();
  return line.length <= MAX_TITLE_LENGTH ? line : `${line.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
};

export type SavedReply = { conversationId: string; messages: MentorMessage[] };

/** Question and answer are saved together, so a failed answer leaves no half conversation behind. */
const saveReply = (userId: string, target: MentorTarget, message: string, askedAt: Date, answer: string): Promise<SavedReply> =>
  prisma.$transaction(async (tx) => {
    const conversationId = target.conversationId ?? (await tx.aiConversation.create({ data: { userId, taskId: target.taskId, title: makeTitle(message) } })).id;
    if (target.conversationId) {
      // Also finds out whether the conversation was deleted while the answer was being written.
      const { count } = await tx.aiConversation.updateMany({ where: { id: conversationId, userId }, data: { updatedAt: new Date() } });
      if (count === 0) throw notFound();
    }
    const rows: Prisma.AiMessageCreateManyInput[] = [
      { conversationId, role: "USER", content: message, createdAt: askedAt },
      { conversationId, role: "ASSISTANT", content: answer },
    ];
    const saved = await tx.aiMessage.createManyAndReturn({ data: rows });
    return { conversationId, messages: saved.map(toMessage) };
  });

export type MentorQuestion = { target: MentorTarget; mode: MentorMode; message: string };

/**
 * Resolves once the AI has started, so earlier failures can still be a normal error response.
 * The generator yields the answer, saves it and returns what was saved.
 */
export const askMentor = async (userId: string, today: string, { target, mode, message }: MentorQuestion): Promise<AsyncGenerator<string, SavedReply>> => {
  const askedAt = new Date();
  const { task, messages } = await loadTarget(userId, target);
  const reply = await streamMentorReply({
    mode,
    message,
    background: await loadBackground(userId, today, task),
    history: messages.map(({ role, content }) => ({ role: role === "USER" ? "user" : "assistant", content })),
  });

  return (async function* () {
    let answer = "";
    for await (const text of reply) {
      const safe = text.replaceAll("\0", "");
      answer += safe;
      yield safe;
    }
    return saveReply(userId, target, message, askedAt, answer);
  })();
};
