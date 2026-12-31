import type { z } from "zod";
import { AppError } from "../lib/errors";

const describeWait = (seconds: number | null): string => {
  if (seconds === null) return "Wait a minute and try again.";
  if (seconds <= 90) return `Try again in ${Math.max(1, Math.ceil(seconds))} seconds.`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 60 ? `Try again in ${minutes} minutes.` : `Try again in about ${Math.ceil(minutes / 60)} hours.`;
};

/** Background work waits `retryAfterSeconds` and tries again. Requests from a user fail at once. */
export class AiRateLimitError extends AppError {
  constructor(readonly retryAfterSeconds: number | null) {
    super(503, "AI_RATE_LIMITED", `The AI service's usage limit was reached. Nothing you wrote was lost. ${describeWait(retryAfterSeconds)}`);
  }
}

export type StructuredRequest<Schema extends z.ZodType> = {
  /** Names the output format. Letters, digits and underscores. */
  name: string;
  /** Must be an object. Every key is required, so use `.nullable()` for optional data. */
  schema: Schema;
  instructions: string;
  /** User content. Providers must send it apart from the instructions. */
  input: string;
  /** Includes the model's hidden reasoning. Providers may count it in full against rate limits. */
  maxOutputTokens: number;
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type TextRequest = {
  /** Used in logs. */
  name: string;
  instructions: string;
  /** Oldest first. The last one is the user's. */
  messages: ChatTurn[];
  maxOutputTokens: number;
};

/** The only thing features know about an LLM vendor. */
export type AiProvider = {
  /** Resolves with schema-valid data or throws an AppError. */
  /**
   * Resolves once the service has accepted the request, and then yields the answer piece by piece.
   * Both steps can throw an AppError.
   */
  streamText: (request: TextRequest) => Promise<AsyncIterable<string>>;
  generateStructured: <Schema extends z.ZodType>(request: StructuredRequest<Schema>) => Promise<z.output<Schema>>;
};
