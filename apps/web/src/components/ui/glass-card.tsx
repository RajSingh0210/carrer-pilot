import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The surface everything sits on. `isRaised` lifts it under the pointer, for cards that lead somewhere. */
export const GlassCard = ({ className, isRaised = false, ...props }: ComponentProps<"section"> & { isRaised?: boolean }) => (
  <section
    data-slot="card"
    className={cn("glass min-w-0 rounded-lg p-5 text-card-foreground sm:p-6", isRaised && "transition-colors duration-200 hover:bg-accent", className)}
    {...props}
  />
);

export const CardTitle = ({ className, ...props }: ComponentProps<"h2">) => (
  <h2 data-slot="card-title" className={cn("text-xl font-normal", className)} {...props} />
);
