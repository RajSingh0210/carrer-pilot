"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useAction } from "./use-action";

/** Like useAction, and stays busy until the page shows the new data. */
export const useRefreshingAction = () => {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const { isBusy, error, run } = useAction();

  const runAndRefresh = async (action: () => Promise<void>): Promise<boolean> => {
    const succeeded = await run(action);
    if (succeeded) startRefresh(() => router.refresh());
    return succeeded;
  };

  return { isBusy: isBusy || isRefreshing, error, run: runAndRefresh };
};
