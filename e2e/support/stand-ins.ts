import { createServer, type ServerResponse } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { LIMIT_MESSAGE, MENTOR_ANSWER, writeAnswer } from "./ai-answers";
import { PORTS } from "./config";

/** Local replacements for Groq and a mail server, plus a control address for the tests. */

type GroqRequest = { stream?: boolean; messages: { content: string }[]; response_format?: { json_schema: { name: string } } };
export type Mail = { to: string; subject: string; text: string };

const mails: Mail[] = [];
const groqRequests: GroqRequest[] = [];

const readBody = async (request: AsyncIterable<Buffer>): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
};
const sendJson = (response: ServerResponse, status: number, body: unknown, headers = {}) =>
  response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));

const base = { id: "stand-in", created: 0, model: "stand-in" };

const streamAnswer = async (response: ServerResponse) => {
  response.writeHead(200, { "content-type": "text/event-stream" });
  const send = (delta: object, finish_reason: string | null = null) =>
    response.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  for (const content of MENTOR_ANSWER) {
    send({ content });
    await wait(300);
  }
  send({}, "stop");
  response.end("data: [DONE]\n\n");
};

createServer(async (request, response) => {
  const body = JSON.parse(await readBody(request)) as GroqRequest;
  if (body.messages.at(-1)?.content === LIMIT_MESSAGE) return sendJson(response, 429, { error: { message: "limit" } }, { "retry-after": "120" });
  groqRequests.push(body);
  if (body.stream) return streamAnswer(response);
  const name = body.response_format?.json_schema.name ?? "";
  const content = JSON.stringify(writeAnswer(name, body.messages[1]?.content ?? ""));
  return sendJson(response, 200, { ...base, object: "chat.completion", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] });
}).listen(PORTS.groq);

const decodeQuotedPrintable = (text: string) =>
  text.replace(/=\r?\n/g, "").replace(/(?:=[0-9A-F]{2})+/g, (hex) => Buffer.from(hex.replaceAll("=", ""), "hex").toString());

const parseMail = (raw: string): Mail => {
  const [head = "", ...rest] = raw.split("\r\n\r\n");
  const header = (name: string) => new RegExp(`^${name}: (.*)$`, "mi").exec(head)?.[1] ?? "";
  const text = rest.join("\r\n\r\n");
  return { to: header("To"), subject: header("Subject"), text: /quoted-printable/i.test(head) ? decodeQuotedPrintable(text) : text };
};

createTcpServer((socket) => {
  let received = "";
  let isData = false;
  socket.write("220 stand-in\r\n");
  socket.on("data", (chunk) => {
    received += chunk.toString();
    for (;;) {
      const end = isData ? "\r\n.\r\n" : "\r\n";
      const index = received.indexOf(end);
      if (index < 0) return;
      const part = received.slice(0, index);
      received = received.slice(index + end.length);
      if (isData) mails.push(parseMail(part));
      isData = !isData && part === "DATA";
      socket.write(isData ? "354 go\r\n" : part === "QUIT" ? "221 bye\r\n" : "250 ok\r\n");
    }
  });
  socket.on("error", () => socket.destroy());
}).listen(PORTS.smtp);

createServer((request, response) => {
  if (request.url === "/mails") return sendJson(response, 200, mails);
  if (request.url === "/groq-requests") return sendJson(response, 200, groqRequests);
  return sendJson(response, 200, { status: "ok" });
}).listen(PORTS.control);
