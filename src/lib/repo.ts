import type { BodyDetails, Sex } from "./calories";
import { db, kvGet, kvSet } from "./db";
import { uid } from "./id";
import type {
  Exercise,
  Folder,
  Measurement,
  MeasurementType,
  ProgressPhoto,
  Routine,
  RoutineExercise,
  WeeklySchedule,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from "./types";

// ---------- Exercise library ----------

export const EXERCISE_SEED_VERSION = 1;
export const EXERCISE_IMAGE_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";

/** Loads the built-in exercise library into IndexedDB on first run (or when the dataset version changes). */
export async function ensureSeeded(): Promise<void> {
  const v = await kvGet<number>("exerciseSeedVersion", 0);
  if (v >= EXERCISE_SEED_VERSION && (await db.exercises.count()) > 0) return;
  const data = (await import("@/data/exercises.json")).default as unknown as Exercise[];
  await db.transaction("rw", db.exercises, db.kv, async () => {
    const existing = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    await db.exercises.bulkPut(
      data.map((e) => ({ ...e, custom: false, archived: existing.get(e.id)?.archived ?? false })),
    );
    await kvSet("exerciseSeedVersion", EXERCISE_SEED_VERSION);
  });
}

export function normalizeName(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function createCustomExercise(input: Omit<Exercise, "id" | "custom" | "createdAt" | "updatedAt">) {
  const now = Date.now();
  const ex: Exercise = { ...input, id: uid("cx_"), custom: true, createdAt: now, updatedAt: now };
  await db.exercises.put(ex);
  return ex;
}

export async function updateExercise(id: string, patch: Partial<Exercise>) {
  await db.exercises.update(id, { ...patch, updatedAt: Date.now() });
}

/** Custom exercises that are used in history are archived instead of deleted, so history stays intact. */
export async function deleteCustomExercise(id: string) {
  const used = await db.workouts.where("exerciseIds").equals(id).count();
  if (used > 0) await updateExercise(id, { archived: true });
  else await db.exercises.delete(id);
  return used > 0 ? "archived" : "deleted";
}

/** Alternatives: same primary muscle and mechanic, different equipment or variation. */
export function findAlternatives(ex: Exercise, all: Exercise[], limit = 8) {
  return all
    .filter((o) => o.id !== ex.id && !o.archived && o.primaryMuscle === ex.primaryMuscle && o.type === ex.type)
    .map((o) => {
      let score = 0;
      if (o.mechanic && o.mechanic === ex.mechanic) score += 2;
      if (o.equipment !== ex.equipment) score += 1;
      score += o.secondaryMuscles.filter((m) => ex.secondaryMuscles.includes(m)).length * 0.5;
      if (o.popular) score += 1.5;
      return { o, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.o);
}

// ---------- Workouts ----------

export function withDerived(w: Workout): Workout {
  return { ...w, exerciseIds: [...new Set(w.exercises.map((e) => e.exerciseId))] };
}

export async function saveWorkout(w: Workout) {
  const now = Date.now();
  const rec = withDerived({ ...w, createdAt: w.createdAt || now, updatedAt: now });
  await db.workouts.put(rec);
  return rec;
}

export async function deleteWorkout(id: string) {
  await db.workouts.delete(id);
}

export async function getAllWorkouts() {
  return db.workouts.orderBy("startedAt").reverse().toArray();
}

/** Creates a copy of a workout dated now (e.g. "repeat this workout" as a logged entry). */
export async function duplicateWorkout(id: string) {
  const w = await db.workouts.get(id);
  if (!w) return null;
  const dur = w.endedAt - w.startedAt;
  const now = Date.now();
  const copy: Workout = {
    ...structuredClone(w),
    id: uid("w_"),
    name: `${w.name} (copy)`,
    startedAt: now - dur,
    endedAt: now,
    createdAt: now,
    updatedAt: now,
    source: "app",
    exercises: w.exercises.map((e) => ({ ...e, id: uid("we_"), sets: e.sets.map((s) => ({ ...s, id: uid("s_") })) })),
  };
  return saveWorkout(copy);
}

/**
 * The sets logged for an exercise in the most recent workout before `before`
 * (used for the "Previous" column and auto-filling values).
 */
export async function getPreviousSets(exerciseId: string, before = Date.now(), excludeWorkoutId?: string): Promise<WorkoutSet[]> {
  const list = await db.workouts.where("exerciseIds").equals(exerciseId).toArray();
  const prior = list
    .filter((w) => w.startedAt < before && w.id !== excludeWorkoutId)
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const w of prior) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.completed));
    if (sets.length) return sets;
  }
  return [];
}

