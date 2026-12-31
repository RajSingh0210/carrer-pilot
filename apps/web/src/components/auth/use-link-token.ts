"use client";

import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** The token after "#" in an emailed link. Null until the browser has read the address. */
export const useLinkToken = (): string | null =>
  useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => null);
