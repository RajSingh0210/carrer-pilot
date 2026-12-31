import type { ReactNode } from "react";
import { GlassCard } from "@/components/ui/glass-card";

type ChartFrameProps = {
  title: string;
  description?: string;
  /** The first column heads the rows. */
  columns: string[];
  rows: string[][];
  children: ReactNode;
};

/** A chart for the eye, and the same numbers as a table for everyone. */
export const ChartFrame = ({ title, description, columns, rows, children }: ChartFrameProps) => (
  <GlassCard>
    <figure className="grid gap-4">
      <figcaption>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </figcaption>
      <div aria-hidden>{children}</div>
      <details>
        <summary className="w-fit cursor-pointer text-sm text-muted-foreground transition-colors hover:text-foreground">Show as a table</summary>
        <div role="region" aria-label={`${title}, as a table`} tabIndex={0} className="mt-3 max-h-72 overflow-auto">
          <table className="w-full max-w-md text-sm tabular-nums">
            <thead>
              <tr className="border-b text-left">
                {columns.map((column, index) => (
                  <th key={column} scope="col" className={index === 0 ? "py-1.5 font-medium" : "py-1.5 text-right font-medium"}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([heading, ...values]) => (
                <tr key={heading} className="border-b">
                  <td className="py-1.5">{heading}</td>
                  {values.map((value, index) => (
                    <td key={columns[index + 1]} className="py-1.5 text-right">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  </GlassCard>
);
