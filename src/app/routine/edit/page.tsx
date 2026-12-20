"use client";
import * as React from "react";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { ArrowUpDown, Ellipsis, Link2, Link2Off, Plus, RefreshCw, Timer, Trash2, Flame, Zap, Skull, Circle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { ActionSheet, Sheet } from "@/components/ui/sheet";
import { Chip } from "@/components/ui/misc";
import { SortableList } from "@/components/ui/sortable-list";
import { useConfirm } from "@/components/ui/dialog";
import { ExercisePicker } from "@/components/exercise/exercise-picker";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { NumberCell, fieldHeader, fieldsFor } from "@/components/workout/set-row";
import { useStartWorkout } from "@/components/workout/use-start-workout";
import { db } from "@/lib/db";
import { uid } from "@/lib/id";
import { deleteRoutine, nextRoutineOrder, saveRoutine } from "@/lib/repo";
import { useExercises } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { REST_PRESETS, SET_TYPE_META, SUPERSET_COLORS } from "@/lib/constants";
import { formatDuration } from "@/lib/units";
import type { Routine, RoutineExercise, RoutineSet, SetType } from "@/lib/types";
import { normalizeSupersets, type Draft } from "@/store/workout";
import { cn } from "@/lib/utils";
import * as cloud from "@/lib/cloud";
import { Share2 } from "lucide-react";

const DRAFT_KEY = "repcraft-routine-draft";

function RepsCell({ s, onChange }: { s: RoutineSet; onChange: (p: Partial<RoutineSet>) => void }) {
  const fmt = (x: RoutineSet) => (x.reps == null ? "" : x.repsMax && x.repsMax !== x.reps ? `${x.reps}-${x.repsMax}` : String(x.reps));
  const [text, setText] = React.useState(fmt(s));
  const focused = React.useRef(false);
  React.useEffect(() => { if (!focused.current) setText(fmt(s)); }, [s]);
  return (
    <input
      aria-label="reps"
      inputMode="text"
      value={text}
      placeholder="8-12"
      onFocus={(e) => { focused.current = true; e.currentTarget.select(); }}
      onBlur={() => { focused.current = false; setText(fmt(s)); }}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d-]/g, "");
        setText(t);
        const [a, b] = t.split("-").map((x) => (x ? Number(x) : null));
        onChange({ reps: a ?? null, repsMax: b != null && a != null && b > a ? b : null });
      }}
      className="h-9 w-full min-w-0 rounded-lg bg-surface-2 text-center text-[16px] font-semibold tabular outline-none placeholder:font-medium placeholder:text-muted/70 focus:ring-2 focus:ring-accent"
    />
  );
}

