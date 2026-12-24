"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useLiveQuery } from "dexie-react-hooks";
import type { StoreApi } from "zustand";
import {
  ArrowDown, ArrowUp, ArrowUpDown, Ellipsis, Lightbulb, TrendingUp, X, Flame, Link2, Link2Off, Plus, RefreshCw, StickyNote, Timer, Trash2, Zap, Skull, Circle,
} from "lucide-react";
import { db } from "@/lib/db";
import { detectSetPRs, exerciseBests, PR_LABEL, type PRKind } from "@/lib/analytics";
import { ActionSheet, Sheet } from "@/components/ui/sheet";
import { Chip } from "@/components/ui/misc";
import { useSettings } from "@/store/settings";
import { useRestTimer } from "@/store/timer";
import type { DraftExercise, DraftSet, WorkoutState } from "@/store/workout";
import type { Exercise, SetType, WorkoutSet } from "@/lib/types";
import { REST_PRESETS, SET_TYPE_META } from "@/lib/constants";
import { formatDuration, formatWeight } from "@/lib/units";
import { cueFor } from "@/lib/cues";
import { suggestNext } from "@/lib/progression";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";
import { fieldHeader, fieldsFor, missingRequired, SetRow } from "./set-row";

export interface CardContext {
  store: StoreApi<WorkoutState>;
  mode: "active" | "edit";
  draftId: string;
  startedAt: number;
  supersetColor?: string;
  /** In a superset, rest only starts after the last exercise of the group. */
  isLastOfGroup: boolean;
  onReplace: (weId: string) => void;
  onReorder: () => void;
  onSuperset: (weId: string) => void;
}

export function useExerciseHistory(exerciseId: string, startedAt: number, draftId: string) {
  return useLiveQuery(async () => {
    const list = await db.workouts.where("exerciseIds").equals(exerciseId).toArray();
    const prior = list.filter((w) => w.id !== draftId && w.startedAt < startedAt).sort((a, b) => b.startedAt - a.startedAt);
    let previous: WorkoutSet[] = [];
    for (const w of prior) {
      const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.completed));
      if (sets.length) { previous = sets; break; }
    }
    return { prior, previous };
  }, [exerciseId, startedAt, draftId]);
}

