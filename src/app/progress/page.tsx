"use client";
import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { Camera, ChevronLeft, ChevronRight, Flame, Plus, Trash2, Trophy, Columns2 } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, Chip, Empty, SectionTitle, Segmented } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { Input, Label } from "@/components/ui/input";
import { useConfirm } from "@/components/ui/dialog";
import { BarTrend, HBarList, TrendChart } from "@/components/charts";
import { WorkoutCard } from "@/components/workout/workout-card";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import {
  dayKey, exerciseBests, exerciseFrequency, inRange, monthlyTotals, muscleDistribution, startOfMonth, summarize, weekStreak, weeklyTotals, workoutDurationSec,
} from "@/lib/analytics";
import { formatDuration, formatVolume, formatWeight, fromDisplayLength, fromDisplayWeight, toDisplayLength, toDisplayWeight } from "@/lib/units";
import { MEASUREMENTS } from "@/lib/constants";
import { addMeasurement, addPhoto, deleteMeasurement, deletePhoto } from "@/lib/repo";
import { db } from "@/lib/db";
import { cn, fmtDate, resizeImage } from "@/lib/utils";
import type { MeasurementType, ProgressPhoto, Workout } from "@/lib/types";

type Tab = "overview" | "exercises" | "body" | "photos" | "calendar";

