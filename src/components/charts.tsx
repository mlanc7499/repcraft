"use client";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface Point { t: number; v: number; label?: string }

const axisProps = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;

function TooltipBox({ active, payload, fmt, dateFmt }: { active?: boolean; payload?: { payload: Point }[]; fmt: (v: number) => string; dateFmt: (t: number) => string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-[12px] shadow-lg">
      <div className="text-muted">{p.label ?? dateFmt(p.t)}</div>
      <div className="text-[14px] font-semibold tabular text-foreground">{fmt(p.v)}</div>
    </div>
  );
}

const shortDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Single-series trend (2px line + soft area, crosshair tooltip). */
export function TrendChart({ data, fmt, height = 200, dateFmt = shortDate, testId }: { data: Point[]; fmt: (v: number) => string; height?: number; dateFmt?: (t: number) => string; testId?: string }) {
  const id = React.useId().replace(/:/g, "");
  if (!data.length) return <div className="grid place-items-center text-[13px] text-muted" style={{ height }}>No data yet</div>;
  return (
    <div style={{ height }} data-testid={testId} role="img" aria-label={`Trend chart with ${data.length} points`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} scale="time" tickFormatter={dateFmt} {...axisProps} minTickGap={28} />
          <YAxis {...axisProps} width={48} tickFormatter={(v: number) => fmt(v).replace(/ [a-z]+$/i, "")} domain={["auto", "auto"]} />
          <Tooltip content={<TooltipBox fmt={fmt} dateFmt={dateFmt} />} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} />
          <Area type="monotone" dataKey="v" stroke="var(--accent)" strokeWidth={2} fill={`url(#g${id})`} dot={data.length < 30 ? { r: 3.5, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 2 } : false} activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Single-series bars per period, with per-bar hover tooltip. */
export function BarTrend({ data, fmt, height = 180, testId }: { data: Point[]; fmt: (v: number) => string; height?: number; testId?: string }) {
  return (
    <div style={{ height }} data-testid={testId} role="img" aria-label={`Bar chart with ${data.length} bars`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }} barCategoryGap={4}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={10} />
          <YAxis {...axisProps} width={48} tickFormatter={(v: number) => fmt(v).replace(/ [a-z]+$/i, "")} allowDecimals={false} />
          <Tooltip content={<TooltipBox fmt={fmt} dateFmt={shortDate} />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="v" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal labelled bars (muscle distribution, frequency). Values are printed, so no tooltip needed. */
export function HBarList({ items, fmt, max }: { items: { label: string; value: number; key?: string }[]; fmt: (v: number) => string; max?: number }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-2.5">
      {items.map((i) => (
        <div key={i.key ?? i.label} className="flex items-center gap-3 text-[13px]" title={`${i.label}: ${fmt(i.value)}`}>
          <div className="w-28 shrink-0 truncate">{i.label}</div>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(i.value / m) * 100}%` }} /></div>
          <div className="w-14 text-right tabular text-muted">{fmt(i.value)}</div>
        </div>
      ))}
    </div>
  );
}
