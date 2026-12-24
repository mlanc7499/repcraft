"use client";
import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { Ellipsis, Pencil, Trash2, Trophy, ArchiveRestore } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Card, Chip, Segmented, SectionTitle } from "@/components/ui/misc";
import { ActionSheet } from "@/components/ui/sheet";
import { useConfirm } from "@/components/ui/dialog";
import { TrendChart } from "@/components/charts";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { ExerciseFormSheet } from "@/components/exercise/exercise-form";
import { ExerciseRow } from "@/components/exercise/exercise-picker";
import { formatPrevious } from "@/components/workout/set-row";
import { db } from "@/lib/db";
import { deleteCustomExercise, findAlternatives, updateExercise, EXERCISE_IMAGE_BASE } from "@/lib/repo";
import { useExercises } from "@/lib/hooks";
import { exerciseBests, exerciseSeries, prHistory, PR_LABEL, usesDistance, usesDuration, usesFloors, usesReps, usesWeight, type PRKind } from "@/lib/analytics";
import { formatClock, formatDistance, formatWeight, toDisplayDistance, toDisplayWeight } from "@/lib/units";
import { SET_TYPE_META } from "@/lib/constants";
import { EXERCISE_TYPES } from "@/lib/types";

const EXERCISE_TYPES_LABEL = Object.fromEntries(EXERCISE_TYPES.map((t) => [t.value, t.label])) as Record<string, string>;
import { useSettings } from "@/store/settings";
import { fmtDate } from "@/lib/utils";

