"use client";

import { useId } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFrame } from "./chart-frame";
import { CHART_HEIGHT, ChartTooltip, GRID, hoveredRow, TICK } from "./chart-theme";

export type ChartPoint = {
  /** Unique, because it also heads a row of the table. */
  label: string;
  /** Null leaves a gap, because nothing was recorded. */
  value: number | null;
  /** The value in words, for the tooltip and the table. */
  display: string;
};

type TrendChartProps = {
  title: string;
  description?: string;
  points: ChartPoint[];
  kind: "bars" | "area";
  /** Top of the scale. */
  max: number;
  formatTick: (value: number) => string;
  labelHeading?: string;
  valueHeading: string;
  color?: string;
};

/** One series over time. */
export const TrendChart = ({ title, description, points, kind, max, formatTick, labelHeading = "Date", valueHeading, color = "var(--chart)" }: TrendChartProps) => {
  const gradient = useId();
  return (
    <ChartFrame title={title} description={description} columns={[labelHeading, valueHeading]} rows={points.map(({ label, display }) => [label, display])}>
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <ComposedChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={kind === "area" ? 0.35 : 1} />
              <stop offset="1" stopColor={color} stopOpacity={kind === "area" ? 0 : 0.6} />
            </linearGradient>
          </defs>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={false} minTickGap={28} tickMargin={10} />
          <YAxis domain={[0, max]} ticks={[0, max / 2, max]} tickFormatter={formatTick} tick={TICK} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            cursor={kind === "bars" ? { fill: "var(--secondary)" } : { stroke: "var(--input)" }}
            content={(props) => {
              const point = hoveredRow<ChartPoint>(props);
              return point ? <ChartTooltip title={point.label} lines={[point.display]} /> : null;
            }}
          />
          {kind === "bars" ? (
            <Bar dataKey="value" fill={`url(#${gradient})`} radius={[4, 4, 0, 0]} maxBarSize={24} />
          ) : (
            <Area dataKey="value" type="monotone" stroke={color} strokeWidth={2} fill={`url(#${gradient})`} dot={points.length <= 12 && { r: 4, fill: color, strokeWidth: 0 }} activeDot={{ r: 5, stroke: "var(--popover)", strokeWidth: 2 }} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
};