function Overview({ workouts }: { workouts: Workout[] }) {
  const { lookup, map, loading: exLoading } = useExercises();
  const { weightUnit: wu, weekStartsOn } = useSettings();
  const [period, setPeriod] = React.useState<"week" | "month">("week");
  const [metric, setMetric] = React.useState<"workouts" | "durationSec" | "volume" | "sets">("workouts");
  const [muscleRange, setMuscleRange] = React.useState<30 | 90 | 0>(30);
  const [year, setYear] = React.useState(new Date().getFullYear());

  const periods = period === "week" ? weeklyTotals(workouts, lookup, 12, Date.now(), weekStartsOn) : monthlyTotals(workouts, lookup, 12);
  const fmt = (v: number) => (metric === "volume" ? formatVolume(fromDisplayWeight(v, wu), wu) : metric === "durationSec" ? `${v} min` : String(v));
  const bars = periods.map((p) => ({
    t: p.start,
    label: period === "week" ? new Date(p.start).toLocaleDateString(undefined, { month: "numeric", day: "numeric" }) : new Date(p.start).toLocaleDateString(undefined, { month: "short" }),
    v: metric === "volume" ? Math.round(toDisplayWeight(p.volume, wu)) : metric === "durationSec" ? Math.round(p.durationSec / 60) : p[metric],
  }));
  const all = summarize(workouts, lookup);
  const streak = weekStreak(workouts, Date.now(), weekStartsOn);
  const muscleWs = muscleRange ? inRange(workouts, Date.now() - muscleRange * 86_400_000, Infinity) : workouts;
  const muscles = muscleDistribution(muscleWs, lookup).slice(0, 12);
  const freq = exerciseFrequency(workouts).slice(0, 8);
  const durations = [...workouts].slice(0, 60).reverse().map((w) => ({ t: w.startedAt, v: Math.round(workoutDurationSec(w) / 60) }));
  const years = [...new Set(workouts.map((w) => new Date(w.startedAt).getFullYear()))].sort((a, b) => b - a);
  const yearWs = inRange(workouts, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime());
  const yearSum = summarize(yearWs, lookup);
  const months = Array.from({ length: 12 }, (_, m) => {
    const from = new Date(year, m, 1).getTime();
    return { m, ...summarize(inRange(yearWs, from, new Date(year, m + 1, 1).getTime()), lookup) };
  }).filter((x) => x.workouts > 0).reverse();

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Card className="p-3"><div className="text-[12px] text-muted">Total workouts</div><div className="text-[22px] font-bold tabular" data-testid="total-workouts">{all.workouts}</div></Card>
        <Card className="p-3"><div className="text-[12px] text-muted">Total volume</div><div className="text-[22px] font-bold tabular">{formatVolume(all.volume, wu)}</div></Card>
        <Card className="p-3"><div className="flex items-center gap-1 text-[12px] text-muted"><Flame className="h-3 w-3 text-warning" />Week streak</div><div className="text-[22px] font-bold tabular">{streak.current} <span className="text-[13px] font-medium text-muted">best {streak.longest}</span></div></Card>
        <Card className="p-3"><div className="text-[12px] text-muted">Avg. duration</div><div className="text-[22px] font-bold tabular">{all.workouts ? formatDuration(all.durationSec / all.workouts) : "–"}</div></Card>
      </div>

      <SectionTitle>Training totals</SectionTitle>
      <Card className="p-4">
        <Segmented value={period} onChange={setPeriod} options={[{ value: "week", label: "Last 12 weeks" }, { value: "month", label: "Last 12 months" }]} />
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {([["workouts", "Workouts"], ["durationSec", "Duration"], ["volume", "Volume"], ["sets", "Sets"]] as const).map(([k, l]) => <Chip key={k} active={metric === k} onClick={() => setMetric(k)}>{l}</Chip>)}
        </div>
        <div className="mt-3"><BarTrend data={bars} fmt={fmt} testId="totals-chart" /></div>
      </Card>

      <SectionTitle action={<div className="flex gap-1">{([30, 90, 0] as const).map((r) => <Chip key={r} className="h-7 px-2.5 text-[12px]" active={muscleRange === r} onClick={() => setMuscleRange(r)}>{r ? `${r}d` : "All"}</Chip>)}</div>}>Muscle distribution (sets)</SectionTitle>
      <Card className="p-4">
        {muscles.length ? <HBarList items={muscles.map((m) => ({ label: m.muscle, value: m.sets }))} fmt={(v) => String(Math.round(v * 10) / 10)} /> : <p className="text-center text-sm text-muted">No sets in this period.</p>}
        <p className="mt-3 text-[11px] text-muted">Working sets; secondary muscles count as half a set.</p>
      </Card>

      <SectionTitle>Workout duration (minutes)</SectionTitle>
      <Card className="p-4"><TrendChart data={durations} fmt={(v) => `${v} min`} height={170} /></Card>

      <SectionTitle>Most frequent exercises</SectionTitle>
      <Card className="p-4">
        {exLoading ? null : freq.length ? <HBarList items={freq.map((f) => ({ key: f.exerciseId, label: map.get(f.exerciseId)?.name ?? "Unknown exercise", value: f.count }))} fmt={(v) => `${v}×`} /> : <p className="text-center text-sm text-muted">No data yet.</p>}
      </Card>

      <SectionTitle action={years.length > 1 ? (
        <select className="rounded-lg bg-surface px-2 py-1 text-[13px]" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">{years.map((y) => <option key={y}>{y}</option>)}</select>
      ) : undefined}>{year} summary</SectionTitle>
      <Card className="p-4">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div><div className="text-[18px] font-bold tabular">{yearSum.workouts}</div><div className="text-[11px] text-muted">Workouts</div></div>
          <div><div className="text-[18px] font-bold tabular">{Math.round(yearSum.durationSec / 3600)}h</div><div className="text-[11px] text-muted">Time</div></div>
          <div><div className="text-[18px] font-bold tabular">{yearSum.sets}</div><div className="text-[11px] text-muted">Sets</div></div>
          <div><div className="text-[18px] font-bold tabular">{formatVolume(yearSum.volume, wu).split(" ")[0]}</div><div className="text-[11px] text-muted">Vol ({wu})</div></div>
        </div>
        {months.length > 0 && <div className="my-3 h-px bg-border" />}
        <div className="space-y-2">
          {months.map((m) => (
            <div key={m.m} className="flex items-center justify-between text-[14px]">
              <span className="w-24 font-medium">{new Date(year, m.m, 1).toLocaleDateString(undefined, { month: "long" })}</span>
              <span className="text-muted tabular">{m.workouts} workouts · {formatDuration(m.durationSec)} · {formatVolume(m.volume, wu)}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function ExercisesTab({ workouts }: { workouts: Workout[] }) {
  const { map } = useExercises();
  const { weightUnit: wu } = useSettings();
  const router = useRouter();
  const rows = React.useMemo(() => exerciseFrequency(workouts).map((f) => {
    const ex = map.get(f.exerciseId);
    const b = ex ? exerciseBests(workouts, f.exerciseId, ex.type) : {};
    return { ...f, ex, b };
  }), [workouts, map]);
  if (!rows.length) return <Empty title="No exercises logged yet">Your strength progression for each exercise will appear here.</Empty>;
  return (
    <Card className="mt-3 overflow-hidden">
      {rows.map(({ exerciseId, count, ex, b }) => (
        <button key={exerciseId} onClick={() => router.push(`/exercise?id=${encodeURIComponent(exerciseId)}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2">
          <ExerciseThumb ex={ex} size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-medium">{ex?.name ?? "Unknown"}</div>
            <div className="text-[12px] text-muted">{count} session{count > 1 ? "s" : ""}{b.weight ? ` · best ${formatWeight(b.weight.value, wu)}` : ""}</div>
          </div>
          {b["1rm"] && <div className="text-right"><div className="text-[11px] text-muted">Est. 1RM</div><div className="text-[14px] font-semibold tabular"><Trophy className="mr-1 inline h-3 w-3 text-warning" />{formatWeight(b["1rm"].value, wu)}</div></div>}
        </button>
      ))}
    </Card>
  );
}

function BodyTab() {
  const { weightUnit: wu, lengthUnit: lu } = useSettings();
  const confirm = useConfirm();
  const [type, setType] = React.useState<MeasurementType>("bodyweight");
  const [adding, setAdding] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [date, setDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const meta = MEASUREMENTS.find((m) => m.type === type)!;
  const entries = useLiveQuery(() => db.measurements.where("[type+date]").between([type, -Infinity], [type, Infinity]).toArray(), [type]);
  const latest = useLiveQuery(async () => {
    const all = await db.measurements.toArray();
    const out: Record<string, number> = {};
    for (const m of all.sort((a, b) => a.date - b.date)) out[m.type] = m.value;
    return out;
  }, []);
  const unitLabel = meta.kind === "weight" ? wu : meta.kind === "percent" ? "%" : lu;
  const toDisp = (v: number) => (meta.kind === "weight" ? toDisplayWeight(v, wu) : meta.kind === "length" ? toDisplayLength(v, lu) : v);
  const save = async () => {
    const n = Number(value.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return toast.error("Enter a valid number");
    const stored = meta.kind === "weight" ? fromDisplayWeight(n, wu) : meta.kind === "length" ? fromDisplayLength(n, lu) : n;
    const [y, mo, d] = date.split("-").map(Number);
    await addMeasurement(type, stored, new Date(y, mo - 1, d, 12).getTime());
    setAdding(false);
    setValue("");
    toast.success(`${meta.label} logged`);
  };
  const points = (entries ?? []).map((e) => ({ t: e.date, v: Math.round(toDisp(e.value) * 10) / 10 }));
  return (
    <>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {MEASUREMENTS.map((m) => <Chip key={m.type} active={m.type === type} onClick={() => setType(m.type)}>{m.label}</Chip>)}
      </div>
      <Card className="mt-3 p-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[13px] text-muted">{meta.label}</div>
            <div className="text-[26px] font-bold tabular" data-testid="latest-measurement">{latest?.[type] != null ? `${Math.round(toDisp(latest[type]) * 10) / 10} ${unitLabel}` : "–"}</div>
          </div>
          <Button size="sm" onClick={() => setAdding(true)} data-testid="add-measurement"><Plus className="h-4 w-4" /> Log</Button>
        </div>
        <div className="mt-3"><TrendChart data={points} fmt={(v) => `${v} ${unitLabel}`} height={180} /></div>
      </Card>
      <SectionTitle>History</SectionTitle>
      <Card className="divide-y divide-border">
        {!entries?.length && <p className="p-4 text-center text-sm text-muted">No entries yet.</p>}
        {[...(entries ?? [])].reverse().map((e) => (
          <div key={e.id} className="flex items-center justify-between px-4 py-2.5 text-[15px]">
            <span>{fmtDate(e.date, { month: "short", day: "numeric", year: "numeric" })}</span>
            <span className="flex items-center gap-3 tabular">{Math.round(toDisp(e.value) * 10) / 10} {unitLabel}
              <button aria-label="Delete entry" className="text-muted" onClick={async () => { if (await confirm({ title: "Delete entry?", destructive: true, confirmLabel: "Delete" })) deleteMeasurement(e.id); }}><Trash2 className="h-4 w-4" /></button>
            </span>
          </div>
        ))}
      </Card>
      <Sheet open={adding} onOpenChange={setAdding} title={`Log ${meta.label}`}>
        <div className="space-y-3 px-4 pb-6">
          <div><Label htmlFor="m-val">Value ({unitLabel})</Label><Input id="m-val" autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={latest?.[type] != null ? String(Math.round(toDisp(latest[type]) * 10) / 10) : "0"} /></div>
          <div><Label htmlFor="m-date">Date</Label><Input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <Button className="w-full" onClick={save} data-testid="save-measurement">Save</Button>
        </div>
      </Sheet>
    </>
  );
}

function PhotoImg({ p, className }: { p: ProgressPhoto; className?: string }) {
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => { const u = URL.createObjectURL(p.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [p.blob]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={`Progress photo ${fmtDate(p.date)}`} className={className} /> : <div className={className} />;
}

function PhotosTab() {
  const photos = useLiveQuery(() => db.photos.orderBy("date").reverse().toArray(), []);
  const confirm = useConfirm();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [view, setView] = React.useState<ProgressPhoto | null>(null);
  const [compare, setCompare] = React.useState<string[] | null>(null);
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      const blob = await resizeImage(f, 1440, 0.85);
      await addPhoto(blob, f.lastModified && Math.abs(Date.now() - f.lastModified) < 3e10 ? f.lastModified : Date.now());
    }
    toast.success(`${files.length} photo${files.length > 1 ? "s" : ""} saved on this device`);
  };
  const selected = compare && photos ? compare.map((id) => photos.find((p) => p.id === id)!).filter(Boolean).sort((a, b) => a.date - b.date) : [];
  return (
    <>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={() => fileRef.current?.click()} data-testid="add-photo"><Camera className="h-4 w-4" /> Add Photo</Button>
        {(photos?.length ?? 0) > 1 && <Button variant={compare ? "default" : "secondary"} onClick={() => setCompare(compare ? null : [])}><Columns2 className="h-4 w-4" /> {compare ? "Cancel" : "Compare"}</Button>}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} data-testid="photo-input" />
      {compare && <p className="mt-2 text-center text-[13px] text-muted">Select two photos to compare ({compare.length}/2)</p>}
      {selected.length === 2 && (
        <Card className="mt-3 grid grid-cols-2 gap-2 p-2">
          {selected.map((p) => <div key={p.id}><PhotoImg p={p} className="aspect-[3/4] w-full rounded-xl object-cover" /><div className="mt-1 text-center text-[12px] text-muted">{fmtDate(p.date, { month: "short", day: "numeric", year: "numeric" })}</div></div>)}
        </Card>
      )}
      {!photos?.length && <Empty icon={<Camera className="h-6 w-6" />} title="No progress photos">Photos are stored privately on this device and included in full backups.</Empty>}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {photos?.map((p) => (
          <button key={p.id} className={cn("relative", compare?.includes(p.id) && "ring-4 ring-accent rounded-xl")} onClick={() => {
            if (compare) setCompare((c) => (c!.includes(p.id) ? c!.filter((x) => x !== p.id) : [...c!, p.id].slice(-2)));
            else setView(p);
          }}>
            <PhotoImg p={p} className="aspect-[3/4] w-full rounded-xl object-cover" />
            <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] text-white">{fmtDate(p.date, { month: "short", day: "numeric" })}</span>
          </button>
        ))}
      </div>
      <Sheet open={!!view} onOpenChange={(o) => !o && setView(null)} title={view ? fmtDate(view.date, { month: "long", day: "numeric", year: "numeric" }) : ""}
        headerRight={view && <button aria-label="Delete photo" className="text-danger" onClick={async () => { if (await confirm({ title: "Delete photo?", destructive: true, confirmLabel: "Delete" })) { await deletePhoto(view.id); setView(null); } }}><Trash2 className="h-5 w-5" /></button>}>
        {view && <div className="px-4 pb-6"><PhotoImg p={view} className="w-full rounded-2xl" /></div>}
      </Sheet>
    </>
  );
}

function CalendarTab({ workouts }: { workouts: Workout[] }) {
  const { map, lookup } = useExercises();
  const { weightUnit: wu, weekStartsOn } = useSettings();
  const [month, setMonth] = React.useState(() => startOfMonth(Date.now()));
  const [selected, setSelected] = React.useState<string | null>(dayKey(Date.now()));
  const byDay = React.useMemo(() => {
    const m = new Map<string, Workout[]>();
    for (const w of workouts) { const k = dayKey(w.startedAt); m.set(k, [...(m.get(k) ?? []), w]); }
    return m;
  }, [workouts]);
  const d = new Date(month);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const lead = (d.getDay() - weekStartsOn + 7) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(d.getFullYear(), d.getMonth(), i + 1, 12).getTime())];
  const monthCount = inRange(workouts, month, new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()).length;
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((i + weekStartsOn) % 7)).toLocaleDateString(undefined, { weekday: "narrow" }));
  const sel = selected ? byDay.get(selected) ?? [] : [];
  return (
    <>
      <Card className="mt-3 p-4" data-testid="calendar">
        <div className="mb-3 flex items-center justify-between">
          <button aria-label="Previous month" onClick={() => setMonth(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime())} className="grid h-9 w-9 place-items-center rounded-full bg-surface-2"><ChevronLeft className="h-5 w-5" /></button>
          <div className="text-center"><div className="font-semibold">{d.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div><div className="text-[12px] text-muted">{monthCount} workout{monthCount === 1 ? "" : "s"}</div></div>
          <button aria-label="Next month" onClick={() => setMonth(new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime())} className="grid h-9 w-9 place-items-center rounded-full bg-surface-2"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">{names.map((n, i) => <div key={i}>{n}</div>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((t, i) => {
            if (t === null) return <div key={i} />;
            const k = dayKey(t);
            const has = byDay.has(k);
            return (
              <button key={i} onClick={() => setSelected(k)} className={cn("grid aspect-square place-items-center rounded-full text-[14px] tabular", has ? "bg-accent font-semibold text-white" : "text-foreground", selected === k && "ring-2 ring-foreground", k === dayKey(Date.now()) && !has && "font-bold text-accent")}>
                {new Date(t).getDate()}
              </button>
            );
          })}
        </div>
      </Card>
      {selected && (
        <>
          <SectionTitle>{fmtDate(new Date(selected + "T12:00").getTime(), { weekday: "long", month: "long", day: "numeric" })}</SectionTitle>
          {sel.length ? <div className="space-y-3">{sel.map((w) => <WorkoutCard key={w.id} w={w} map={map} lookup={lookup} unit={wu} compact />)}</div> : <p className="text-center text-sm text-muted">Rest day</p>}
        </>
      )}
    </>
  );
}

function ProgressInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (params.get("tab") as Tab) || "overview";
  const workouts = useWorkouts();
  return (
    <>
      <PageHeader title="Progress" large />
      <PageBody>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {([["overview", "Overview"], ["exercises", "Exercises"], ["body", "Measures"], ["photos", "Photos"], ["calendar", "Calendar"]] as [Tab, string][]).map(([k, l]) => (
            <Chip key={k} active={tab === k} onClick={() => router.replace(`/progress?tab=${k}`)}>{l}</Chip>
          ))}
        </div>
        {workouts && tab === "overview" && <Overview workouts={workouts} />}
        {workouts && tab === "exercises" && <ExercisesTab workouts={workouts} />}
        {tab === "body" && <BodyTab />}
        {tab === "photos" && <PhotosTab />}
        {workouts && tab === "calendar" && <CalendarTab workouts={workouts} />}
        {workouts?.length === 0 && (tab === "overview") && <p className="mt-6 text-center text-sm text-muted">Charts fill in as you log workouts. <Link className="text-accent" href="/workout">Start one</Link>.</p>}
      </PageBody>
    </>
  );
}

export default function ProgressPage() {
  return <Suspense><ProgressInner /></Suspense>;
}
