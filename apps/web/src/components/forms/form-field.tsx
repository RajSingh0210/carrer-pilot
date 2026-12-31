import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type FieldInfo = { id: string; label: string; hint?: string; error?: string };
type ControlProps = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

type FieldShellProps = FieldInfo & { children: (control: ControlProps) => ReactNode };

/** Label, control and message, wired together for assistive technology. */
const FieldShell = ({ id, label, hint, error, children }: FieldShellProps) => {
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": message ? messageId : undefined })}
      {message && (
        <p id={messageId} className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {message}
        </p>
      )}
    </div>
  );
};

export const FormField = ({ id, label, hint, error, ...props }: FieldInfo & ComponentProps<"input">) => (
  <FieldShell {...{ id, label, hint, error }}>{(control) => <Input {...control} {...props} />}</FieldShell>
);

export const SelectField = ({ id, label, hint, error, ...props }: FieldInfo & ComponentProps<"select">) => (
  <FieldShell {...{ id, label, hint, error }}>{(control) => <Select {...control} {...props} />}</FieldShell>
);

export const TextareaField = ({ id, label, hint, error, ...props }: FieldInfo & ComponentProps<"textarea">) => (
  <FieldShell {...{ id, label, hint, error }}>{(control) => <Textarea {...control} {...props} />}</FieldShell>
);
