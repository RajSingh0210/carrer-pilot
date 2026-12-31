"use client";

import { Play } from "lucide-react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useRefreshingAction } from "@/lib/use-refreshing-action";

type StartTimerButtonProps = {
  taskId: string | null;
  label: string;
  /** The page's most important action. */
  isMain?: boolean;
};

export const StartTimerButton = ({ taskId, label, isMain = false }: StartTimerButtonProps) => {
  const { isBusy, error, run } = useRefreshingAction();
  const start = () => void run(() => apiFetch("/study-sessions/start", { method: "POST", body: { taskId } }));
  return (
    <div className="grid justify-items-start gap-3">
      <Button variant={isMain ? "default" : "secondary"} size={isMain ? "lg" : "sm"} disabled={isBusy} onClick={start}>
        <Play aria-hidden /> {label}
      </Button>
      <FormError message={error?.message} />
    </div>
  );
};
