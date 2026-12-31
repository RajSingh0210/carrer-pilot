import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./control-styles";

/** The native control: it works with keyboards, screen readers and phones without extra code. `className` sizes it. */
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <span className={cn("relative block h-11 w-full min-w-0 text-base", className)}>
    <select data-slot="select" className={cn(controlStyles, "h-full cursor-pointer appearance-none truncate pr-9 [font-size:inherit] disabled:cursor-default")} {...props} />
    <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
  </span>
);
