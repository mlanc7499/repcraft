"use client";
import * as React from "react";
import Link from "next/link";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/misc";
import { exerciseFrequency, exerciseSeries } from "@/lib/analytics";
import { toDisplayWeight } from "@/lib/units";
import type { Exercise, Workout } from "@/lib/types";
import { useSettings } from "@/store/settings";

/** Estimated 1-rep max over time for one lift: the one picked in Customize, else the most logged. */
export function LiftCard({ workouts, map }: { workouts: Workout[]; map: Map<string, Exercise> }) {
  const { favoriteLiftId, weightUnit } = useSettings();
  const id = React.useMemo(() => {
    if (favoriteLiftId && map.get(favoriteLiftId)) return favoriteLiftId;
    return exerciseFrequency(workouts).map((x) => x.exerciseId).find((e) => map.get(e)?.type === "weight_reps") ?? null;
  }, [favoriteLiftId, workouts, map]);
  const ex = id ? map.get(id) : undefined;
  const data = React.useMemo(() => (ex ? exerciseSeries(workouts, ex.id, ex.type).filter((p) => p.best1rm > 0).slice(-20).map((p) => ({ date: p.date, v: Math.round(toDisplayWeight(p.best1rm, weightUnit) * 10) / 10 })) : []), [ex, workouts, weightUnit]);
  if (!ex || data.length < 2) {
    return <Card className="p-4 text-[14px] text-muted" data-testid="lift-card">Log a lift a couple of times and its progress shows here.</Card>;
  }
  const first = data[0].v, last = data[data.length - 1].v;
  const change = Math.round((last - first) * 10) / 10;
  return (
    <Card className="p-4" data-testid="lift-card">
      <div className="flex items-baseline justify-between gap-2">
        <Link href={`/exercise?id=${encodeURIComponent(ex.id)}`} className="truncate text-[15px] font-semibold">{ex.name}</Link>
        <div className="shrink-0 text-[13px] text-muted">est. 1RM <span className="font-semibold text-foreground tabular">{last} {weightUnit}</span> <span className={change >= 0 ? "text-success" : "text-warning"}>{change >= 0 ? "+" : ""}{change}</span></div>
      </div>
      <div className="mt-2 h-28">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="date" hide />
            <YAxis domain={["dataMin - 2", "dataMax + 2"]} hide />
            <Tooltip formatter={(v) => [`${v} ${weightUnit}`, "est. 1RM"]} labelFormatter={(t) => new Date(Number(t)).toLocaleDateString()} contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
            <Line type="monotone" dataKey="v" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: "var(--accent)" }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="text-[11px] text-muted">Last {data.length} sessions · estimated from your best set each time (Epley)</div>
    </Card>
  );
}
