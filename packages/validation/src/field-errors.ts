import type { z } from "zod";

/** Groups issues by dotted path, such as `projects.0.name`. */
export const toFieldErrors = (error: z.ZodError): Record<string, string[]> => {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "_root";
    (fields[path] ??= []).push(issue.message);
  }
  return fields;
};