export async function getExerciseWorkouts(exerciseId: string) {
  const list = await db.workouts.where("exerciseIds").equals(exerciseId).toArray();
  return list.sort((a, b) => b.startedAt - a.startedAt);
}

// ---------- Routines & folders ----------

export async function saveRoutine(r: Routine) {
  const now = Date.now();
  const rec = { ...r, createdAt: r.createdAt || now, updatedAt: now };
  await db.routines.put(rec);
  return rec;
}

export async function nextRoutineOrder(folderId: string | null) {
  const all = await db.routines.toArray();
  return all.filter((r) => (r.folderId ?? null) === folderId).reduce((m, r) => Math.max(m, r.order + 1), 0);
}

export async function duplicateRoutine(id: string) {
  const r = await db.routines.get(id);
  if (!r) return null;
  const copy: Routine = {
    ...structuredClone(r),
    id: uid("r_"),
    name: `${r.name} (copy)`,
    order: await nextRoutineOrder(r.folderId ?? null),
    createdAt: 0,
    exercises: remapExerciseIds(r.exercises),
  };
  return saveRoutine(copy);
}

function remapExerciseIds<T extends RoutineExercise | WorkoutExercise>(list: T[]): T[] {
  const ss = new Map<string, string>();
  return list.map((e) => ({
    ...e,
    id: uid("re_"),
    supersetId: e.supersetId ? ss.get(e.supersetId) ?? (ss.set(e.supersetId, uid("ss_")), ss.get(e.supersetId)!) : null,
    sets: e.sets.map((s) => ({ ...s, id: uid("s_") })),
  }));
}

export async function deleteRoutine(id: string) {
  await db.routines.delete(id);
  const schedule = await getSchedule();
  let changed = false;
  for (const k of Object.keys(schedule)) {
    const key = Number(k) as keyof WeeklySchedule;
    if (schedule[key] === id) {
      schedule[key] = null;
      changed = true;
    }
  }
  if (changed) await setSchedule(schedule);
}

/** Convert a completed workout into a reusable routine. */
export async function workoutToRoutine(w: Workout, name = w.name, folderId: string | null = null) {
  const now = Date.now();
  const r: Routine = {
    id: uid("r_"),
    name,
    notes: w.notes,
    folderId,
    order: await nextRoutineOrder(folderId),
    createdAt: now,
    updatedAt: now,
    exercises: remapExerciseIds(
      w.exercises.map((e) => ({
        id: e.id,
        exerciseId: e.exerciseId,
        notes: e.notes,
        supersetId: e.supersetId,
        restSeconds: e.restSeconds,
        sets: e.sets.map((s) => ({
          id: s.id,
          type: s.type,
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          duration: s.duration ?? null,
          distance: s.distance ?? null,
          floors: s.floors ?? null,
        })),
      })),
    ),
  };
  return saveRoutine(r);
}

export async function saveFolder(f: Folder) {
  const now = Date.now();
  await db.folders.put({ ...f, createdAt: f.createdAt || now, updatedAt: now });
}

/** Deleting a folder keeps its routines (moved to "My Routines") unless deleteRoutines is true. */
export async function deleteFolder(id: string, deleteRoutines = false) {
  await db.transaction("rw", db.folders, db.routines, async () => {
    const rs = await db.routines.where("folderId").equals(id).toArray();
    if (deleteRoutines) await db.routines.bulkDelete(rs.map((r) => r.id));
    else await db.routines.bulkPut(rs.map((r) => ({ ...r, folderId: null, updatedAt: Date.now() })));
    await db.folders.delete(id);
  });
}

