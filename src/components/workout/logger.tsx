"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useStore, type StoreApi } from "zustand";
import { toast } from "sonner";
import { ChevronDown, Plus, Trash2, Clock, Dumbbell, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocationField } from "@/components/location";
import { Sheet } from "@/components/ui/sheet";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SortableList } from "@/components/ui/sortable-list";
import { useConfirm } from "@/components/ui/dialog";
import { ExercisePicker } from "@/components/exercise/exercise-picker";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { ExerciseCard } from "./exercise-card";
import { RestTimerBar } from "./rest-timer-bar";
import { missingRequired } from "./set-row";
import { useExercises, useNow } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { useRestTimer } from "@/store/timer";
import { draftProgress, draftStats, type WorkoutState } from "@/store/workout";
import { saveWorkout, updateRoutineFromWorkout } from "@/lib/repo";
import { db } from "@/lib/db";
import { formatClock, formatDuration, formatVolume } from "@/lib/units";
import { SUPERSET_COLORS } from "@/lib/constants";
import { haptic } from "@/lib/haptics";
import { useLiveQuery } from "dexie-react-hooks";

function useWakeLock(enabled: boolean) {
  React.useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const req = async () => {
      try { lock = await navigator.wakeLock.request("screen"); } catch { /* not allowed */ }
    };
    const onVis = () => document.visibilityState === "visible" && req();
    req();
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); lock?.release().catch(() => {}); };
  }, [enabled]);
}

