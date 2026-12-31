"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";

export const LogoutButton = () => {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logOut = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await apiFetch<void>("/auth/logout", { method: "POST" });
      router.replace("/login");
      // Drops cached pages so Back cannot show the previous user's data.
      router.refresh();
    } catch (cause) {
      setIsBusy(false);
      setError(cause instanceof ApiError ? cause.message : "Logging out failed. Try again.");
    }
  };

  return (
    <div className="grid gap-1">
      <Button variant="ghost" size="sm" onClick={logOut} disabled={isBusy} className="w-full justify-start px-3">
        {isBusy ? "Logging out…" : "Log out"}
      </Button>
      {error && (
        <p role="alert" className="px-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};
