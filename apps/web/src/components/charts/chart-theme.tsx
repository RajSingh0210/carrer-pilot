import type { TooltipContentProps } from "recharts";

export const CHART_HEIGHT = 240;
export const TICK = { fill: "var(--muted-foreground)", fontSize: 12 };
export const GRID = { stroke: "var(--border)", vertical: false } as const;

export const ChartTooltip = ({ title, lines }: { title: string; lines: string[] }) => (
  <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-xl">
    <p className="text-muted-foreground">{title}</p>
    {lines.map((line) => (
      <p key={line} className="font-medium tabular-nums">
        {line}
      </p>
    ))}
  </div>
);

/** The row under the pointer, or nothing. Recharts does not know its type. */
export const hoveredRow = <Row,>({ active, payload }: Pick<TooltipContentProps, "active" | "payload">): Row | undefined =>
  active ? (payload[0]?.payload as Row | undefined) : undefined;
