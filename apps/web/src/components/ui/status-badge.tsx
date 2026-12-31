import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-0.5 text-[0.8125rem] leading-5 whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-secondary text-muted-foreground",
      active: "bg-lamp text-lamp-foreground",
      info: "bg-highlight/10 text-highlight",
      success: "bg-success/10 text-success",
      warning: "bg-warning/10 text-warning",
      danger: "bg-destructive/10 text-destructive",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

/** A state in a word. The words carry the meaning, and the colour only supports them. */
export const StatusBadge = ({ tone, className, ...props }: ComponentProps<"span"> & { tone?: BadgeTone }) => <span className={cn(badgeVariants({ tone }), className)} {...props} />;
