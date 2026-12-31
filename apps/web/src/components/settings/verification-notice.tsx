"use client";

import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

export const VerificationNotice = ({ email }: { email: string }) => {
  const { isBusy, error, run } = useAction();
  const [isSent, setIsSent] = useState(false);
  const resend = () => void run(() => apiFetch<void>("/account/email/resend", { method: "POST" })).then(setIsSent);

  return (
    <div className="grid justify-items-start gap-3">
      <p role="status">{isSent ? `A new link is on its way to ${email}.` : `Open the link we sent to ${email} to verify your address.`}</p>
      <FormError message={error?.message} />
      {!isSent && (
        <Button variant="secondary" size="sm" disabled={isBusy} onClick={resend}>
          {isBusy ? "Sending…" : "Send a new link"}
        </Button>
      )}
    </div>
  );
};