const toLocalInput = (t: number) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function WorkoutLogger({ store, mode }: { store: StoreApi<WorkoutState>; mode: "active" | "edit" }) {
  const router = useRouter();
  const confirm = useConfirm();
  const draft = useStore(store, (s) => s.draft);
  const { map } = useExercises();
  const { weightUnit, keepAwake, defaultRestSeconds } = useSettings();
  const now = useNow(1000, mode === "active");
  const [picker, setPicker] = React.useState<null | { kind: "add" } | { kind: "replace"; weId: string } | { kind: "superset"; weId: string }>(null);
  const [reorder, setReorder] = React.useState(false);
  const [supersetFor, setSupersetFor] = React.useState<string | null>(null);
  const [finishOpen, setFinishOpen] = React.useState(false);
  const [showNotes, setShowNotes] = React.useState(false);
  useWakeLock(mode === "active" && keepAwake);

  if (!draft) return null;
  const s = store.getState();
  const stats = draftStats(draft);
  const progress = draftProgress(draft);
  const elapsed = mode === "active" ? (now - draft.startedAt) / 1000 : ((draft.endedAt ?? draft.startedAt) - draft.startedAt) / 1000;

  // Superset colouring and "last of group" flags
  const colorOf = new Map<string, string>();
  draft.exercises.forEach((e) => {
    if (e.supersetId && !colorOf.has(e.supersetId)) colorOf.set(e.supersetId, SUPERSET_COLORS[colorOf.size % SUPERSET_COLORS.length]);
  });

  const onPick = (ids: string[], asSuperset: boolean) => {
    if (!picker) return;
    if (picker.kind === "replace") s.replaceExercise(picker.weId, ids[0]);
    else if (picker.kind === "superset") {
      const before = store.getState().draft!.exercises.map((e) => e.id);
      s.addExercises(ids);
      const added = store.getState().draft!.exercises.filter((e) => !before.includes(e.id));
      for (const a of added) s.toggleSuperset(picker.weId, a.id);
    } else {
      const before = store.getState().draft!.exercises.map((e) => e.id);
      s.addExercises(ids);
      if (asSuperset) {
        const added = store.getState().draft!.exercises.filter((e) => !before.includes(e.id));
        for (const a of added.slice(1)) s.toggleSuperset(added[0].id, a.id);
      }
    }
    haptic(10);
  };

  const discard = async () => {
    if (mode === "edit") {
      if (await confirm({ title: "Discard changes?", description: "Your edits to this workout will be lost.", confirmLabel: "Discard", destructive: true })) {
        s.discard();
        router.back();
      }
      return;
    }
    if (await confirm({ title: "Discard workout?", description: "All logged sets in this workout will be deleted. This cannot be undone.", confirmLabel: "Discard Workout", destructive: true })) {
      s.discard();
      useRestTimer.getState().skip();
      router.replace("/workout");
    }
  };

  const beginFinish = async () => {
    const d = store.getState().draft!;
    // Sets with values entered but not ticked
    const pending = d.exercises.flatMap((e) => e.sets.filter((x) => !x.completed && (x.weight != null || x.reps != null || x.duration != null || x.distance != null || x.floors != null)).map((x) => ({ e, x })));
    if (pending.length) {
      const yes = await confirm({
        title: "Complete remaining sets?",
        description: `${pending.length} set${pending.length > 1 ? "s have" : " has"} values but ${pending.length > 1 ? "aren't" : "isn't"} marked complete.`,
        confirmLabel: "Mark as completed",
        cancelLabel: "Ignore them",
      });
      if (yes)
        for (const { e, x } of pending) {
          const t = map.get(e.exerciseId)?.type ?? "weight_reps";
          if (!missingRequired(t, x)) s.updateSet(e.id, x.id, { completed: true });
        }
    }
    const done = store.getState().draft!.exercises.some((e) => e.sets.some((x) => x.completed));
    if (!done) {
      const discardIt = await confirm({
        title: "No completed sets",
        description: mode === "edit" ? "Mark at least one set as completed to save this workout." : "Complete at least one set to save the workout, or discard it.",
        confirmLabel: mode === "edit" ? "OK" : "Discard Workout",
        cancelLabel: "Keep logging",
        destructive: mode !== "edit",
      });
      if (discardIt && mode === "active") { s.discard(); useRestTimer.getState().skip(); router.replace("/workout"); }
      return;
    }
    if (mode === "edit") {
      const w = s.toWorkout();
      if (!w) return;
      await saveWorkout(w);
      s.discard();
      toast.success("Workout updated");
      router.replace(`/workouts/view?id=${w.id}`);
      return;
    }
    setFinishOpen(true);
  };

  return (
    <div className="min-h-dvh bg-background pb-40">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 pt-safe backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-lg items-center gap-2 px-2">
          {mode === "active" ? (
            <button aria-label="Minimize workout" onClick={() => router.push("/")} className="grid h-10 w-10 place-items-center text-foreground" data-testid="minimize-workout">
              <ChevronDown className="h-6 w-6" />
            </button>
          ) : (
            <button onClick={discard} className="px-2 text-[15px] text-accent">Cancel</button>
          )}
          <div className="flex-1 text-center text-[17px] font-semibold">{mode === "active" ? "Log Workout" : "Edit Workout"}</div>
          <Button size="sm" variant={mode === "active" ? "success" : "default"} onClick={beginFinish} data-testid="finish-workout" className="px-4">
            {mode === "active" ? "Finish" : "Save"}
          </Button>
        </div>
        <div className="mx-auto grid max-w-lg grid-cols-3 gap-2 px-4 pb-2.5">
          <div><div className="text-[12px] text-muted">Duration</div><div className="text-[15px] font-semibold tabular text-accent" data-testid="workout-duration">{formatClock(elapsed)}</div></div>
          <div><div className="text-[12px] text-muted">Volume</div><div className="text-[15px] font-semibold tabular" data-testid="workout-volume">{formatVolume(stats.volume, weightUnit)}</div></div>
          <div><div className="text-[12px] text-muted">Sets</div><div className="text-[15px] font-semibold tabular" data-testid="workout-sets">{stats.sets}</div></div>
        </div>
        {mode === "active" && progress.total > 0 && (
          <div className="mx-auto flex max-w-lg items-center gap-2.5 px-4 pb-2.5" data-testid="workout-progress">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label="Sets done" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
              <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <div className="tabular shrink-0 text-[12px] text-muted" data-testid="progress-text">{progress.done === progress.total ? "All sets done" : `${progress.done} of ${progress.total} sets`}</div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-lg space-y-3 px-3 pt-3">
        <div className="rounded-2xl bg-surface px-3 py-2">
          <input value={draft.name} onChange={(e) => s.patch({ name: e.target.value })} aria-label="Workout name"
            className="w-full bg-transparent text-[18px] font-bold outline-none" placeholder="Workout name" data-testid="workout-name" />
          {showNotes || draft.notes ? (
            <Textarea value={draft.notes} onChange={(e) => s.patch({ notes: e.target.value })} placeholder="Workout notes..." rows={2} className="mt-1 min-h-0 border-0 bg-transparent px-0" />
          ) : (
            <button onClick={() => setShowNotes(true)} className="text-[14px] text-muted">+ Add workout notes</button>
          )}
          {mode === "edit" && (
            <div className="mt-2 grid grid-cols-2 gap-2 pb-1">
              <div>
                <Label htmlFor="w-start">Start</Label>
                <Input id="w-start" type="datetime-local" value={toLocalInput(draft.startedAt)} onChange={(e) => {
                  const t = new Date(e.target.value).getTime();
                  if (Number.isNaN(t)) return;
                  const dur = (draft.endedAt ?? draft.startedAt) - draft.startedAt;
                  s.patch({ startedAt: t, endedAt: t + dur });
                }} />
              </div>
              <div>
                <Label htmlFor="w-dur">Duration (min)</Label>
                <Input id="w-dur" inputMode="numeric" value={Math.round(elapsed / 60)} onChange={(e) => {
                  const m = Number(e.target.value.replace(/\D/g, ""));
                  if (Number.isFinite(m)) s.patch({ endedAt: draft.startedAt + m * 60000 });
                }} />
              </div>
            </div>
          )}
        </div>

        {draft.exercises.length === 0 && (
          <div className="flex flex-col items-center rounded-2xl bg-surface px-6 py-10 text-center">
            <Dumbbell className="mb-3 h-10 w-10 text-muted" />
            <div className="text-[17px] font-semibold">Get started</div>
            <div className="mt-1 text-sm text-muted">Add an exercise to start your workout</div>
          </div>
        )}

        {draft.exercises.map((we, i) => {
          const next = draft.exercises[i + 1];
          return (
            <ExerciseCard
              key={we.id}
              we={we}
              ex={map.get(we.exerciseId)}
              ctx={{
                store, mode, draftId: draft.id, startedAt: draft.startedAt,
                supersetColor: we.supersetId ? colorOf.get(we.supersetId) : undefined,
                isLastOfGroup: !we.supersetId || next?.supersetId !== we.supersetId,
                onReplace: (weId) => setPicker({ kind: "replace", weId }),
                onReorder: () => setReorder(true),
                onSuperset: (weId) => setSupersetFor(weId),
              }}
            />
          );
        })}

        <Button className="h-12 w-full text-[16px]" onClick={() => setPicker({ kind: "add" })} data-testid="add-exercise">
          <Plus className="h-5 w-5" /> Add Exercise
        </Button>
        <div className="grid grid-cols-1 gap-2 pt-1">
          <Button variant="destructive" onClick={discard} data-testid="discard-workout">
            <Trash2 className="h-4 w-4" /> {mode === "active" ? "Discard Workout" : "Discard Changes"}
          </Button>
        </div>
        <p className="pb-4 text-center text-[12px] text-muted">Every change is saved on this device instantly. Tip: swipe a set left to delete it, tap the set number to change its type.</p>
      </main>

      {mode === "active" && <RestTimerBar />}

      <ExercisePicker
        open={!!picker}
        onOpenChange={(o) => !o && setPicker(null)}
        single={picker?.kind === "replace"}
        allowSuperset={picker?.kind === "add"}
        title={picker?.kind === "replace" ? "Replace Exercise" : picker?.kind === "superset" ? "Superset with..." : "Add Exercises"}
        onAdd={onPick}
      />

      <Sheet open={reorder} onOpenChange={setReorder} title="Reorder Exercises" headerRight={<button className="font-semibold text-accent" onClick={() => setReorder(false)}>Done</button>}>
        <div className="px-4 pb-6">
          <SortableList
            ids={draft.exercises.map((e) => e.id)}
            onChange={(ids) => s.reorderExercises(ids)}
            render={(id) => {
              const we = draft.exercises.find((e) => e.id === id)!;
              const ex = map.get(we.exerciseId);
              return (
                <div className="flex items-center gap-3">
                  <ExerciseThumb ex={ex} size={34} />
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-medium">{ex?.name}</div>
                    <div className="text-[12px] text-muted">{we.sets.length} sets{we.supersetId ? " · Superset" : ""}</div>
                  </div>
                </div>
              );
            }}
          />
          <p className="mt-3 text-center text-[12px] text-muted">Drag the handle to reorder. Moving an exercise out of a superset ungroups it.</p>
        </div>
      </Sheet>

      <Sheet open={!!supersetFor} onOpenChange={(o) => !o && setSupersetFor(null)} title="Superset with...">
        <div className="px-2 pb-6">
          {draft.exercises.filter((e) => e.id !== supersetFor).map((e) => {
            const ex = map.get(e.exerciseId);
            const same = e.supersetId && e.supersetId === draft.exercises.find((x) => x.id === supersetFor)?.supersetId;
            return (
              <button key={e.id} disabled={!!same} onClick={() => { s.toggleSuperset(supersetFor!, e.id); setSupersetFor(null); haptic(10); }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left active:bg-surface-2 disabled:opacity-40">
                <ExerciseThumb ex={ex} size={36} />
                <span className="flex-1 truncate text-[15px]">{ex?.name}</span>
                {same && <Link2 className="h-4 w-4 text-accent" />}
              </button>
            );
          })}
          <Button variant="soft" className="mt-2 w-full" onClick={() => { const id = supersetFor!; setSupersetFor(null); setPicker({ kind: "superset", weId: id }); }}>
            <Plus className="h-4 w-4" /> New exercise in superset
          </Button>
        </div>
      </Sheet>

      {mode === "active" && <FinishSheet open={finishOpen} onOpenChange={setFinishOpen} store={store} defaultRest={defaultRestSeconds} />}
    </div>
  );
}

function FinishSheet({ open, onOpenChange, store }: { open: boolean; onOpenChange: (v: boolean) => void; store: StoreApi<WorkoutState>; defaultRest: number }) {
  const router = useRouter();
  const draft = useStore(store, (s) => s.draft);
  const { weightUnit } = useSettings();
  const routine = useLiveQuery(() => (draft?.routineId ? db.routines.get(draft.routineId) : undefined), [draft?.routineId]);
  const [updateRoutine, setUpdateRoutine] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  if (!draft) return null;
  const stats = draftStats(draft);
  const duration = (Date.now() - draft.startedAt) / 1000;

  const save = async () => {
    setSaving(true);
    try {
      const w = store.getState().toWorkout(Date.now());
      if (!w) return;
      await saveWorkout(w);
      if (updateRoutine && routine) await updateRoutineFromWorkout(routine.id, w);
      store.getState().discard();
      useRestTimer.getState().skip();
      haptic([20, 60, 20]);
      onOpenChange(false);
      router.replace(`/workouts/view?id=${w.id}&done=1`);
    } catch (e) {
      console.error(e);
      toast.error("Could not save the workout. Your data is still kept in the active workout.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Save Workout">
      <div className="space-y-4 px-4 pb-6">
        <div>
          <Label htmlFor="finish-name">Workout title</Label>
          <Input id="finish-name" value={draft.name} onChange={(e) => store.getState().patch({ name: e.target.value })} data-testid="finish-name" />
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-surface-2 p-3 text-center">
          <div><div className="text-[12px] text-muted">Duration</div><div className="font-semibold tabular"><Clock className="mr-1 inline h-3.5 w-3.5" />{formatDuration(duration)}</div></div>
          <div><div className="text-[12px] text-muted">Volume</div><div className="font-semibold tabular">{formatVolume(stats.volume, weightUnit)}</div></div>
          <div><div className="text-[12px] text-muted">Sets</div><div className="font-semibold tabular">{stats.sets}</div></div>
        </div>
        <LocationField value={draft.location} onChange={(l) => store.getState().patch({ location: l })} />
        <div>
          <Label htmlFor="finish-notes">Description</Label>
          <Textarea id="finish-notes" value={draft.notes} onChange={(e) => store.getState().patch({ notes: e.target.value })} placeholder="How did your workout go?" />
        </div>
        {routine && (
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3 py-3">
            <span className="text-[15px]">Update &ldquo;{routine.name}&rdquo; with this workout&apos;s sets and weights</span>
            <Switch checked={updateRoutine} onCheckedChange={setUpdateRoutine} />
          </label>
        )}
        <Button className="h-12 w-full text-[16px]" variant="success" onClick={save} disabled={saving} data-testid="save-workout">
          {saving ? "Saving…" : "Save Workout"}
        </Button>
      </div>
    </Sheet>
  );
}
