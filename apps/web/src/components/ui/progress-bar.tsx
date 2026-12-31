import { cn } from "@/lib/utils";

type ProgressBarProps = {
  /** Leave it out where the same number stands beside the bar as text. */
  label?: string;
  value: number;
  max?: number;
  className?: string;
};

export const ProgressBar = ({ label, value, max = 100, className }: ProgressBarProps) => (
  <div
    {...(label ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value } : { "aria-hidden": true })}
    className={cn("h-1 overflow-hidden rounded-full bg-secondary", className)}
  >
    <div
      className="h-full origin-left animate-fill rounded-full bg-progress transition-[width] duration-500"
      style={{ width: `${max === 0 ? 0 : Math.min(100, (value / max) * 100)}%` }}
    />
  </div>
);
