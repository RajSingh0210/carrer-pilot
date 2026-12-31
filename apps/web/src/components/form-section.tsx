import type { ReactNode } from "react";
import { GlassCard } from "@/components/ui/glass-card";

type FormSectionProps = { title: string; description?: ReactNode; children: ReactNode };

/** One group of controls, with its heading beside them on a wide screen. */
export const FormSection = ({ title, description, children }: FormSectionProps) => (
  <GlassCard className="grid gap-x-10 gap-y-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:p-8">
    <div>
      <h2 className="text-xl font-normal">{title}</h2>
      {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
    </div>
    <div className="grid min-w-0 content-start gap-4">{children}</div>
  </GlassCard>
);
