"use client";

import type { MentorEvent, MentorMessage } from "@careerpilot/shared-types";
import { MAX_MENTOR_MESSAGE_LENGTH, MAX_TOPIC_LENGTH } from "@careerpilot/validation";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AiMarkdown } from "@/components/ai-markdown";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiStream } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const MODES = {
  CHAT: { path: "chat", label: "Ask", placeholder: "Ask a question, or paste code or an answer to check", maxLength: MAX_MENTOR_MESSAGE_LENGTH },
  EXPLAIN: { path: "explain", label: "Explain a topic", placeholder: "Topic, such as cosine similarity", maxLength: MAX_TOPIC_LENGTH },
  EXERCISE: { path: "exercise", label: "Get an exercise", placeholder: "Topic, such as React effects", maxLength: MAX_TOPIC_LENGTH },
} as const;
export type MentorMode = keyof typeof MODES;
const MODE_NAMES = Object.keys(MODES) as MentorMode[];

export type Suggestion = { mode: MentorMode; text: string };

const describe = ({ mode, text }: Suggestion): string => {
  if (mode === "CHAT") return text;
  return mode === "EXPLAIN" ? `Explain ${text}` : `Give me an exercise on ${text}`;
};

/** Close enough to the end that new text should keep scrolling into view. */
const FOLLOW_DISTANCE = 200;
const scrollToEnd = (log: HTMLElement | null) => {
  if (log) log.scrollTop = log.scrollHeight;
};
const isNearEnd = (log: HTMLElement | null) => log !== null && log.scrollHeight - log.clientHeight - log.scrollTop < FOLLOW_DISTANCE;

const Message = ({ role, content }: Pick<MentorMessage, "role" | "content">) =>
  role === "USER" ? (
    <div className="ml-auto max-w-[min(85%,48rem)] rounded-[1.5rem] rounded-br-md bg-linear-to-b from-[#3a4656] to-[#262e39] px-5 py-3.5 break-words whitespace-pre-wrap">
      <span className="sr-only">You: </span>
      {content}
    </div>
  ) : (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm text-lamp">Mentor</p>
      <AiMarkdown text={content} />
    </div>
  );

const Thinking = () => (
  <div>
    <p className="mb-1.5 text-sm text-lamp">Mentor</p>
    <p className="animate-pulse text-muted-foreground">Thinking…</p>
  </div>
);

const Suggestions = ({ suggestions, onChoose }: { suggestions: Suggestion[]; onChoose: (suggestion: Suggestion) => void }) => (
  <div>
    <h2 className="text-2xl font-light">What are you stuck on?</h2>
    <p className="mt-1 text-muted-foreground">Write it below, or start with one of these.</p>
    <ul className="mt-4 divide-y border-y">
      {suggestions.map((suggestion) => (
        <li key={describe(suggestion)}>
          <button
            type="button"
            className="w-full cursor-pointer rounded-sm py-3.5 text-left transition-colors outline-none hover:text-lamp focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-50"
            onClick={() => onChoose(suggestion)}
          >
            {describe(suggestion)}
          </button>
        </li>
      ))}
    </ul>
  </div>
);

type MentorChatProps = {
  conversationId: string | null;
  savedMessages: MentorMessage[];
  /** The task a new conversation is about. */
  taskId: string | null;
  suggestions: Suggestion[];
  initialDraft: string;
};

