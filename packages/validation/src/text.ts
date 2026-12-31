import { z } from "zod";

/** Trimmed text without NUL characters, which PostgreSQL cannot store. */
export const text = (max: number) =>
  z
    .string()
    .overwrite((value) => value.replaceAll("\0", "").trim())
    .max(max, `Use ${max} characters or fewer`);

export const requiredText = (max: number, message: string) => text(max).min(1, message);
