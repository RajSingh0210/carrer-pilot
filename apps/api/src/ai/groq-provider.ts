import Groq from "groq-sdk";
import { z } from "zod";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";
import { AiRateLimitError, type AiProvider } from "./provider";

const REQUEST_TIMEOUT_MS = 60_000;
/** The SDK's timeout covers only the start of a stream, so a stalled one needs its own. */
const STREAM_TIMEOUT_MS = 90_000;
const LENGTH_NOTE = "\n\n*This answer reached its length limit. Ask me to continue.*";

type GroqConfig = { apiKey: string; model: string; baseURL?: string };

const unavailable = () =>
  new AppError(502, "AI_UNAVAILABLE", "The AI service didn't return a usable answer. Nothing you wrote was lost. Try again.");

const parseRetryAfter = (value: string | null | undefined): number | null => {
  const seconds = Number.parseFloat(value ?? "");
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
};

const toAppError = (status: number | undefined, retryAfter: string | null | undefined): AppError => {
  if (status === 429) return new AiRateLimitError(parseRetryAfter(retryAfter));
  // Groq answers 413 when one request is larger than the plan's tokens-per-minute limit.
  if (status === 413) {
    return new AppError(502, "AI_UNAVAILABLE", "This text is too long for the current AI plan. Nothing you wrote was lost.");
  }
  return unavailable();
};

const toStrictJsonSchema = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _dialect, ...jsonSchema } = z.toJSONSchema(schema);
  return jsonSchema;
};

const parseJson = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

/** The error object can echo user content, so only its type and status are logged. */
const reportFailure = (error: unknown, details: { name: string; model: string }): AppError => {
  const status = error instanceof Groq.APIError ? error.status : undefined;
  const reason = error instanceof Error ? error.name : "unknown";
  logger.error({ event: "ai.request_failed", ...details, status, reason }, "AI request failed");
  return toAppError(status, error instanceof Groq.APIError ? error.headers?.get("retry-after") : null);
};

type ChunkStream = AsyncIterable<Groq.Chat.ChatCompletionChunk> & { controller: AbortController };

async function* readText(stream: ChunkStream, details: { name: string; model: string }): AsyncGenerator<string> {
  const startedAt = Date.now();
  const timer = setTimeout(() => stream.controller.abort(), STREAM_TIMEOUT_MS);
  let finishReason: string | null = null;
  let hasText = false;
  let usage: Groq.CompletionUsage | null | undefined;
  try {
    for await (const chunk of stream) {
      const choice = chunk.choices[0];
      finishReason = choice?.finish_reason ?? finishReason;
      usage = chunk.x_groq?.usage ?? usage;
      const text = choice?.delta.content;
      if (text) {
        hasText = true;
        yield text;
      }
    }
  } catch (error) {
    throw reportFailure(error, details);
  } finally {
    clearTimeout(timer);
  }

  const outcome = { ...details, finishReason, durationMs: Date.now() - startedAt, inputTokens: usage?.prompt_tokens, outputTokens: usage?.completion_tokens };
  // An aborted or broken stream ends without a finish reason.
  if (!hasText || (finishReason !== "stop" && finishReason !== "length")) {
    logger.error({ event: "ai.invalid_output", ...outcome }, "AI output rejected");
    throw unavailable();
  }
  if (finishReason === "length") yield LENGTH_NOTE;
  logger.info({ event: "ai.completed", ...outcome }, "AI request completed");
}

export const createGroqProvider = ({ apiKey, model, baseURL }: GroqConfig): AiProvider => {
  // No automatic retries: after a rate limit the SDK could wait a minute while the user sees nothing.
  const client = new Groq({ apiKey, baseURL, timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 });

  return {
    streamText: async ({ name, instructions, messages, maxOutputTokens }) => {
      try {
        const stream = await client.chat.completions.create({
          model,
          messages: [{ role: "system", content: instructions }, ...messages],
          max_completion_tokens: maxOutputTokens,
          reasoning_effort: "low",
          include_reasoning: false,
          stream: true,
        });
        return readText(stream, { name, model });
      } catch (error) {
        throw reportFailure(error, { name, model });
      }
    },
    generateStructured: async ({ name, schema, instructions, input, maxOutputTokens }) => {
      const startedAt = Date.now();
      let response: Groq.Chat.ChatCompletion;
      try {
        response = await client.chat.completions.create({
          model,
          messages: [
            { role: "system", content: instructions },
            { role: "user", content: input },
          ],
          max_completion_tokens: maxOutputTokens,
          reasoning_effort: "low",
          include_reasoning: false,
          response_format: { type: "json_schema", json_schema: { name, schema: toStrictJsonSchema(schema), strict: true } },
        });
      } catch (error) {
        throw reportFailure(error, { name, model });
      }

      const choice = response.choices[0];
      const details = {
        name,
        model,
        finishReason: choice?.finish_reason,
        durationMs: Date.now() - startedAt,
        inputTokens: response.usage?.prompt_tokens,
        outputTokens: response.usage?.completion_tokens,
      };
      // Any other finish reason, such as "length", means the JSON is incomplete.
      const result =
        choice?.finish_reason === "stop" ? schema.safeParse(parseJson(choice.message.content ?? "")) : null;
      if (!result?.success) {
        logger.error({ event: "ai.invalid_output", ...details }, "AI output rejected");
        throw unavailable();
      }
      logger.info({ event: "ai.completed", ...details }, "AI request completed");
      return result.data;
    },
  };
};