type Metric = "best1rm" | "heaviest" | "volume" | "bestReps" | "duration" | "distance" | "floors";
const RANGES = { "3m": 90, "1y": 365, all: 0 } as const;

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const confirm = useConfirm();
  const { list } = useExercises();
  const { weightUnit: wu, distanceUnit: du } = useSettings();
  const ex = useLiveQuery(async () => (await db.exercises.get(id)) ?? null, [id]);
  const workouts = useLiveQuery(async () => (await db.workouts.where("exerciseIds").equals(id).toArray()).sort((a, b) => b.startedAt - a.startedAt), [id]);
  const [tab, setTab] = React.useState<"summary" | "history" | "howto" | "records">("summary");
  const [range, setRange] = React.useState<keyof typeof RANGES>("all");
  const [menu, setMenu] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const type = ex?.type ?? "weight_reps";
  const metrics: { key: Metric; label: string }[] = [
    ...(usesWeight(type) && usesReps(type) ? [{ key: "best1rm" as Metric, label: "Est. 1RM" }] : []),
    ...(usesWeight(type) ? [{ key: "heaviest" as Metric, label: "Heaviest" }] : []),
    ...(usesWeight(type) && usesReps(type) ? [{ key: "volume" as Metric, label: "Volume" }] : []),
    ...(usesReps(type) ? [{ key: "bestReps" as Metric, label: "Most Reps" }] : []),
    ...(usesDuration(type) ? [{ key: "duration" as Metric, label: "Duration" }] : []),
    ...(usesDistance(type) ? [{ key: "distance" as Metric, label: "Distance" }] : []),
    ...(usesFloors(type) ? [{ key: "floors" as Metric, label: "Floors" }] : []),
  ];
  const [metric, setMetric] = React.useState<Metric | null>(null);
  const m = metric && metrics.some((x) => x.key === metric) ? metric : metrics[0]?.key;

  const series = React.useMemo(() => (workouts ? exerciseSeries(workouts, id, type) : []), [workouts, id, type]);
  const bests = React.useMemo(() => (workouts ? exerciseBests(workouts, id, type) : {}), [workouts, id, type]);
  if (ex === undefined) return null;
  if (ex === null) return <><PageHeader title="Exercise" back /><PageBody><p className="pt-10 text-center text-muted">Exercise not found.</p></PageBody></>;

  const cutoff = RANGES[range] ? Date.now() - RANGES[range] * 86_400_000 : 0;
  const points = series.filter((p) => p.date >= cutoff).map((p) => ({ t: p.date, v: m ? (p[m] as number) : 0 })).filter((p) => p.v > 0);
  const displayPoints = points.map((p) => ({ ...p, v: m === "best1rm" || m === "heaviest" || m === "volume" ? toDisplayWeight(p.v, wu) : m === "distance" ? toDisplayDistance(p.v, du) : p.v }));
  const fmtDisplay = (v: number) => (m === "best1rm" || m === "heaviest" || m === "volume" ? `${v} ${wu}` : m === "distance" ? `${v} ${du}` : m === "duration" ? formatClock(v) : m === "floors" ? `${v} floors` : `${v} reps`);
  const alternatives = findAlternatives(ex, list);
  const recordKinds = (Object.keys(PR_LABEL) as PRKind[]).filter((k) => bests[k]);
  const fmtRecord = (k: PRKind, v: number) => (k === "weight" || k === "1rm" || k === "setVolume" ? formatWeight(v, wu) : k === "duration" ? formatClock(v) : k === "distance" ? formatDistance(v, du) : k === "floors" ? `${v} floors` : `${v} reps`);

  return (
    <>
      <PageHeader title={ex.name} back right={<button aria-label="Exercise options" onClick={() => setMenu(true)} className="grid h-10 w-10 place-items-center text-accent"><Ellipsis className="h-6 w-6" /></button>} />
      <PageBody>
        <div className="flex items-center gap-3 pb-3">
          <ExerciseThumb ex={ex} size={56} />
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold leading-tight" data-testid="exercise-title">{ex.name}</h2>
            <div className="text-[13px] text-muted">{ex.primaryMuscle}{ex.secondaryMuscles.length ? ` · ${ex.secondaryMuscles.join(", ")}` : ""}</div>
            <div className="text-[13px] text-muted">{ex.equipment} · {EXERCISE_TYPES_LABEL[ex.type]}{ex.custom ? " · Custom" : ""}{ex.archived ? " · Archived" : ""}</div>
          </div>
        </div>
        <Segmented value={tab} onChange={setTab} options={[{ value: "summary", label: "Summary" }, { value: "history", label: "History" }, { value: "howto", label: "How to" }, { value: "records", label: "Records" }]} />

        {tab === "summary" && (
          <>
            <Card className="mt-3 p-4">
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-3">
                {metrics.map((x) => <Chip key={x.key} active={x.key === m} onClick={() => setMetric(x.key)}>{x.label}</Chip>)}
              </div>
              <TrendChart data={displayPoints} fmt={fmtDisplay} testId="exercise-chart" />
              <div className="mt-3 flex justify-end gap-1.5">
                {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => <Chip key={r} active={r === range} onClick={() => setRange(r)} className="h-7 px-2.5 text-[12px]">{r === "all" ? "All time" : r.toUpperCase()}</Chip>)}
              </div>
            </Card>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {recordKinds.slice(0, 4).map((k) => (
                <Card key={k} className="p-3"><div className="text-[12px] text-muted">{PR_LABEL[k]}</div><div className="text-[17px] font-bold tabular">{fmtRecord(k, bests[k]!.value)}</div></Card>
              ))}
              <Card className="p-3"><div className="text-[12px] text-muted">Times performed</div><div className="text-[17px] font-bold tabular">{workouts?.length ?? 0}</div></Card>
            </div>
            {!workouts?.length && <p className="mt-4 text-center text-sm text-muted">Log this exercise to see your progress here.</p>}
          </>
        )}

        {tab === "history" && (
          <div className="mt-3 space-y-3">
            {!workouts?.length && <p className="pt-6 text-center text-sm text-muted">No history yet.</p>}
            {workouts?.map((w) => (
              <Link key={w.id} href={`/workouts/view?id=${w.id}`} className="block rounded-2xl bg-surface p-4">
                <div className="flex justify-between"><div className="font-semibold">{w.name}</div><div className="text-[12px] text-muted">{fmtDate(w.startedAt, { month: "short", day: "numeric", year: "numeric" })}</div></div>
                <div className="mt-2 space-y-1 text-[14px]">
                  {w.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets).map((s, i) => (
                    <div key={s.id} className="flex gap-3 tabular"><span className={`w-5 font-bold ${SET_TYPE_META[s.type].className}`}>{s.type === "normal" ? i + 1 : SET_TYPE_META[s.type].short}</span>{formatPrevious(s, type, wu, du)}</div>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        )}

        {tab === "howto" && (
          <div className="mt-3 space-y-3">
            {ex.images.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {ex.images.slice(0, 2).map((img, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={img} crossOrigin="anonymous" src={EXERCISE_IMAGE_BASE + img} alt={`${ex.name} position ${i + 1}`} loading="lazy" className="photo aspect-square w-full rounded-2xl bg-white object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
                ))}
              </div>
            )}
            <Card className="p-4">
              {ex.instructions.length ? (
                <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed">{ex.instructions.map((s, i) => <li key={i}>{s}</li>)}</ol>
              ) : <p className="text-sm text-muted">No instructions for this exercise.{ex.custom ? " Edit it to add your own." : ""}</p>}
            </Card>
            <Card className="p-4 text-[14px]">
              <div><span className="text-muted">Primary: </span>{ex.primaryMuscle}</div>
              <div><span className="text-muted">Secondary: </span>{ex.secondaryMuscles.join(", ") || "—"}</div>
              <div><span className="text-muted">Equipment: </span>{ex.equipment}</div>
              {ex.level && <div><span className="text-muted">Level: </span>{ex.level}</div>}
            </Card>
            {alternatives.length > 0 && (
              <>
                <SectionTitle>Alternatives</SectionTitle>
                <Card className="overflow-hidden">{alternatives.map((a) => <ExerciseRow key={a.id} ex={a} onClick={() => router.push(`/exercise?id=${encodeURIComponent(a.id)}`)} />)}</Card>
              </>
            )}
          </div>
        )}

        {tab === "records" && (
          <div className="mt-3 space-y-3">
            {recordKinds.length === 0 && <p className="pt-6 text-center text-sm text-muted">No records yet.</p>}
            {recordKinds.map((k) => {
              const hist = prHistory(workouts ?? [], id, type, k).reverse();
              return (
                <Card key={k} className="p-4">
                  <div className="flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><Trophy className="h-4 w-4 text-warning" />{PR_LABEL[k]}</div><div className="text-[17px] font-bold tabular">{fmtRecord(k, bests[k]!.value)}</div></div>
                  <div className="mt-2 space-y-1">
                    {hist.slice(0, 6).map((h) => (
                      <Link key={h.workoutId + h.value} href={`/workouts/view?id=${h.workoutId}`} className="flex justify-between text-[13px] text-muted"><span>{fmtDate(h.date, { month: "short", day: "numeric", year: "numeric" })}</span><span className="tabular">{fmtRecord(k, h.value)}</span></Link>
                    ))}
                  </div>
                </Card>
              );
            })}
            {bests.sessionVolume && <Card className="p-4"><div className="flex justify-between font-semibold"><span>Best Session Volume</span><span className="tabular">{formatWeight(bests.sessionVolume.value, wu)}</span></div></Card>}
          </div>
        )}
      </PageBody>
      <ActionSheet open={menu} onOpenChange={setMenu} title={ex.name} actions={[
        { label: "Edit exercise", icon: <Pencil className="h-5 w-5" />, onClick: () => setEditing(true), hidden: !ex.custom },
        { label: "Restore exercise", icon: <ArchiveRestore className="h-5 w-5" />, onClick: () => updateExercise(ex.id, { archived: false }), hidden: !ex.archived },
        { label: ex.custom ? "Delete exercise" : "Hide from library", icon: <Trash2 className="h-5 w-5" />, destructive: true, hidden: !!ex.archived, onClick: async () => {
          if (!ex.custom) { await updateExercise(ex.id, { archived: true }); toast("Hidden from library. Restore it from this page."); return; }
          if (!(await confirm({ title: `Delete “${ex.name}”?`, description: "If it's used in workouts it will be archived so your history stays intact.", confirmLabel: "Delete", destructive: true }))) return;
          const r = await deleteCustomExercise(ex.id);
          toast(r === "archived" ? "Exercise archived (it's used in your history)" : "Exercise deleted");
          if (r === "deleted") router.back();
        } },
      ]} />
      <ExerciseFormSheet open={editing} onOpenChange={setEditing} initial={ex} />
    </>
  );
}

export default function ExercisePage() {
  return <Suspense><Detail /></Suspense>;
}