export const MentorChat = ({ conversationId, savedMessages, taskId, suggestions, initialDraft }: MentorChatProps) => {
  const router = useRouter();
  const [messages, setMessages] = useState(savedMessages);
  const [mode, setMode] = useState<MentorMode>("CHAT");
  const [draft, setDraft] = useState(initialDraft);
  const [pending, setPending] = useState<{ question: string; answer: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (savedMessages.length > 0) scrollToEnd(log.current);
  }, [savedMessages.length]);
  useEffect(() => {
    if (pending && isNearEnd(log.current)) scrollToEnd(log.current);
  }, [pending]);

  const send = async (request: Suggestion) => {
    const { path } = MODES[request.mode];
    const text = request.text.trim();
    setError(null);
    setDraft("");
    // A question of your own always comes into view.
    scrollToEnd(log.current);
    // Follow-ups are questions. Set now, so a mode chosen while the answer arrives is kept.
    setMode("CHAT");
    setPending({ question: describe({ ...request, text }), answer: "" });
    let saved: Extract<MentorEvent, { type: "done" }> | undefined;
    try {
      const body = { conversationId, taskId: conversationId ? null : taskId, [request.mode === "CHAT" ? "message" : "topic"]: text };
      for await (const event of apiStream<MentorEvent>(`/ai/mentor/${path}`, body)) {
        if (event.type === "delta") setPending((current) => current && { ...current, answer: current.answer + event.text });
        else if (event.type === "done") saved = event;
        else throw new ApiError(502, event.error.code, event.error.message);
      }
      if (!saved) throw new ApiError(0, "NETWORK_ERROR", "The connection was lost before the answer was complete. Reload the page to see whether it was saved.");
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      // The question goes back into the box, before anything typed in the meantime.
      setMode(request.mode);
      setDraft((typed) => (typed.trim() ? `${text}\n\n${typed}` : text));
      setPending(null);
      setError(cause.message);
      return;
    }
    const { messages: newMessages, conversationId: savedId } = saved;
    setMessages((current) => [...current, ...newMessages]);
    setPending(null);
    if (conversationId) input.current?.focus();
    else router.replace(`/mentor/${savedId}`);
  };

  const canSend = draft.trim() !== "" && pending === null;
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSend) void send({ mode, text: draft });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) void send({ mode, text: draft });
  };

  const isEmpty = messages.length === 0 && !pending;

  return (
    <div className={cn("flex min-w-0 flex-col", isEmpty ? "gap-8" : "h-[calc(100dvh-24rem)] min-h-[24rem] gap-4 md:h-[calc(100dvh-15rem)] md:min-h-[32rem]")}>
      <div
        ref={log}
        role="log"
        aria-label="Conversation"
        aria-busy={pending !== null}
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto rounded-md pr-2 outline-none [scrollbar-width:thin] focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:pr-4"
      >
        {isEmpty && <Suggestions suggestions={suggestions} onChoose={(suggestion) => void send(suggestion)} />}
        {messages.map((message) => (
          <Message key={message.id} {...message} />
        ))}
        {pending && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid min-w-0 gap-7 [&>*]:min-w-0">
            <Message role="USER" content={pending.question} />
            {pending.answer ? <Message role="ASSISTANT" content={pending.answer} /> : <Thinking />}
          </motion.div>
        )}
      </div>
      <div className="grid gap-3">
        <FormError message={error ?? undefined} />
        <Form onSubmit={onSubmit} className="glass-lit grid gap-1 rounded-[1.6rem] p-3 transition-colors focus-within:border-input sm:p-4">
          <div role="radiogroup" aria-label="What you want" className="flex flex-wrap gap-1.5">
            {MODE_NAMES.map((name) => (
              <label
                key={name}
                className="cursor-pointer rounded-full px-3 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground has-checked:bg-secondary has-checked:text-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/60"
              >
                <input type="radio" name="mode" className="sr-only" checked={mode === name} onChange={() => setMode(name)} />
                {MODES[name].label}
              </label>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <Textarea
              ref={input}
              aria-label={mode === "CHAT" ? "Message" : "Topic"}
              rows={mode === "CHAT" ? 2 : 1}
              className="min-h-0 resize-none border-0 bg-transparent px-3 focus-visible:ring-0"
              maxLength={MODES[mode].maxLength}
              placeholder={MODES[mode].placeholder}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <Button type="submit" disabled={!canSend}>
              Send
            </Button>
          </div>
        </Form>
      </div>
    </div>
  );
};
