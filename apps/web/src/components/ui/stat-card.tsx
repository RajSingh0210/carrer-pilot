export type Stat = { label: string; value: string; detail: string };

/** Figures on one line, divided by hairlines rather than boxed. */
export const StatRow = ({ stats }: { stats: Stat[] }) => (
  <dl className="grid grid-cols-2 border-y xl:grid-cols-4">
    {stats.map(({ label, value, detail }) => (
      <div key={label} className="flex flex-col py-5 pr-4 max-xl:nth-[n+3]:border-t xl:not-first:border-l xl:not-first:pl-7 max-xl:even:border-l max-xl:even:pl-5">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="mt-1.5 text-3xl font-light tracking-tight tabular-nums">{value}</dd>
        <dd className="mt-1 text-sm text-muted-foreground tabular-nums">{detail}</dd>
      </div>
    ))}
  </dl>
);
