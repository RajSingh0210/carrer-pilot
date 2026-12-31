import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "./api-client";

/**
 * Shows an API failure in a form. `toFormField` maps an API field path to the form's own field
 * name, or null when the form has no such field. Messages without a field go above the form.
 */
export const showApiError = <Values extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<Values>,
  toFormField: (apiField: string) => string | null,
): void => {
  if (!(error instanceof ApiError)) throw error;
  const matched = Object.entries(error.fields).flatMap(([apiField, messages]) => {
    const field = toFormField(apiField);
    return field ? [{ field, message: messages[0] }] : [];
  });
  for (const { field, message } of matched) setError(field as Path<Values>, { message });
  if (matched.length === 0) setError("root", { message: error.message });
};

/** `personal.fullName` becomes `fullName`. Fields of other sections do not match. */
export const withoutPrefix = (prefix: string) => (field: string) =>
  field.startsWith(`${prefix}.`) ? field.slice(prefix.length + 1) : null;
