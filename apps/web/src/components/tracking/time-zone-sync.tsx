"use client";

import type { CurrentUserResponse } from "@careerpilot/shared-types";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ApiError, apiFetch } from "@/lib/api-client";

/** Keeps "today" right by telling the API which time zone the browser is in. */
export const TimeZoneSync = ({ timeZone }: { timeZone: string }) => {
  const router = useRouter();

  useEffect(() => {
    const current = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!current || current === timeZone) return;
    apiFetch<CurrentUserResponse>("/auth/me", { method: "PATCH", body: { timeZone: current } }).then(
      () => router.refresh(),
      (error: unknown) => {
        // The page still works with the old time zone, and the next visit tries again.
        if (error instanceof ApiError) console.warn("Could not save the time zone:", error.message);
        else throw error;
      },
    );
  }, [timeZone, router]);

  return null;
};