function RoutineEditor() {
  const params = useSearchParams();
  const router = useRouter();
  const confirm = useConfirm();
  const start = useStartWorkout();
  const idParam = params.get("id") ?? "new";
  const isNew = idParam === "new";
  const { map } = useExercises();
  const { weightUnit: wu, distanceUnit: du, defaultRestSeconds } = useSettings();
  const folders = useLiveQuery(() => db.folders.orderBy("order").toArray(), []);
  const [r, setR] = React.useState<Routine | null>(null);
  const [dirty, setDirty] = React.useState(false);
  const [picker, setPicker] = React.useState<null | { kind: "add" } | { kind: "replace"; id: string }>(null);
  const [menuFor, setMenuFor] = React.useState<string | null>(null);
  const [restFor, setRestFor] = React.useState<string | null>(null);
  const [typeFor, setTypeFor] = React.useState<{ ex: string; set: string } | null>(null);
  const [ssFor, setSsFor] = React.useState<string | null>(null);
  const [reorder, setReorder] = React.useState(false);

  // Load (restoring an unsaved draft of the same routine if the page was reloaded)
  React.useEffect(() => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; } })();
    const draftId = isNew ? params.get("nid") : idParam;
    if (saved && saved.id === draftId) { setR(saved); setDirty(true); return; }
    if (isNew) {
      setR({ id: params.get("nid") || uid("r_"), name: "", notes: "", folderId: params.get("folder") || null, order: 0, exercises: [], createdAt: 0, updatedAt: 0 });
    } else db.routines.get(idParam).then((x) => (x ? setR(structuredClone(x)) : toast.error("Routine not found")));
  }, [idParam, isNew, params]);

  React.useEffect(() => { if (r && dirty) localStorage.setItem(DRAFT_KEY, JSON.stringify(r)); }, [r, dirty]);

  if (!r) return null;
  const update = (fn: (x: Routine) => Routine) => { setR((x) => (x ? fn(x) : x)); setDirty(true); };
  const updEx = (id: string, fn: (e: RoutineExercise) => RoutineExercise) => update((x) => ({ ...x, exercises: x.exercises.map((e) => (e.id === id ? fn(e) : e)) }));
  const normalize = (x: Routine): Routine => ({ ...x, exercises: normalizeSupersets({ exercises: x.exercises } as unknown as Draft).exercises as unknown as RoutineExercise[] });

  const save = async (navigate = true) => {
    if (!r.name.trim()) { toast.error("Give your routine a name"); return; }
    const order = isNew ? await nextRoutineOrder(r.folderId ?? null) : r.order;
    await saveRoutine({ ...r, name: r.name.trim(), order });
    localStorage.removeItem(DRAFT_KEY);
    setDirty(false);
    toast.success(isNew ? "Routine created" : "Routine saved");
    if (navigate) router.replace("/workout");
  };
  const cancel = async () => {
    if (dirty && !(await confirm({ title: "Discard changes?", description: "Unsaved changes to this routine will be lost.", confirmLabel: "Discard", destructive: true }))) return;
    localStorage.removeItem(DRAFT_KEY);
    router.back();
  };

  const onPick = (ids: string[], asSuperset: boolean) => {
    if (picker?.kind === "replace") { updEx(picker.id, (e) => ({ ...e, exerciseId: ids[0] })); return; }
    const ssId = asSuperset ? uid("ss_") : null;
    update((x) => ({
      ...x,
      exercises: [...x.exercises, ...ids.map((exerciseId) => ({
        id: uid("re_"), exerciseId, notes: "", restSeconds: null, supersetId: ssId,
        sets: [1, 2, 3].map(() => ({ id: uid("s_"), type: "normal" as SetType, reps: map.get(exerciseId)?.type === "duration" ? null : 10, repsMax: null, weight: null, duration: map.get(exerciseId)?.type === "duration" ? 60 : null })),
      }))],
    }));
  };

  const colorOf = new Map<string, string>();
  r.exercises.forEach((e) => { if (e.supersetId && !colorOf.has(e.supersetId)) colorOf.set(e.supersetId, SUPERSET_COLORS[colorOf.size % SUPERSET_COLORS.length]); });
  const menuEx = r.exercises.find((e) => e.id === menuFor);
  const restEx = r.exercises.find((e) => e.id === restFor);
  const typeIcons: Record<SetType, React.ReactNode> = { normal: <Circle className="h-4 w-4" />, warmup: <Flame className="h-4 w-4 text-warning" />, drop: <Zap className="h-4 w-4 text-drop" />, failure: <Skull className="h-4 w-4 text-danger" /> };

  return (
    <div className="min-h-dvh pb-24">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 pt-safe backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-lg items-center px-2">
          <button onClick={cancel} className="px-2 text-[15px] text-accent">Cancel</button>
          <div className="flex-1 text-center text-[17px] font-semibold">{isNew ? "Create Routine" : "Edit Routine"}</div>
          <Button size="sm" onClick={() => save()} data-testid="save-routine">Save</Button>
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-3 px-3 pt-3">
        <div className="space-y-3 rounded-2xl bg-surface p-3">
          <Input value={r.name} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} placeholder="Routine title" className="text-[17px] font-semibold" data-testid="routine-name" />
          <Textarea value={r.notes ?? ""} onChange={(e) => update((x) => ({ ...x, notes: e.target.value }))} placeholder="Training notes (optional)" rows={2} />
          <div>
            <Label htmlFor="r-folder">Folder</Label>
            <Select id="r-folder" value={r.folderId ?? ""} onChange={(e) => update((x) => ({ ...x, folderId: e.target.value || null }))}>
              <option value="">My Routines</option>
              {(folders ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </div>
        </div>

        {r.exercises.map((e) => {
          const ex = map.get(e.exerciseId);
          const type = ex?.type ?? "weight_reps";
          const fields = fieldsFor(type);
          const color = e.supersetId ? colorOf.get(e.supersetId) : undefined;
          let n = 0;
          return (
            <section key={e.id} className={cn("overflow-hidden rounded-2xl bg-surface", color && "border-l-4")} style={color ? { borderLeftColor: color } : undefined} data-testid="routine-exercise">
              <div className="flex items-center gap-3 px-3 pt-3">
                <ExerciseThumb ex={ex} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-semibold text-accent">{ex?.name ?? "Unknown"}</div>
                  {color && <div className="text-[12px] font-semibold" style={{ color }}>Superset</div>}
                </div>
                <button aria-label="Exercise options" onClick={() => setMenuFor(e.id)} className="grid h-10 w-10 place-items-center text-muted"><Ellipsis className="h-5 w-5" /></button>
              </div>
              <input value={e.notes ?? ""} onChange={(ev) => updEx(e.id, (x) => ({ ...x, notes: ev.target.value }))} placeholder="Add routine notes here" className="mx-3 mt-1 w-[calc(100%-1.5rem)] bg-transparent text-[14px] outline-none placeholder:text-muted" />
              <button onClick={() => setRestFor(e.id)} className="mx-3 mt-1 flex items-center gap-1.5 text-[14px] font-medium text-accent">
                <Timer className="h-4 w-4" /> Rest Timer: {(e.restSeconds ?? defaultRestSeconds) > 0 ? formatDuration(e.restSeconds ?? defaultRestSeconds) : "OFF"}
              </button>
              <div className="mt-2 grid gap-2 px-3 pb-1 text-[11px] font-semibold uppercase text-muted" style={{ gridTemplateColumns: `2.25rem repeat(${fields.length}, minmax(0,1fr)) 2.25rem` }}>
                <div className="text-center">Set</div>
                {fields.map((f) => <div key={f} className="text-center">{f === "reps" ? "Reps / range" : fieldHeader(f, type, wu, du)}</div>)}
                <div />
              </div>
              {e.sets.map((st) => {
                const label = st.type === "normal" ? String(++n) : SET_TYPE_META[st.type].short;
                return (
                  <div key={st.id} className="grid items-center gap-2 px-3 py-1.5" style={{ gridTemplateColumns: `2.25rem repeat(${fields.length}, minmax(0,1fr)) 2.25rem` }}>
                    <button onClick={() => setTypeFor({ ex: e.id, set: st.id })} className={cn("h-9 rounded-lg bg-surface-2 text-[15px] font-bold", SET_TYPE_META[st.type].className)}>{label}</button>
                    {fields.map((f) =>
                      f === "reps" ? (
                        <RepsCell key={f} s={st} onChange={(p) => updEx(e.id, (x) => ({ ...x, sets: x.sets.map((y) => (y.id === st.id ? { ...y, ...p } : y)) }))} />
                      ) : (
                        <NumberCell key={f} field={f} value={st[f]} placeholder={f === "duration" ? "0:00" : "-"} wu={wu} du={du}
                          onCommit={(v) => updEx(e.id, (x) => ({ ...x, sets: x.sets.map((y) => (y.id === st.id ? { ...y, [f]: v } : y)) }))} />
                      ),
                    )}
                    <button aria-label="Delete set" onClick={() => updEx(e.id, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== st.id) }))} className="grid h-9 place-items-center text-muted"><Trash2 className="h-4 w-4" /></button>
                  </div>
                );
              })}
              <div className="p-3 pt-2">
                <button className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-[15px] font-semibold"
                  onClick={() => updEx(e.id, (x) => { const last = x.sets[x.sets.length - 1]; return { ...x, sets: [...x.sets, { ...(last ?? { type: "normal" }), type: last?.type === "warmup" ? "normal" : last?.type ?? "normal", id: uid("s_") } as RoutineSet] }; })}>
                  <Plus className="h-4 w-4" /> Add Set
                </button>
              </div>
            </section>
          );
        })}

        <Button className="h-12 w-full text-[16px]" onClick={() => setPicker({ kind: "add" })} data-testid="routine-add-exercise"><Plus className="h-5 w-5" /> Add Exercise</Button>
        {!isNew && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={async () => { await save(false); const saved = await db.routines.get(r.id); if (saved) start(saved); }} disabled={!r.exercises.length}><Play className="h-4 w-4" /> Save & Start</Button>
            <Button variant="destructive" onClick={async () => {
              if (await confirm({ title: "Delete routine?", description: "Logged workouts are kept.", confirmLabel: "Delete", destructive: true })) {
                await deleteRoutine(r.id); localStorage.removeItem(DRAFT_KEY); router.replace("/workout");
              }
            }}><Trash2 className="h-4 w-4" /> Delete</Button>
            {cloud.cloudEnabled && (
              <Button variant="soft" className="col-span-2" onClick={async () => {
                try {
                  await cloud.shareRoutine(r, Object.fromEntries(r.exercises.map((e) => [e.exerciseId, map.get(e.exerciseId)?.name ?? e.exerciseId])));
                  toast.success("Routine shared with friends");
                } catch (e) { toast.error((e as Error).message); }
              }}><Share2 className="h-4 w-4" /> Share with friends</Button>
            )}
          </div>
        )}
      </main>

      <ExercisePicker open={!!picker} onOpenChange={(o) => !o && setPicker(null)} single={picker?.kind === "replace"} onAdd={onPick} title={picker?.kind === "replace" ? "Replace Exercise" : "Add Exercises"} />

      <ActionSheet open={!!menuFor} onOpenChange={(o) => !o && setMenuFor(null)} title={menuEx ? map.get(menuEx.exerciseId)?.name : ""} actions={[
        { label: "Replace exercise", icon: <RefreshCw className="h-5 w-5" />, onClick: () => menuFor && setPicker({ kind: "replace", id: menuFor }) },
        { label: "Reorder exercises", icon: <ArrowUpDown className="h-5 w-5" />, onClick: () => setReorder(true) },
        { label: "Superset with...", icon: <Link2 className="h-5 w-5" />, onClick: () => setSsFor(menuFor) },
        { label: "Remove from superset", icon: <Link2Off className="h-5 w-5" />, hidden: !menuEx?.supersetId, onClick: () => menuFor && update((x) => normalize({ ...x, exercises: x.exercises.map((e) => (e.id === menuFor ? { ...e, supersetId: null } : e)) })) },
        { label: "Remove exercise", icon: <Trash2 className="h-5 w-5" />, destructive: true, onClick: () => menuFor && update((x) => normalize({ ...x, exercises: x.exercises.filter((e) => e.id !== menuFor) })) },
      ]} />

      <Sheet open={!!ssFor} onOpenChange={(o) => !o && setSsFor(null)} title="Superset with...">
        <div className="px-2 pb-6">
          {r.exercises.filter((e) => e.id !== ssFor).map((e) => (
            <button key={e.id} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left active:bg-surface-2" onClick={() => {
              update((x) => {
                const a = x.exercises.find((y) => y.id === ssFor)!;
                const ssId = a.supersetId || e.supersetId || uid("ss_");
                const rest = x.exercises.filter((y) => y.id !== e.id);
                const last = rest.reduce((idx, y, i) => (y.id === a.id || y.supersetId === ssId ? i : idx), -1);
                rest.splice(last + 1, 0, { ...e, supersetId: ssId });
                return normalize({ ...x, exercises: rest.map((y) => (y.id === a.id ? { ...y, supersetId: ssId } : y)) });
              });
              setSsFor(null);
            }}>
              <ExerciseThumb ex={map.get(e.exerciseId)} size={36} /><span className="truncate">{map.get(e.exerciseId)?.name}</span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={!!restFor} onOpenChange={(o) => !o && setRestFor(null)} title="Rest Timer">
        <div className="flex flex-wrap gap-2 px-4 pb-6">
          <Chip active={restEx?.restSeconds == null} onClick={() => { restFor && updEx(restFor, (x) => ({ ...x, restSeconds: null })); setRestFor(null); }}>Default ({formatDuration(defaultRestSeconds)})</Chip>
          {REST_PRESETS.map((s) => (
            <Chip key={s} active={restEx?.restSeconds === s} onClick={() => { restFor && updEx(restFor, (x) => ({ ...x, restSeconds: s })); setRestFor(null); }}>{s === 0 ? "Off" : formatDuration(s)}</Chip>
          ))}
        </div>
      </Sheet>

      <ActionSheet open={!!typeFor} onOpenChange={(o) => !o && setTypeFor(null)} title="Set Type" actions={(Object.keys(SET_TYPE_META) as SetType[]).map((t) => ({
        label: SET_TYPE_META[t].label, icon: typeIcons[t],
        onClick: () => typeFor && updEx(typeFor.ex, (x) => ({ ...x, sets: x.sets.map((y) => (y.id === typeFor.set ? { ...y, type: t } : y)) })),
      }))} />

      <Sheet open={reorder} onOpenChange={setReorder} title="Reorder Exercises" headerRight={<button className="font-semibold text-accent" onClick={() => setReorder(false)}>Done</button>}>
        <div className="px-4 pb-6">
          <SortableList ids={r.exercises.map((e) => e.id)} onChange={(ids) => update((x) => normalize({ ...x, exercises: ids.map((id) => x.exercises.find((e) => e.id === id)!) }))}
            render={(id) => { const e = r.exercises.find((x) => x.id === id)!; return <span className="truncate text-[15px]">{map.get(e.exerciseId)?.name}</span>; }} />
        </div>
      </Sheet>
    </div>
  );
}

export default function RoutineEditPage() {
  return <Suspense><RoutineEditor /></Suspense>;
}
