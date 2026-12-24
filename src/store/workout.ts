/**
 * Workout draft store. Used for the live (active) workout and for editing a saved workout.
 * State is persisted synchronously to localStorage on every change, so a reload, crash or
 * closed tab never loses a logged set. The draft is only written to IndexedDB on finish.
 */
import { createStore, type StoreApi } from "zustand/vanilla";
import { persist } from "zustand/middleware";
import { uid } from "@/lib/id";
import type { Routine, SetType, Workout, WorkoutExercise, WorkoutLocation, WorkoutSet } from "@/lib/types";

export interface SetTarget {
  weight?: number | null;
  reps?: number | null;
  repsMax?: number | null;
  duration?: number | null;
  distance?: number | null;
  floors?: number | null;
}
export type DraftSet = WorkoutSet & { target?: SetTarget };
export type DraftExercise = Omit<WorkoutExercise, "sets"> & { sets: DraftSet[] };

export interface Draft {
  id: string;
  name: string;
  notes: string;
  startedAt: number;
  endedAt?: number; // only for editing saved workouts
  routineId: string | null;
  location?: WorkoutLocation | null;
  exercises: DraftExercise[];
  createdAt?: number;
}

export interface WorkoutState {
  draft: Draft | null;
  start: (opts?: { name?: string; routine?: Routine }) => Draft;
  load: (w: Workout) => void;
  discard: () => void;
  patch: (p: Partial<Omit<Draft, "exercises">>) => void;
  addExercises: (exerciseIds: string[], restSeconds?: number | null) => void;
  removeExercise: (weId: string) => void;
  replaceExercise: (weId: string, exerciseId: string) => void;
  reorderExercises: (orderedIds: string[]) => void;
  patchExercise: (weId: string, p: Partial<Omit<DraftExercise, "sets" | "id">>) => void;
  toggleSuperset: (weIdA: string, weIdB: string) => void;
  removeFromSuperset: (weId: string) => void;
  addSet: (weId: string) => void;
  removeSet: (weId: string, setId: string) => void;
  restoreSet: (weId: string, set: DraftSet, index: number) => void;
  moveSet: (weId: string, setId: string, dir: -1 | 1) => void;
  updateSet: (weId: string, setId: string, p: Partial<DraftSet>) => void;
  setSetType: (weId: string, setId: string, type: SetType) => void;
  /** Builds the final Workout from the draft (completed sets only, empty exercises dropped). */
  toWorkout: (endedAt?: number) => Workout | null;
}

const newSet = (type: SetType = "normal", target?: SetTarget): DraftSet => ({
  id: uid("s_"),
  type,
  weight: null,
  reps: null,
  duration: null,
  distance: null,
  floors: null,
  rpe: null,
  completed: false,
  target,
});

function mapEx(d: Draft, weId: string, fn: (e: DraftExercise) => DraftExercise): Draft {
  return { ...d, exercises: d.exercises.map((e) => (e.id === weId ? fn(e) : e)) };
}

