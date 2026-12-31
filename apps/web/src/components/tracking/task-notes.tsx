"use client";

import type { DailyTask } from "@careerpilot/shared-types";
import { MAX_TASK_NOTES_LENGTH } from "@careerpilot/validation";
import { useState, type FormEvent } from "react";
import { Form } from "@/components/forms/form";
import { TextareaField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useRefreshingAction } from "@/lib/use-refreshing-action";

export const TaskNotes = ({ task }: { task: DailyTask }) => {
  const { isBusy, error, run } = useRefreshingAction();
  const [notes, setNotes] = useState(task.notes);
  const isChanged = notes.trim() !== task.notes;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => apiFetch(`/tasks/${task.id}/notes`, { method: "PUT", body: { notes } }));
  };

  return (
    <Form onSubmit={onSubmit} className="grid gap-3">
      <TextareaField
        id={`notes-${task.id}`}
        label="Your notes"
        maxLength={MAX_TASK_NOTES_LENGTH}
        value={notes}
        error={error?.message}
        onChange={(event) => setNotes(event.target.value)}
      />
      {isChanged && (
        <Button type="submit" size="sm" variant="secondary" className="justify-self-start" disabled={isBusy}>
          {isBusy ? "Saving…" : "Save notes"}
        </Button>
      )}
    </Form>
  );
};
