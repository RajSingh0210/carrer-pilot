import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createGroqProvider } from "../src/ai/groq-provider";

/** The real SDK talks to a local server that imitates Groq's chat completions endpoint. */
let server: Server | undefined;
afterEach(() => server?.close());

const respondWith = async (status: number, body: object, headers: Record<string, string> = {}) => {
  const requests: Record<string, unknown>[] = [];
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => (raw += chunk.toString()));
    req.on("end", () => {
      requests.push({ url: req.url, authorization: req.headers.authorization, ...JSON.parse(raw) });
      res.writeHead(status, { "Content-Type": "application/json", ...headers }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const provider = createGroqProvider({ apiKey: "test-key", model: "test-model", baseURL: `http://127.0.0.1:${port}` });
  return { provider, requests };
};

const collect = async (stream: AsyncIterable<string>): Promise<string[]> => {
  const pieces: string[] = [];
  for await (const piece of stream) pieces.push(piece);
  return pieces;
};
const completion = (content: string | null, finishReason = "stop") => ({
  id: "c1", object: "chat.completion", created: 0, model: "test-model",
  choices: [{ index: 0, finish_reason: finishReason, message: { role: "assistant", content } }],
});
const request = {
  name: "answer",
  schema: z.object({ value: z.number().nullable() }),
  instructions: "Rules",
  input: "Data",
  maxOutputTokens: 500,
};

describe("Groq provider", () => {
  it("asks for strict structured output and returns validated data", async () => {
    const { provider, requests } = await respondWith(200, completion('{"value":4}'));
    await expect(provider.generateStructured(request)).resolves.toEqual({ value: 4 });
    expect(requests).toMatchObject([
      {
        url: "/openai/v1/chat/completions",
        authorization: "Bearer test-key",
        model: "test-model",
        messages: [{ role: "system", content: "Rules" }, { role: "user", content: "Data" }],
        max_completion_tokens: 500,
        response_format: {
          type: "json_schema",
          json_schema: { name: "answer", strict: true, schema: { required: ["value"], additionalProperties: false } },
        },
      },
    ]);
  });

  it.each([
    ["data that breaks the schema", 200, completion('{"value":"four"}')],
    ["text that is not JSON", 200, completion("Sure! Here you go")],
    ["an empty answer", 200, completion(null)],
    ["an answer that was cut off", 200, completion('{"value":4}', "length")],
    ["an invalid key", 401, { error: { message: "Invalid API Key: test-key" } }],
  ])("turns %s into a safe error", async (_label, status, body) => {
    const { provider } = await respondWith(status, body);
    const error = await provider.generateStructured(request).catch((cause: unknown) => cause);
    expect(error).toMatchObject({ status: 502, code: "AI_UNAVAILABLE" });
    expect(String(error)).not.toContain("test-key");
  });

  it("reports a rate limit at once instead of waiting and retrying", async () => {
    const { provider, requests } = await respondWith(429, { error: { message: "Rate limit" } }, { "retry-after": "30" });
    await expect(provider.generateStructured(request)).rejects.toMatchObject({ status: 503, code: "AI_RATE_LIMITED", retryAfterSeconds: 30 });
    expect(requests).toHaveLength(1);
  });

  describe("streaming", () => {
    const textRequest = { name: "chat", instructions: "Rules", messages: [{ role: "user" as const, content: "Hi" }], maxOutputTokens: 100 };
    const streamOf = async (chunks: [text: string, finishReason: string | null][]) => {
      server = createServer((_req, res) => {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        for (const [content, finish_reason] of chunks) res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason }] })}\n\n`);
        res.end("data: [DONE]\n\n");
      });
      await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      return createGroqProvider({ apiKey: "k", model: "m", baseURL: `http://127.0.0.1:${port}` }).streamText(textRequest);
    };

    it("yields the text piece by piece", async () => {
      expect(await collect(await streamOf([["Hel", null], ["lo", null], ["", "stop"]]))).toEqual(["Hel", "lo"]);
    });

    it("says when an answer reached its limit", async () => {
      expect((await collect(await streamOf([["Long", null], ["", "length"]]))).join("")).toContain("reached its length limit");
    });

    it.each([["broken off", [["Hel", null]]], ["empty", [["", "stop"]]]] as [string, [string, string | null][]][])("rejects an answer that is %s", async (_label, chunks) => {
      await expect(collect(await streamOf(chunks))).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
    });

    it("reports a refusal before the answer starts", async () => {
      const { provider } = await respondWith(429, { error: { message: "Rate limit" } }, { "retry-after": "30" });
      await expect(provider.streamText(textRequest)).rejects.toMatchObject({ code: "AI_RATE_LIMITED" });
    });
  });

  it("says when the text is too long for the plan", async () => {
    const { provider } = await respondWith(413, { error: { message: "Request too large" } });
    await expect(provider.generateStructured(request)).rejects.toMatchObject({ message: expect.stringContaining("too long") });
  });
});