export function createWorkoutStore(persistKey: string): StoreApi<WorkoutState> {
  return createStore<WorkoutState>()(
    persist(
      (set, get) => {
        const upd = (fn: (d: Draft) => Draft) => {
          const d = get().draft;
          if (d) set({ draft: fn(d) });
        };
        return {
          draft: null,
          start: (opts = {}) => {
            const now = Date.now();
            const r = opts.routine;
            const ssMap = new Map<string, string>();
            const draft: Draft = {
              id: uid("w_"),
              name: opts.name || r?.name || defaultWorkoutName(now),
              notes: "",
              startedAt: now,
              routineId: r?.id || null,
              exercises: (r?.exercises ?? []).map((re) => ({
                id: uid("we_"),
                exerciseId: re.exerciseId,
                notes: re.notes ?? "",
                restSeconds: re.restSeconds ?? null,
                supersetId: re.supersetId ? ssMap.get(re.supersetId) ?? (ssMap.set(re.supersetId, uid("ss_")), ssMap.get(re.supersetId)!) : null,
                sets: re.sets.map((rs) =>
                  newSet(rs.type, { weight: rs.weight, reps: rs.reps, repsMax: rs.repsMax, duration: rs.duration, distance: rs.distance, floors: rs.floors }),
                ),
              })),
            };
            set({ draft });
            return draft;
          },
          load: (w) =>
            set({
              draft: {
                id: w.id,
                name: w.name,
                notes: w.notes ?? "",
                startedAt: w.startedAt,
                endedAt: w.endedAt,
                routineId: w.routineId ?? null,
                location: w.location ?? null,
                createdAt: w.createdAt,
                exercises: structuredClone(w.exercises).map((e) => ({ ...e, notes: e.notes ?? "" })),
              },
            }),
          discard: () => set({ draft: null }),
          patch: (p) => upd((d) => ({ ...d, ...p })),
          addExercises: (ids, rest) =>
            upd((d) => ({
              ...d,
              exercises: [
                ...d.exercises,
                ...ids.map((exerciseId) => ({
                  id: uid("we_"),
                  exerciseId,
                  notes: "",
                  restSeconds: rest ?? null,
                  supersetId: null,
                  sets: [newSet()],
                })),
              ],
            })),
          removeExercise: (weId) => upd((d) => normalizeSupersets({ ...d, exercises: d.exercises.filter((e) => e.id !== weId) })),
          replaceExercise: (weId, exerciseId) =>
            upd((d) => mapEx(d, weId, (e) => ({ ...e, exerciseId, sets: e.sets.map((s) => ({ ...s, completed: false, weight: null, reps: null })) }))),
          reorderExercises: (ids) =>
            upd((d) => {
              const byId = new Map(d.exercises.map((e) => [e.id, e]));
              const next = ids.map((id) => byId.get(id)).filter(Boolean) as DraftExercise[];
              return normalizeSupersets({ ...d, exercises: next });
            }),
          patchExercise: (weId, p) => upd((d) => mapEx(d, weId, (e) => ({ ...e, ...p }))),
          toggleSuperset: (a, b) =>
            upd((d) => {
              const ea = d.exercises.find((e) => e.id === a);
              const eb = d.exercises.find((e) => e.id === b);
              if (!ea || !eb) return d;
              const ssId = ea.supersetId || eb.supersetId || uid("ss_");
              // Group them and move b directly after the last member of a's group
              const others = d.exercises.filter((e) => e.id !== b);
              const lastIdx = others.reduce((idx, e, i) => (e.id === a || (ssId && e.supersetId === ssId) ? i : idx), -1);
              others.splice(lastIdx + 1, 0, { ...eb, supersetId: ssId });
              return normalizeSupersets({ ...d, exercises: others.map((e) => (e.id === a ? { ...e, supersetId: ssId } : e)) });
            }),
          removeFromSuperset: (weId) => upd((d) => normalizeSupersets(mapEx(d, weId, (e) => ({ ...e, supersetId: null })))),
          addSet: (weId) =>
            upd((d) =>
              mapEx(d, weId, (e) => {
                const last = e.sets[e.sets.length - 1];
                const type: SetType = last && last.type !== "warmup" ? last.type : "normal";
                return { ...e, sets: [...e.sets, newSet(type, last?.target ? { ...last.target } : undefined)] };
              }),
            ),
          removeSet: (weId, setId) => upd((d) => mapEx(d, weId, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) }))),
          restoreSet: (weId, s, index) =>
            upd((d) =>
              mapEx(d, weId, (e) => {
                const sets = [...e.sets];
                sets.splice(Math.min(index, sets.length), 0, s);
                return { ...e, sets };
              }),
            ),
          moveSet: (weId, setId, dir) =>
            upd((d) =>
              mapEx(d, weId, (e) => {
                const i = e.sets.findIndex((s) => s.id === setId);
                const j = i + dir;
                if (i < 0 || j < 0 || j >= e.sets.length) return e;
                const sets = [...e.sets];
                [sets[i], sets[j]] = [sets[j], sets[i]];
                return { ...e, sets };
              }),
            ),
          updateSet: (weId, setId, p) =>
            upd((d) => mapEx(d, weId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...p } : s)) }))),
          setSetType: (weId, setId, type) =>
            upd((d) => mapEx(d, weId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, type } : s)) }))),
          toWorkout: (endedAt) => {
            const d = get().draft;
            if (!d) return null;
            const end = endedAt ?? d.endedAt ?? Date.now();
            const exercises: WorkoutExercise[] = d.exercises
              .map((e) => ({
                id: e.id,
                exerciseId: e.exerciseId,
                notes: e.notes?.trim() || undefined,
                supersetId: e.supersetId ?? null,
                restSeconds: e.restSeconds ?? null,
                sets: e.sets
                  .filter((s) => s.completed)
                  .map(({ target: _t, ...s }) => s),
              }))
              .filter((e) => e.sets.length > 0);
            return {
              id: d.id,
              name: d.name.trim() || defaultWorkoutName(d.startedAt),
              notes: d.notes.trim() || undefined,
              startedAt: d.startedAt,
              endedAt: Math.max(end, d.startedAt),
              exercises,
              exerciseIds: [...new Set(exercises.map((e) => e.exerciseId))],
              routineId: d.routineId,
              location: d.location ?? null,
              source: "app",
              createdAt: d.createdAt ?? Date.now(),
              updatedAt: Date.now(),
            };
          },
        };
      },
      { name: persistKey, version: 1, partialize: (s) => ({ draft: s.draft }) as Partial<WorkoutState> },
    ),
  );
}

/** A superset needs at least two adjacent members; lone or split members are ungrouped. */
export function normalizeSupersets(d: Draft): Draft {
  const ex = d.exercises.map((e) => ({ ...e }));
  // split non-adjacent runs
  const seen = new Set<string>();
  for (let i = 0; i < ex.length; i++) {
    const id = ex[i].supersetId;
    if (!id) continue;
    if (seen.has(id) && ex[i - 1]?.supersetId !== id) ex[i].supersetId = uid("ss_");
    seen.add(id);
  }
  const counts = new Map<string, number>();
  for (const e of ex) if (e.supersetId) counts.set(e.supersetId, (counts.get(e.supersetId) || 0) + 1);
  for (const e of ex) if (e.supersetId && (counts.get(e.supersetId) || 0) < 2) e.supersetId = null;
  return { ...d, exercises: ex };
}

export function defaultWorkoutName(t: number) {
  const h = new Date(t).getHours();
  if (h < 5) return "Night Workout";
  if (h < 12) return "Morning Workout";
  if (h < 17) return "Afternoon Workout";
  if (h < 21) return "Evening Workout";
  return "Night Workout";
}

export function draftStats(d: Draft) {
  let sets = 0, volume = 0;
  for (const e of d.exercises)
    for (const s of e.sets)
      if (s.completed) {
        sets++;
        volume += (s.weight || 0) * (s.reps || 0);
      }
  return { sets, volume };
}

/** Sets ticked off out of all sets planned, warm-ups included. */
export function draftProgress(d: Draft) {
  let done = 0, total = 0;
  for (const e of d.exercises) for (const s of e.sets) { total++; if (s.completed) done++; }
  return { done, total };
}

// Singleton stores (browser only)
export const activeWorkoutStore = createWorkoutStore("repcraft-active-workout");
export const editWorkoutStore = createWorkoutStore("repcraft-edit-workout");