export async function getSchedule(): Promise<WeeklySchedule> {
  return kvGet<WeeklySchedule>("schedule", {});
}
export async function setSchedule(s: WeeklySchedule) {
  await kvSet("schedule", s);
}

// ---------- Measurements & photos ----------

export async function addMeasurement(type: MeasurementType, value: number, date = Date.now()) {
  const now = Date.now();
  const m: Measurement = { id: uid("m_"), type, value, date, createdAt: now, updatedAt: now };
  await db.measurements.put(m);
  return m;
}
export async function deleteMeasurement(id: string) {
  await db.measurements.delete(id);
}
export async function getMeasurements(type: MeasurementType) {
  return db.measurements.where("[type+date]").between([type, -Infinity], [type, Infinity]).toArray();
}

export async function addPhoto(blob: Blob, date = Date.now(), note?: string) {
  const now = Date.now();
  const p: ProgressPhoto = { id: uid("p_"), blob, date, note, createdAt: now, updatedAt: now };
  await db.photos.put(p);
  return p;
}
export async function deletePhoto(id: string) {
  await db.photos.delete(id);
}

// ---------- Profile ----------

export interface Profile {
  name: string;
  bio?: string;
  avatar?: string | null; // data URL (small, resized)
  /** Body details, all optional. Weight is kept as bodyweight measurements so it has a history. */
  heightCm?: number | null;
  birthYear?: number | null;
  sex?: Sex | null;
}
export async function getProfile(): Promise<Profile> {
  return kvGet<Profile>("profile", { name: "Athlete" });
}
export async function setProfile(p: Profile) {
  await kvSet("profile", p);
}

/** Body weight on a date: the latest entry on or before it, else the earliest one after it. */
export async function bodyweightOn(date = Date.now()): Promise<number | null> {
  const all = await getMeasurements("bodyweight");
  if (!all.length) return null;
  const endOfDay = date + 24 * 3600_000;
  const before = all.filter((m) => m.date <= endOfDay);
  return (before.length ? before[before.length - 1] : all[0]).value;
}

export async function getBodyDetails(date = Date.now()): Promise<BodyDetails> {
  const [p, weightKg] = await Promise.all([getProfile(), bodyweightOn(date)]);
  return { weightKg, heightCm: p.heightCm ?? null, birthYear: p.birthYear ?? null, sex: p.sex ?? null };
}

/** Saves body details. A new weight is added as a bodyweight entry (so Progress keeps its history). */
export async function saveBodyDetails(b: BodyDetails) {
  const p = await getProfile();
  await setProfile({ ...p, heightCm: b.heightCm ?? null, birthYear: b.birthYear ?? null, sex: b.sex ?? null });
  if (b.weightKg) {
    const current = await bodyweightOn();
    if (current == null || Math.abs(current - b.weightKg) > 0.04) await addMeasurement("bodyweight", b.weightKg);
  }
}

export function hasBodyDetails(b: BodyDetails) {
  return !!(b.weightKg || b.heightCm || b.birthYear || b.sex);
}

/** Overwrites a routine's exercises/sets with what was actually done in a workout (keeps rep ranges where set counts match). */
export async function updateRoutineFromWorkout(routineId: string, w: Workout) {
  const r = await db.routines.get(routineId);
  if (!r) return null;
  const exercises = w.exercises.map((e, i) => {
    const old = r.exercises.find((x, j) => x.exerciseId === e.exerciseId && j === i) ?? r.exercises.find((x) => x.exerciseId === e.exerciseId);
    return {
      id: uid("re_"),
      exerciseId: e.exerciseId,
      notes: e.notes ?? old?.notes,
      supersetId: e.supersetId ?? null,
      restSeconds: e.restSeconds ?? old?.restSeconds ?? null,
      sets: e.sets.map((s, k) => ({
        id: uid("s_"),
        type: s.type,
        weight: s.weight ?? null,
        reps: s.reps ?? null,
        repsMax: old?.sets[k]?.repsMax ?? null,
        duration: s.duration ?? null,
        distance: s.distance ?? null,
        floors: s.floors ?? null,
      })),
    };
  });
  return saveRoutine({ ...r, exercises });
}
