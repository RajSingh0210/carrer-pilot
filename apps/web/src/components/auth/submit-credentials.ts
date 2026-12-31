import type { FieldValues, UseFormReturn } from "react-hook-form";
import { apiFetch } from "@/lib/api-client";
import { showApiError } from "@/lib/form-errors";

/** Posts the form and puts any failure on the field, or the form, it belongs to. */
export const submitCredentials = async <Values extends FieldValues>(
  path: string,
  values: Values,
  form: Pick<UseFormReturn<Values>, "setError">,
): Promise<boolean> => {
  try {
    await apiFetch(path, { method: "POST", body: values });
    return true;
  } catch (error) {
    showApiError(error, form.setError, (field) => (field in values ? field : null));
    return false;
  }
};
