"use client";

import { useState } from "react";
import { ApiError } from "./api-client";

/** Busy and error state for a button that calls the API. `run` resolves to true on success. */
export const useAction = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const run = async (action: () => Promise<void>): Promise<boolean> => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause;
      setError(cause);
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, error, run };
};
