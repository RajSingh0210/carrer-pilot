"use client";

import { useSyncExternalStore, type ComponentProps } from "react";

const subscribeToNothing = () => () => {};
const useIsHydrated = () => useSyncExternalStore(subscribeToNothing, () => true, () => false);

/**
 * A form whose fields stay disabled until React is running. Otherwise text typed while the page
 * loads would be mixed with, or replaced by, the saved values.
 */
export const Form = ({ children, ...props }: ComponentProps<"form">) => {
  const isHydrated = useIsHydrated();
  return (
    <form noValidate {...props}>
      <fieldset disabled={!isHydrated} className="contents">
        {children}
      </fieldset>
    </form>
  );
};
