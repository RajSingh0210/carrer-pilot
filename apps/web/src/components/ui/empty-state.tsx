import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = { icon: LucideIcon; title: string; text?: ReactNode; children?: ReactNode; className?: string };

/** Says why there is nothing here, and what would change that. */
export const EmptyState = ({ icon: Icon, title, text, children, className }: EmptyStateProps) => (
  <div className={cn("grid justify-items-start gap-4 py-4", className)}>
    <Icon className="size-6 text-muted-foreground" strokeWidth={1.25} aria-hidden />
    <div>
      <p className="text-lg">{title}</p>
      {text && <div className="mt-1 max-w-md text-muted-foreground">{text}</div>}
    </div>
    {children}
  </div>
);
