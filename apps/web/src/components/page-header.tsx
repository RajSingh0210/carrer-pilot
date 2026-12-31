import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: ReactNode;
  /** The page this one belongs to. */
  parent?: { href: string; label: string };
  actions?: ReactNode;
};

export const PageHeader = ({ title, description, parent, actions }: PageHeaderProps) => (
  <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
    <div className="grid min-w-0 justify-items-start gap-2">
      {parent && (
        <Link href={parent.href} className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />
          {parent.label}
        </Link>
      )}
      <h1 className="max-w-full text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.1] font-light tracking-[-0.015em] break-words">{title}</h1>
      {description && <div className="max-w-prose text-muted-foreground">{description}</div>}
    </div>
    {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
  </header>
);
