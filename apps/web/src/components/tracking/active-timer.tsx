"use client";

import type { StudySession } from "@careerpilot/shared-types";
import { LONG_SESSION_SECONDS } from "@careerpilot/validation";
import { Pause, Play, Square } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { formatClock, formatStudyTime } from "@/lib/format";
import { useRefreshingAction } from "@/lib/use-refreshing-action";
import { cn } from "@/lib/utils";

/** Counts on from the server's measurement. Uses the clock, so a sleeping laptop does not slow it down. */
const useElapsedSeconds = ({ activeSeconds, status }: StudySession): number => {
  const [elapsed, setElapsed] = useState(activeSeconds);
  useEffect(() => {
    if (status !== "RUNNING") return;
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsed(activeSeconds + Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [activeSeconds, status]);
  return elapsed;
};

type CorrectionProps = { elapsed: number; isBusy: boolean; onSave: (seconds: number) => void };

const CorrectionForm = ({ elapsed, isBusy, onSave }: CorrectionProps) => {
  const [minutes, setMinutes] = useState("");
  const seconds = Math.round(Number(minutes) * 60);
  const isValid = minutes !== "" && seconds >= 0 && seconds <= elapsed;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isValid) onSave(seconds);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 border-t pt-4">
      <FormField
        id="studiedMinutes"
        label={`This timer ran for ${formatStudyTime(elapsed)}. How many minutes did you study?`}
        type="number"
        min={0}
        max={Math.floor(elapsed / 60)}
        value={minutes}
        onChange={(event) => setMinutes(event.target.value)}
      />
      <Button type="submit" disabled={!isValid || isBusy}>
        Save time
      </Button>
    </form>
  );
};

export const ActiveTimer = ({ session }: { session: StudySession }) => {
  const elapsed = useElapsedSeconds(session);
  const { isBusy, error, run } = useRefreshingAction();
  const [isCorrecting, setIsCorrecting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const isRunning = session.status === "RUNNING";
  const path = `/study-sessions/${session.id}`;

  const send = (action: "pause" | "resume" | "stop", body?: { activeSeconds: number }) =>
    void run(() => apiFetch(`${path}/${action}`, { method: "POST", body }));
  const discard = () => void run(() => apiFetch(path, { method: "DELETE" }));
  const stop = () => (elapsed >= LONG_SESSION_SECONDS ? setIsCorrecting(true) : send("stop"));

  return (
    <section aria-label="Study timer" className="glass-float sticky top-3 z-10 mb-6 grid gap-4 rounded-lg px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
        <p role="timer" className={cn("text-3xl font-light tabular-nums", isRunning && "text-lamp")}>
          {formatClock(elapsed)}
        </p>
        <p className="min-w-0 flex-1 basis-32">
          <span className="block truncate font-medium">{session.task?.title ?? "Study without a task"}</span>
          <span className="text-sm text-muted-foreground">{isRunning ? "Running" : "Paused"}</span>
        </p>
        <div className="flex flex-wrap gap-2 max-sm:[&_svg]:hidden">
          <Button variant="secondary" size="sm" disabled={isBusy} onClick={() => send(isRunning ? "pause" : "resume")}>
            {isRunning ? <Pause aria-hidden /> : <Play aria-hidden />}
            {isRunning ? "Pause" : "Resume"}
          </Button>
          <Button size="sm" disabled={isBusy} onClick={stop}>
            <Square aria-hidden /> Stop and save
          </Button>
          <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => (isConfirming ? discard() : setIsConfirming(true))}>
            {isConfirming ? "Discard this time?" : "Discard"}
          </Button>
        </div>
      </div>
      {isCorrecting && <CorrectionForm elapsed={elapsed} isBusy={isBusy} onSave={(activeSeconds) => send("stop", { activeSeconds })} />}
      <FormError message={error?.message} />
    </section>
  );
};
