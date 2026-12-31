"use client";

import Link from "next/link";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";
import { LinkProblem } from "./link-problem";
import { useLinkToken } from "./use-link-token";

const EXPIRED = "This link has expired or was already used. Request a new one in settings.";

/** Waits for a click, because mail scanners open links and would use them up. */
export const VerifyEmail = () => {
  const token = useLinkToken();
  const { isBusy, error, run } = useAction();
  const [isVerified, setIsVerified] = useState(false);

  if (isVerified) {
    return (
      <div className="grid justify-items-start gap-5">
        <p role="status">Your email address is verified.</p>
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    );
  }
  if (token === "" || error?.code === "LINK_INVALID") return <LinkProblem message={EXPIRED} href="/settings" label="Open settings" />;

  const verify = () => void run(() => apiFetch<void>("/account/email/verify", { method: "POST", body: { token } })).then(setIsVerified);
  return (
    <div className="grid justify-items-start gap-5">
      <p className="text-muted-foreground">Confirm that this address is yours. You need it to reset a forgotten password.</p>
      <FormError message={error?.message} />
      <Button className="h-11" disabled={isBusy || token === null} onClick={verify}>
        {isBusy ? "Verifying…" : "Verify email"}
      </Button>
    </div>
  );
};
