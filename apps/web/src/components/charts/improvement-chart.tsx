"use client";

import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFrame } from "./chart-frame";
import { ChartTooltip, GRID, hoveredRow, TICK } from "./chart-theme";

export type Improvement = { name: string; first: number; latest: number };

const ROW_HEIGHT = 58;
const AXIS_HEIGHT = 34;
/** Recharts leaves out the label of a bar without any length, so a score of 0 keeps a sliver. */
const SHORTEST_BAR = 2;

const describeChange = ({ first, latest }: Improvement): string => {
  if (first === latest) return "No change";
  return latest > first ? `Up ${latest - first}` : `Down ${first - latest}`;
};

const LegendItem = ({ color, label }: { color: string; label: string }) => (
  <span className="inline-flex items-center gap-2">
    <span className="size-3 rounded-[3px]" style={{ background: color }} />
    {label}
  </span>
);

/** The first and the latest score of every skill that was assessed again. */
export const ImprovementChart = ({ skills }: { skills: Improvement[] }) => (
  <ChartFrame
    title="Skill improvement"
    description="First and latest score, for skills you assessed more than once."
    columns={["Skill", "First", "Latest", "Change"]}
    rows={skills.map((skill) => [skill.name, String(skill.first), String(skill.latest), describeChange(skill)])}
  >
    <p className="mb-2 flex gap-5 text-sm text-muted-foreground">
      <LegendItem color="var(--chart-muted)" label="First" />
      <LegendItem color="var(--chart-alt)" label="Latest" />
    </p>
    <ResponsiveContainer width="100%" height={skills.length * ROW_HEIGHT + AXIS_HEIGHT}>
      <BarChart data={skills} layout="vertical" barGap={2} margin={{ top: 0, right: 32, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid {...GRID} vertical horizontal={false} />
        <XAxis type="number" domain={[0, 100]} ticks={[0, 50, 100]} tick={TICK} tickLine={false} axisLine={false} />
        <YAxis type="category" dataKey="name" tick={TICK} tickLine={false} axisLine={false} width={104} />
        <Tooltip
          cursor={{ fill: "var(--secondary)" }}
          content={(props) => {
            const skill = hoveredRow<Improvement>(props);
            return skill ? <ChartTooltip title={skill.name} lines={[`First ${skill.first}, latest ${skill.latest}`, describeChange(skill)]} /> : null;
          }}
        />
        <Bar dataKey="first" minPointSize={SHORTEST_BAR} fill="var(--chart-muted)" radius={[0, 4, 4, 0]} barSize={12}>
          <LabelList dataKey="first" position="right" fill="var(--muted-foreground)" fontSize={12} />
        </Bar>
        <Bar dataKey="latest" minPointSize={SHORTEST_BAR} fill="var(--chart-alt)" radius={[0, 4, 4, 0]} barSize={12}>
          <LabelList dataKey="latest" position="right" fill="var(--foreground)" fontSize={12} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </ChartFrame>
);
