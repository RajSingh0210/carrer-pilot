import type { ReactNode } from "react";
import { CardTitle } from "./glass-card";

type SectionHeaderProps = { title: string; description?: ReactNode; action?: ReactNode };

/** The top of a section: what it holds, and one way on. */
export const SectionHeader = ({ title, description, action }: SectionHeaderProps) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
    <div className="min-w-0">
      <CardTitle>{title}</CardTitle>
      {description && <div className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</div>}
    </div>
    {action}
  </div>
);
