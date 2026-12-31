import type { ApiErrorBody } from "@careerpilot/shared-types";
import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import { AppError } from "../lib/errors";

export const notFoundHandler: RequestHandler = (req) => {
  throw new AppError(404, "NOT_FOUND", `No route for ${req.method} ${req.path}`);
};

const hasHttpStatus = (error: unknown): error is Error & { status: number; type?: string } =>
  error instanceof Error && "status" in error && typeof error.status === "number";

/** Maps errors thrown by Express and its body parser onto our error codes. */
const fromHttpError = (error: unknown): AppError | null => {
  if (!hasHttpStatus(error) || error.status < 400 || error.status >= 500) return null;
  if (error.type === "entity.parse.failed") {
    return new AppError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
  if (error.type === "entity.too.large") {
    return new AppError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }
  return new AppError(error.status, "BAD_REQUEST", "The request could not be processed.");
};

/** Turns any error into a response that is safe to show. Unexpected ones are logged here. */
export const toErrorBody = (error: unknown, req: Request): { status: number; body: ApiErrorBody } => {
  const known = error instanceof AppError ? error : fromHttpError(error);
  if (!known) req.log.error({ err: error }, "unhandled error");

  const { status, code, message, fields } =
    known ?? new AppError(500, "INTERNAL_ERROR", "Something went wrong on our side. Try again.");
  return { status, body: { error: { code, message, fields, requestId: String(req.id) } } };
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const { status, body } = toErrorBody(error, req);
  res.status(status).json(body);
};
