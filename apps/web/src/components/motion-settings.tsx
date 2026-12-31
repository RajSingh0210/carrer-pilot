"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Movement is left out for people who ask their device for less of it. */
export const MotionSettings = ({ children }: { children: ReactNode }) => (
  <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: "easeOut" }}>
    {children}
  </MotionConfig>
);
