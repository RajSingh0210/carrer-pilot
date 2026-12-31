import { env } from "../config/env";
import { AppError } from "../lib/errors";
import { createGroqProvider } from "./groq-provider";
import type { AiProvider } from "./provider";

let provider: AiProvider | null = env.GROQ_API_KEY
  ? createGroqProvider({ apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL, baseURL: env.GROQ_BASE_URL })
  : null;

export const isAiConfigured = (): boolean => provider !== null;

export const getAiProvider = (): AiProvider => {
  if (!provider) {
    throw new AppError(503, "AI_NOT_CONFIGURED", "AI features are off. Add GROQ_API_KEY to .env and restart the API.");
  }
  return provider;
};

/** Lets tests run without a network. */
export const setAiProviderForTesting = (replacement: AiProvider | null): void => {
  provider = replacement;
};
