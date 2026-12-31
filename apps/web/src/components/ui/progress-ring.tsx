import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ProgressRingProps = {
  label: string;
  percent: number;
  /** Shown in the middle. The percentage by default. */
  children?: ReactNode;
  className?: string;
};

const RADIUS = 44;

export const ProgressRing = ({ label, percent, children, className }: ProgressRingProps) => (
    <div role="img" aria-label={`${label}: ${percent}%`} className={cn("relative grid size-28 shrink-0 place-items-center", className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--secondary)" strokeWidth="3" />
        {/* A round end would draw a dot at zero. */}
        {percent > 0 && (
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="var(--lamp)"
            strokeWidth="3"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100 - percent}
            className="animate-ring transition-[stroke-dashoffset] duration-500"
          />
        )}
      </svg>
      <div className="relative text-center">{children ?? <span className="text-2xl font-light tabular-nums">{percent}%</span>}</div>
    </div>
);
