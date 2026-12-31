import { toFieldErrors } from "@careerpilot/validation";
import { z } from "zod";
import { AppError } from "../lib/errors";

/** Returns the parsed body, so handlers never touch unvalidated input. */
export const parseBody = <Schema extends z.ZodType>(schema: Schema, body: unknown): z.output<Schema> => {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppError(400, "VALIDATION_ERROR", "Check the highlighted fields.", toFieldErrors(result.error));
  }
  return result.data;
};

/** A malformed id cannot match anything, so it gets the same 404 as an unknown one. */
export const parseId = (value: unknown): string => {
  const result = z.uuid().safeParse(value);
  if (!result.success) throw new AppError(404, "NOT_FOUND", "That item doesn't exist.");
  return result.data;
};
