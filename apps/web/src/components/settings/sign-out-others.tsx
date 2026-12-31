"use client";

import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

export const SignOutOthers = () => {
  const { isBusy, error, run } = useAction();
  const [isDone, setIsDone] = useState(false);
  const signOut = () => void run(() => apiFetch<void>("/account/sign-out-others", { method: "POST" })).then(setIsDone);

  return (
    <div className="grid justify-items-start gap-3">
      <FormError message={error?.message} />
      <Button variant="secondary" disabled={isBusy} onClick={signOut}>
        {isBusy ? "Signing out…" : "Sign out other devices"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {isDone && "Only this browser is signed in now."}
      </p>
    </div>
  );
};