export function ExerciseCard({ we, ex, ctx }: { we: DraftExercise; ex: Exercise | undefined; ctx: CardContext }) {
  const { weightUnit: wu, distanceUnit: du, defaultRestSeconds, showCues, showSuggestions } = useSettings();
  const s = ctx.store.getState();
  const type = ex?.type ?? "weight_reps";
  const fields = fieldsFor(type);
  const hist = useExerciseHistory(we.exerciseId, ctx.startedAt, ctx.draftId);
  const [menu, setMenu] = React.useState(false);
  const [restOpen, setRestOpen] = React.useState(false);
  const [typeMenu, setTypeMenu] = React.useState<string | null>(null);
  const [shakeId, setShakeId] = React.useState<string | null>(null);
  const [showNotes, setShowNotes] = React.useState(!!we.notes);
  const notesRef = React.useRef<HTMLTextAreaElement>(null);
  const restSeconds = we.restSeconds ?? defaultRestSeconds;

  // Previous values are matched per set type (warm-ups to warm-ups, working sets to working sets)
  const previousFor = React.useMemo(() => {
    const prev = hist?.previous ?? [];
    const warm = prev.filter((x) => x.type === "warmup");
    const work = prev.filter((x) => x.type !== "warmup");
    let wi = 0, ki = 0;
    return we.sets.map((st) => (st.type === "warmup" ? warm[wi++] : work[ki++]));
  }, [hist?.previous, we.sets]);

  // PRs for completed sets, against history before this workout plus earlier sets this session
  const prMap = React.useMemo(() => {
    const m = new Map<string, PRKind[]>();
    if (!hist) return m;
    const bests = exerciseBests(hist.prior, we.exerciseId, type);
    for (const st of we.sets) {
      if (!st.completed) continue;
      const prs = detectSetPRs(st, type, bests);
      if (prs.length) m.set(st.id, prs);
      const merged = exerciseBests([{ id: "_", name: "", startedAt: 0, endedAt: 0, exerciseIds: [], createdAt: 0, updatedAt: 0, exercises: [{ id: "_", exerciseId: we.exerciseId, sets: [st] }] }], we.exerciseId, type);
      for (const k of Object.keys(merged) as (PRKind | "sessionVolume")[]) {
        if (k === "sessionVolume") continue;
        if (!bests[k] || merged[k]!.value > bests[k]!.value) bests[k] = merged[k];
      }
    }
    return m;
  }, [hist, we.sets, we.exerciseId, type]);

  const cue = showCues && ctx.mode === "active" ? cueFor(ex) : null;
  const firstWork = we.sets.find((x) => x.type !== "warmup");
  const suggestion = React.useMemo(() => {
    if (!showSuggestions || ctx.mode !== "active" || !ex || !hist) return null;
    return suggestNext({ ex, previous: hist.previous, range: { min: firstWork?.target?.reps, max: firstWork?.target?.repsMax }, unit: wu });
  }, [showSuggestions, ctx.mode, ex, hist, firstWork?.target?.reps, firstWork?.target?.repsMax, wu]);
  const open = we.sets.filter((x) => x.type !== "warmup" && !x.completed && x.weight == null && x.reps == null);
  const applySuggestion = () => {
    if (!suggestion) return;
    for (const x of open) s.updateSet(we.id, x.id, { weight: suggestion.weightKg, reps: suggestion.reps });
    haptic(10);
    toast.success(`Set to ${formatWeight(suggestion.weightKg, wu)} × ${suggestion.reps}`);
  };
  const hideCues = () => {
    useSettings.getState().set({ showCues: false });
    toast("Form cues hidden", { description: "Turn them back on in Settings.", action: { label: "Undo", onClick: () => useSettings.getState().set({ showCues: true }) } });
  };

  let workingIdx = 0;
  const numbers = we.sets.map((st) => (st.type === "warmup" ? -1 : ++workingIdx));

  const toggle = (st: DraftSet, i: number) => {
    if (st.completed) {
      s.updateSet(we.id, st.id, { completed: false });
      haptic(5);
      return;
    }
    const prev = previousFor[i];
    const t = st.target;
    const filled: Partial<DraftSet> = {};
    for (const f of fields) {
      if (st[f] != null) continue;
      const v = prev?.[f] ?? (f === "reps" ? t?.reps : t?.[f]) ?? null;
      if (v != null) filled[f] = v;
    }
    const merged = { ...st, ...filled };
    const missing = missingRequired(type, merged);
    if (missing) {
      setShakeId(st.id);
      setTimeout(() => setShakeId(null), 400);
      haptic([30, 40, 30]);
      toast.error(`Enter ${missing === "reps" ? "reps" : missing} to complete this set`);
      return;
    }
    s.updateSet(we.id, st.id, { ...filled, completed: true });
    haptic(15);
    // PR celebration
    if (hist) {
      const prs = detectSetPRs({ ...merged, completed: true }, type, exerciseBests(hist.prior, we.exerciseId, type));
      const sessionBest = we.sets.filter((x) => x.completed && x.id !== st.id);
      const beatsSession = sessionBest.every((x) => (x.weight ?? 0) * (x.reps ?? 0) <= (merged.weight ?? 0) * (merged.reps ?? 0));
      if (prs.length && beatsSession) toast.success(`New PR – ${ex?.name}`, { description: prs.map((k) => PR_LABEL[k]).join(" · "), icon: "🏆" });
    }
    if (ctx.mode === "active" && ctx.isLastOfGroup && restSeconds > 0) useRestTimer.getState().start(restSeconds, ex?.name ?? "");
  };

  const fillPrevious = (st: DraftSet, i: number) => {
    const prev = previousFor[i];
    if (!prev || st.completed) return;
    const p: Partial<DraftSet> = {};
    for (const f of fields) p[f] = prev[f] ?? null;
    s.updateSet(we.id, st.id, p);
    haptic(5);
  };

  const deleteSet = (st: DraftSet) => {
    const index = we.sets.findIndex((x) => x.id === st.id);
    s.removeSet(we.id, st.id);
    haptic(10);
    toast("Set deleted", { action: { label: "Undo", onClick: () => s.restoreSet(we.id, st, index) }, duration: 4000 });
  };

  const typeMenuSet = we.sets.find((x) => x.id === typeMenu);
  const setTypeIcons: Record<SetType, React.ReactNode> = {
    normal: <Circle className="h-4 w-4" />, warmup: <Flame className="h-4 w-4 text-warning" />, drop: <Zap className="h-4 w-4 text-drop" />, failure: <Skull className="h-4 w-4 text-danger" />,
  };

  return (
    <section
      className={cn("overflow-hidden rounded-2xl bg-surface", ctx.supersetColor && "border-l-4")}
      style={ctx.supersetColor ? { borderLeftColor: ctx.supersetColor } : undefined}
      data-testid="exercise-card"
    >
      <div className="flex items-center gap-3 px-3 pt-3">
        <ExerciseThumb ex={ex} size={40} />
        <div className="min-w-0 flex-1">
          <Link href={`/exercise?id=${encodeURIComponent(we.exerciseId)}`} className="block truncate text-[16px] font-semibold text-accent" data-testid="exercise-name">
            {ex?.name ?? "Unknown exercise"}
          </Link>
          {ctx.supersetColor && <div className="text-[12px] font-semibold" style={{ color: ctx.supersetColor }}>Superset</div>}
        </div>
        <button aria-label="Exercise options" onClick={() => setMenu(true)} className="grid h-10 w-10 place-items-center rounded-full text-muted active:bg-surface-2" data-testid="exercise-menu">
          <Ellipsis className="h-5 w-5" />
        </button>
      </div>

      {cue && (
        <div className="mx-3 mt-2 flex items-start gap-2 rounded-lg bg-surface-2 py-1.5 pl-2.5 pr-1 text-[13px] leading-snug text-muted" data-testid="form-cue">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="flex-1">{cue}</span>
          <button aria-label="Hide form cues" onClick={hideCues} className="grid h-6 w-6 shrink-0 place-items-center rounded-full active:bg-surface-3" data-testid="hide-cues"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {suggestion && (
        <div className="mx-3 mt-2 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent-soft px-2.5 py-1.5" data-testid="next-target" data-kind={suggestion.kind}>
          <TrendingUp className="h-4 w-4 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="tabular text-[14px] font-semibold">{suggestion.kind === "increase" ? "Go up: " : "Aim for "}{formatWeight(suggestion.weightKg, wu)} × {suggestion.reps}</div>
            <div className="text-[12px] leading-snug text-muted">{suggestion.reason}</div>
          </div>
          {open.length > 0 && <button onClick={applySuggestion} className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-[13px] font-semibold text-accent-foreground" data-testid="use-target">Use</button>}
        </div>
      )}

      {(showNotes || we.notes) && (
        <textarea
          ref={notesRef}
          value={we.notes ?? ""}
          onChange={(e) => s.patchExercise(we.id, { notes: e.target.value })}
          placeholder="Add notes here..."
          rows={1}
          className="mx-3 mt-2 w-[calc(100%-1.5rem)] resize-none rounded-lg bg-transparent px-1 text-[15px] text-foreground outline-none placeholder:text-muted"
        />
      )}

      {ctx.mode === "active" && (
        <button onClick={() => setRestOpen(true)} className="mx-3 mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-accent" data-testid="rest-setting">
          <Timer className="h-4 w-4" /> Rest Timer: {restSeconds > 0 ? formatDuration(restSeconds) : "OFF"}
          {!ctx.isLastOfGroup && restSeconds > 0 && <span className="text-muted">(after superset)</span>}
        </button>
      )}

      <div className="mt-2 grid items-center gap-2 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted"
        style={{ gridTemplateColumns: `2.25rem minmax(0,1.3fr) repeat(${fields.length}, minmax(0,1fr)) 2.5rem` }}>
        <div className="text-center">Set</div>
        <div className="text-center">Previous</div>
        {fields.map((f) => <div key={f} className="text-center">{fieldHeader(f, type, wu, du)}</div>)}
        <div className="grid place-items-center"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6 9 17l-5-5" /></svg></div>
      </div>

      {we.sets.map((st, i) => (
        <SetRow
          key={st.id}
          set={st}
          index={numbers[i]}
          type={type}
          previous={previousFor[i]}
          wu={wu}
          du={du}
          prs={prMap.get(st.id)}
          shake={shakeId === st.id}
          onUpdate={(p) => s.updateSet(we.id, st.id, p)}
          onToggle={() => toggle(st, i)}
          onDelete={() => deleteSet(st)}
          onTypeMenu={() => setTypeMenu(st.id)}
          onFillPrevious={() => fillPrevious(st, i)}
        />
      ))}

      <div className="p-3 pt-2">
        <button onClick={() => { s.addSet(we.id); haptic(5); }} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-[15px] font-semibold active:bg-surface-3" data-testid="add-set">
          <Plus className="h-4 w-4" /> Add Set
        </button>
      </div>

      <ActionSheet
        open={menu}
        onOpenChange={setMenu}
        title={ex?.name}
        actions={[
          { label: we.notes || showNotes ? "Edit note" : "Add note", icon: <StickyNote className="h-5 w-5" />, onClick: () => { setShowNotes(true); setTimeout(() => notesRef.current?.focus(), 250); } },
          { label: "Replace exercise", icon: <RefreshCw className="h-5 w-5" />, onClick: () => ctx.onReplace(we.id) },
          { label: "Reorder exercises", icon: <ArrowUpDown className="h-5 w-5" />, onClick: ctx.onReorder },
          { label: we.supersetId ? "Add to superset" : "Create superset", icon: <Link2 className="h-5 w-5" />, onClick: () => ctx.onSuperset(we.id) },
          { label: "Remove from superset", icon: <Link2Off className="h-5 w-5" />, onClick: () => s.removeFromSuperset(we.id), hidden: !we.supersetId },
          { label: "Rest timer", icon: <Timer className="h-5 w-5" />, onClick: () => setRestOpen(true), hidden: ctx.mode !== "active" },
          {
            label: "Remove exercise", icon: <Trash2 className="h-5 w-5" />, destructive: true,
            onClick: () => {
              const snapshot = ctx.store.getState().draft?.exercises;
              s.removeExercise(we.id);
              toast("Exercise removed", {
                action: {
                  label: "Undo",
                  onClick: () => {
                    if (snapshot) ctx.store.setState((st) => ({ draft: st.draft ? { ...st.draft, exercises: snapshot } : st.draft }));
                  },
                },
              });
            },
          },
        ]}
      />

      <Sheet open={restOpen} onOpenChange={setRestOpen} title="Rest Timer">
        <div className="px-4 pb-6">
          <p className="mb-3 text-sm text-muted">Starts automatically when you complete a set of {ex?.name}.</p>
          <div className="flex flex-wrap gap-2">
            <Chip active={we.restSeconds == null} onClick={() => { s.patchExercise(we.id, { restSeconds: null }); setRestOpen(false); }}>Default ({formatDuration(defaultRestSeconds)})</Chip>
            {REST_PRESETS.map((r) => (
              <Chip key={r} active={we.restSeconds === r} onClick={() => { s.patchExercise(we.id, { restSeconds: r }); setRestOpen(false); }}>{r === 0 ? "Off" : formatDuration(r)}</Chip>
            ))}
          </div>
        </div>
      </Sheet>

      <ActionSheet
        open={!!typeMenu}
        onOpenChange={(o) => !o && setTypeMenu(null)}
        title="Set Type"
        actions={[
          ...(Object.keys(SET_TYPE_META) as SetType[]).map((t) => ({
            label: SET_TYPE_META[t].label + (typeMenuSet?.type === t ? "  ✓" : ""),
            icon: setTypeIcons[t],
            onClick: () => { if (typeMenu) s.setSetType(we.id, typeMenu, t); },
          })),
          { label: "Move set up", icon: <ArrowUp className="h-5 w-5" />, onClick: () => typeMenu && s.moveSet(we.id, typeMenu, -1) },
          { label: "Move set down", icon: <ArrowDown className="h-5 w-5" />, onClick: () => typeMenu && s.moveSet(we.id, typeMenu, 1) },
          { label: "Delete set", icon: <Trash2 className="h-5 w-5" />, destructive: true, onClick: () => typeMenuSet && deleteSet(typeMenuSet) },
        ]}
      />
    </section>
  );
}
