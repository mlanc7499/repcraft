"use client";
import * as React from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, Segmented, SectionTitle } from "@/components/ui/misc";
import { HBarList } from "@/components/charts";
import { BodyMap } from "@/components/body-map";
import { useExercises } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { comparePeriods, muscleDistribution, REGION_ORDER, regionSets, startOfDay } from "@/lib/analytics";
import { formatDuration, formatVolume } from "@/lib/units";
import { cn } from "@/lib/utils";
import type { Workout } from "@/lib/types";
import Link from "next/link";
import { repairOtherMuscles } from "@/lib/relink";

const RANGES = { "7": "7 days", "30": "30 days", "90": "3 months", "365": "12 months" } as const;
type RangeKey = keyof typeof RANGES;
const DAY = 86_400_000;

/** The top of Stats: one range control drives the totals, the body map, the radar and the muscle list. */
export function StatsOverview({ workouts }: { workouts: Workout[] }) {
  const { lookup } = useExercises();
  const { weightUnit: wu } = useSettings();
  const [range, setRange] = React.useState<RangeKey>("30");

  const to = startOfDay(Date.now()) + DAY;
  const from = to - Number(range) * DAY;
  const cmp = comparePeriods(workouts, lookup, from, to);
  const cur = regionSets(cmp.currentWorkouts, lookup);
  const prev = regionSets(cmp.previousWorkouts, lookup);
  const radar = REGION_ORDER.map((r) => ({ region: r, current: cur[r], previous: prev[r] }));
  const perMuscle = muscleDistribution(cmp.currentWorkouts, lookup);
  // Exercises still without a muscle group, so the "Not set" row can say which ones they are.
  const untagged = [...new Set(cmp.currentWorkouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)))]
    .map((id) => ({ id, ex: lookup(id) })).filter((x) => x.ex?.primaryMuscle === "Other");
  React.useEffect(() => { repairOtherMuscles().catch(() => {}); }, [workouts.length]);

  return (
    <>
      <div className="mt-3"><Segmented value={range} onChange={setRange} options={Object.entries(RANGES).map(([value, label]) => ({ value: value as RangeKey, label }))} /></div>
      <div className="mt-3 grid grid-cols-2 gap-2" data-testid="period-tiles">
        <Tile label="Workouts" value={String(cmp.current.workouts)} delta={cmp.current.workouts - cmp.previous.workouts} fmt={(n) => String(n)} />
        <Tile label="Duration" value={formatDuration(cmp.current.durationSec)} delta={cmp.current.durationSec - cmp.previous.durationSec} fmt={(n) => formatDuration(n)} />
        <Tile label="Volume" value={formatVolume(cmp.current.volume, wu)} delta={cmp.current.volume - cmp.previous.volume} fmt={(n) => formatVolume(n, wu)} />
        <Tile label="Sets" value={String(cmp.current.sets)} delta={cmp.current.sets - cmp.previous.sets} fmt={(n) => String(n)} />
      </div>
      <p className="mt-2 text-center text-[12px] text-muted">Last {RANGES[range]}, compared with the {RANGES[range]} before.</p>

      <SectionTitle>Muscles worked · last {RANGES[range]}</SectionTitle>
      <Card className="p-4">
        {cmp.currentWorkouts.length ? <BodyMap muscles={perMuscle} /> : <p className="py-10 text-center text-[14px] text-muted">No workouts in this period.</p>}
      </Card>
      <Card className="mt-3 p-3">
        {cmp.current.sets || cmp.previous.sets ? (
          <>
            <div className="h-64" role="img" aria-label={`Sets per body region, last ${RANGES[range]} compared with the ${RANGES[range]} before`} data-testid="radar">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radar} outerRadius="72%">
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="region" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <PolarRadiusAxis tick={false} axisLine={false} domain={[0, "auto"]} />
                  <Tooltip content={<RadarTip />} />
                  <Radar name="Previous" dataKey="previous" stroke="var(--muted)" fill="var(--muted)" fillOpacity={0.2} strokeWidth={2} isAnimationActive={false} />
                  <Radar name="Current" dataKey="current" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.3} strokeWidth={2} isAnimationActive={false} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-center gap-4 text-[12px] text-muted">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" />Last {RANGES[range]}</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-muted" />The {RANGES[range]} before</span>
            </div>
          </>
        ) : <p className="py-10 text-center text-[14px] text-muted">No workouts in this period or the one before.</p>}
      </Card>

      <SectionTitle>Sets per muscle</SectionTitle>
      <Card className="p-4" data-testid="muscle-list">
        {perMuscle.length ? <HBarList items={perMuscle.map((m) => ({ label: m.muscle === "Other" ? "Not set" : m.muscle, key: m.muscle, value: m.sets }))} fmt={(v) => String(+v.toFixed(1))} /> : <p className="text-center text-[14px] text-muted">Nothing logged yet.</p>}
        <p className="mt-3 text-[11px] text-muted">Working sets; a muscle that only helps counts as half a set.</p>
      </Card>
      {untagged.length > 0 && (
        <Card className="mt-2 p-4 text-[13px]" data-testid="untagged">
          <p className="text-muted">&ldquo;Not set&rdquo; is exercises with no muscle group chosen. Tap one to set it:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {untagged.map((u) => <Link key={u.id} href={`/exercise?id=${encodeURIComponent(u.id)}`} className="rounded-full bg-accent-soft px-3 py-1 font-semibold text-accent">{u.ex!.name}</Link>)}
          </div>
        </Card>
      )}
    </>
  );
}

function RadarTip({ active, payload }: { active?: boolean; payload?: { payload: { region: string; current: number; previous: number } }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 text-[12px] shadow-lg">
      <div className="font-semibold">{p.region}</div>
      <div className="tabular">Now: {+p.current.toFixed(1)} sets</div>
      <div className="tabular text-muted">Before: {+p.previous.toFixed(1)} sets</div>
    </div>
  );
}

function Tile({ label, value, delta, fmt }: { label: string; value: string; delta: number; fmt: (n: number) => string }) {
  const Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  return (
    <Card className="p-3" data-testid={`tile-${label.toLowerCase()}`}>
      <div className="text-[13px] text-muted">{label}</div>
      <div className="text-[20px] font-bold tabular">{value}</div>
      <div className={cn("flex items-center gap-1 text-[12px] font-semibold tabular", delta > 0 ? "text-success" : "text-muted")}>
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span>{delta === 0 ? "Same as before" : `${delta > 0 ? "" : "−"}${fmt(Math.abs(delta))} ${delta > 0 ? "more" : "less"}`}</span>
      </div>
    </Card>
  );
}
