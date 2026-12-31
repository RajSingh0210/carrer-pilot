"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api-client";

type SaveState = { status: "saved" | "saving" | "failed"; message: string | null };

/**
 * Sends changed answers one request at a time, in order. Answers that fail to save are kept and
 * sent again with the next change.
 */
export const useAutosave = (path: string) => {
  const unsent = useRef<Record<string, string>>({});
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const [state, setState] = useState<SaveState>({ status: "saved", message: null });

  const send = async (): Promise<boolean> => {
    const answers = unsent.current;
    if (Object.keys(answers).length === 0) return true;
    unsent.current = {};
    setState({ status: "saving", message: null });
    try {
      await apiFetch(`${path}/answers`, { method: "PUT", body: { answers } });
      setState({ status: "saved", message: null });
      return true;
    } catch (error) {
      unsent.current = { ...answers, ...unsent.current };
      setState({ status: "failed", message: error instanceof ApiError ? error.message : "Saving failed." });
      return false;
    }
  };

  /** Resolves to true once every answer recorded so far is stored. */
  const flush = (): Promise<boolean> => {
    queue.current = queue.current.then(send);
    return queue.current;
  };

  const record = (questionId: string, answer: string) => {
    unsent.current = { ...unsent.current, [questionId]: answer };
  };

  useEffect(() => {
    const warnAboutUnsaved = (event: BeforeUnloadEvent) => {
      if (Object.keys(unsent.current).length > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warnAboutUnsaved);
    return () => window.removeEventListener("beforeunload", warnAboutUnsaved);
  }, []);

  return { state, record, flush };
};
