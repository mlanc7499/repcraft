// Pure analytics functions. Everything here is computed from real saved workouts;
// nothing is estimated except where labelled (estimated 1RM).
import type { Exercise, ExerciseType, Workout, WorkoutSet } from "./types";

const DAY = 86_400_000;

export const usesWeight = (t: ExerciseType) =>
  t === "weight_reps" || t === "weighted_bodyweight" || t === "assisted_bodyweight" || t === "weight_duration" || t === "weight_distance";
export const usesReps = (t: ExerciseType) =>
  t === "weight_reps" || t === "reps_only" || t === "weighted_bodyweight" || t === "assisted_bodyweight";
export const usesDuration = (t: ExerciseType) => t === "duration" || t === "weight_duration" || t === "distance_duration" || t === "floors_duration";
export const usesFloors = (t: ExerciseType) => t === "floors_duration";
export const usesDistance = (t: ExerciseType) => t === "distance_duration" || t === "weight_distance";

/** Estimated one-rep max (Epley). Only meaningful for 1–12 reps; returns 0 for invalid input. */
export function estimate1RM(weight: number | null | undefined, reps: number | null | undefined): number {
  if (!weight || !reps || weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + Math.min(reps, 12) / 30);
}

/** Volume of a single set in kg. Assisted bodyweight contributes no volume. */
export function setVolume(s: WorkoutSet, type: ExerciseType): number {
  if (!s.completed) return 0;
  if (type === "assisted_bodyweight") return 0;
  if (usesWeight(type) && usesReps(type)) return (s.weight || 0) * (s.reps || 0);
  return 0;
}

export type ExerciseLookup = (id: string) => Pick<Exercise, "type" | "primaryMuscle" | "secondaryMuscles" | "name"> | undefined;

export function workoutVolume(w: Workout, lookup: ExerciseLookup): number {
  let v = 0;
  for (const we of w.exercises) {
    const t = lookup(we.exerciseId)?.type ?? "weight_reps";
    for (const s of we.sets) v += setVolume(s, t);
  }
  return v;
}

export function completedSetCount(w: Workout): number {
  return w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).length, 0);
}

export function workoutDurationSec(w: Pick<Workout, "startedAt" | "endedAt">): number {
  return Math.max(0, Math.round((w.endedAt - w.startedAt) / 1000));
}

// ---------- Personal records ----------

export type PRKind = "weight" | "1rm" | "setVolume" | "reps" | "duration" | "distance" | "floors";
export const PR_LABEL: Record<PRKind, string> = {
  weight: "Heaviest Weight",
  "1rm": "Best 1RM",
  setVolume: "Best Set Volume",
  reps: "Most Reps",
  duration: "Longest Duration",
  distance: "Longest Distance",
  floors: "Most Floors",
};

export interface PRRecord {
  value: number;
  workoutId: string;
  date: number;
  set?: WorkoutSet;
}
export type Bests = Partial<{ [K in PRKind]: PRRecord }> & { sessionVolume?: PRRecord };

function setMetrics(s: WorkoutSet, type: ExerciseType): Partial<{ [K in PRKind]: number }> {
  const m: Partial<{ [K in PRKind]: number }> = {};
  if (usesWeight(type) && type !== "assisted_bodyweight" && s.weight) m.weight = s.weight;
  if (usesWeight(type) && usesReps(type) && type !== "assisted_bodyweight" && s.weight && s.reps) {
    m["1rm"] = estimate1RM(s.weight, s.reps);
    m.setVolume = s.weight * s.reps;
  }
  if (usesReps(type) && s.reps) m.reps = s.reps;
  if (usesDuration(type) && s.duration) m.duration = s.duration;
  if (usesDistance(type) && s.distance) m.distance = s.distance;
  if (usesFloors(type) && s.floors) m.floors = s.floors;
  return m;
}

/** Records eligible sets: completed and not warm-ups. */
const eligible = (s: WorkoutSet) => s.completed && s.type !== "warmup";

/** All-time bests for one exercise across the given workouts. */
export function exerciseBests(workouts: Workout[], exerciseId: string, type: ExerciseType): Bests {
  const bests: Bests = {};
  const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
  for (const w of sorted) {
    let session = 0;
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        if (!eligible(s)) continue;
        session += setVolume(s, type);
        const m = setMetrics(s, type);
        for (const k of Object.keys(m) as PRKind[]) {
          const v = m[k]!;
          if (!bests[k] || v > bests[k]!.value) bests[k] = { value: v, workoutId: w.id, date: w.startedAt, set: s };
        }
      }
    }
    if (session > 0 && (!bests.sessionVolume || session > bests.sessionVolume.value))
      bests.sessionVolume = { value: session, workoutId: w.id, date: w.startedAt };
  }
  return bests;
}

/** Which record kinds a set would beat, given previous bests. */
export function detectSetPRs(s: WorkoutSet, type: ExerciseType, prior: Bests): PRKind[] {
  if (!eligible(s)) return [];
  const m = setMetrics(s, type);
  const out: PRKind[] = [];
  for (const k of Object.keys(m) as PRKind[]) {
    const prev = prior[k]?.value;
    // Only call it a PR when there is history to beat.
    if (prev !== undefined && m[k]! > prev + 1e-9) out.push(k);
  }
  return out;
}

/**
 * PR events for each set within a workout, comparing against all workouts strictly
 * before it, and against earlier sets in the same workout.
 */
export function workoutPRs(
  w: Workout,
  history: Workout[],
  lookup: ExerciseLookup,
): Map<string, PRKind[]> {
  const result = new Map<string, PRKind[]>();
  const before = history.filter((h) => h.id !== w.id && h.startedAt < w.startedAt);
  for (const we of w.exercises) {
    const type = lookup(we.exerciseId)?.type ?? "weight_reps";
    const bests = exerciseBests(before, we.exerciseId, type);
    for (const s of we.sets) {
      const prs = detectSetPRs(s, type, bests);
      if (prs.length) result.set(s.id, prs);
      // later sets in the same workout must beat this one
      const m = setMetrics(s, type);
      if (eligible(s))
        for (const k of Object.keys(m) as PRKind[])
          if (bests[k] && m[k]! > bests[k]!.value) bests[k] = { value: m[k]!, workoutId: w.id, date: w.startedAt, set: s };
    }
  }
  return result;
}

/** Chronological record progression for one metric. */
export function prHistory(workouts: Workout[], exerciseId: string, type: ExerciseType, kind: PRKind) {
  const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
  const events: { date: number; value: number; workoutId: string }[] = [];
  let best = -Infinity;
  for (const w of sorted)
    for (const we of w.exercises)
      if (we.exerciseId === exerciseId)
        for (const s of we.sets) {
          if (!eligible(s)) continue;
          const v = setMetrics(s, type)[kind];
          if (v !== undefined && v > best) {
            best = v;
            events.push({ date: w.startedAt, value: v, workoutId: w.id });
          }
        }
  return events;
}

/** One point per workout for an exercise's progression charts. */
export function exerciseSeries(workouts: Workout[], exerciseId: string, type: ExerciseType) {
  return [...workouts]
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((w) => {
      const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets).filter(eligible);
      if (!sets.length) return null;
      let heaviest = 0, best1rm = 0, volume = 0, reps = 0, bestReps = 0, duration = 0, distance = 0, floors = 0;
      for (const s of sets) {
        heaviest = Math.max(heaviest, s.weight || 0);
        best1rm = Math.max(best1rm, estimate1RM(s.weight, s.reps));
        volume += setVolume(s, type);
        reps += s.reps || 0;
        bestReps = Math.max(bestReps, s.reps || 0);
        duration += s.duration || 0;
        distance += s.distance || 0;
        floors += s.floors || 0;
      }
      return { date: w.startedAt, workoutId: w.id, heaviest, best1rm, volume, reps, bestReps, duration, distance, floors, sets: sets.length };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

// ---------- Time-based aggregation ----------

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
/** Start of the week (local time). weekStartsOn: 0 = Sunday, 1 = Monday. */
export function startOfWeek(t: number, weekStartsOn = 1): number {
  const d = new Date(startOfDay(t));
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d.getTime();
}
export function startOfMonth(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addWeeks(t: number, n: number) {
  const d = new Date(t);
  d.setDate(d.getDate() + 7 * n);
  return d.getTime();
}
function addMonths(t: number, n: number) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}

export interface PeriodTotal {
  start: number;
  workouts: number;
  volume: number;
  durationSec: number;
  sets: number;
  reps: number;
}

function emptyPeriod(start: number): PeriodTotal {
  return { start, workouts: 0, volume: 0, durationSec: 0, sets: 0, reps: 0 };
}

function aggregate(
  workouts: Workout[],
  lookup: ExerciseLookup,
  keyFn: (t: number) => number,
  stepFn: (t: number, n: number) => number,
  count: number,
  now: number,
): PeriodTotal[] {
  const last = keyFn(now);
  const periods: PeriodTotal[] = [];
  for (let i = count - 1; i >= 0; i--) periods.push(emptyPeriod(stepFn(last, -i)));
  const idx = new Map(periods.map((p, i) => [p.start, i]));
  for (const w of workouts) {
    const i = idx.get(keyFn(w.startedAt));
    if (i === undefined) continue;
    const p = periods[i];
    p.workouts++;
    p.volume += workoutVolume(w, lookup);
    p.durationSec += workoutDurationSec(w);
    p.sets += completedSetCount(w);
    p.reps += w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).reduce((r, s) => r + (s.reps || 0), 0), 0);
  }
  return periods;
}

export function weeklyTotals(workouts: Workout[], lookup: ExerciseLookup, weeks = 12, now = Date.now(), weekStartsOn = 1) {
  return aggregate(workouts, lookup, (t) => startOfWeek(t, weekStartsOn), addWeeks, weeks, now);
}
export function monthlyTotals(workouts: Workout[], lookup: ExerciseLookup, months = 12, now = Date.now()) {
  return aggregate(workouts, lookup, startOfMonth, addMonths, months, now);
}

/**
 * Weekly streak: number of consecutive weeks (ending this week, or last week if this
 * week has no workouts yet) with at least one workout.
 */
export function weekStreak(workouts: Workout[], now = Date.now(), weekStartsOn = 1) {
  const weeks = new Set(workouts.map((w) => startOfWeek(w.startedAt, weekStartsOn)));
  let cursor = startOfWeek(now, weekStartsOn);
  if (!weeks.has(cursor)) cursor = addWeeks(cursor, -1);
  let current = 0;
  while (weeks.has(cursor)) {
    current++;
    cursor = addWeeks(cursor, -1);
  }
  const sorted = [...weeks].sort((a, b) => a - b);
  let longest = 0, run = 0, prev: number | null = null;
  for (const wk of sorted) {
    run = prev !== null && startOfWeek(addWeeks(prev, 1) + DAY / 2, weekStartsOn) === wk ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = wk;
  }
  return { current, longest };
}

/** Consecutive days with workouts, ending today or yesterday. */
export function dayStreak(workouts: Workout[], now = Date.now()) {
  const days = new Set(workouts.map((w) => dayKey(w.startedAt)));
  const d = new Date(startOfDay(now));
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.getTime()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Sets per muscle group. Primary muscle counts 1, each secondary 0.5. */
export function muscleDistribution(workouts: Workout[], lookup: ExerciseLookup, includeSecondary = true) {
  const out: { [muscle: string]: number } = {};
  for (const w of workouts)
    for (const we of w.exercises) {
      const ex = lookup(we.exerciseId);
      if (!ex) continue;
      const n = we.sets.filter((s) => s.completed && s.type !== "warmup").length;
      if (!n) continue;
      out[ex.primaryMuscle] = (out[ex.primaryMuscle] || 0) + n;
      if (includeSecondary) for (const m of ex.secondaryMuscles) out[m] = (out[m] || 0) + n * 0.5;
    }
  return Object.entries(out)
    .map(([muscle, sets]) => ({ muscle, sets }))
    .sort((a, b) => b.sets - a.sets);
}

/** How many workouts each exercise appears in. */
export function exerciseFrequency(workouts: Workout[]) {
  const out = new Map<string, number>();
  for (const w of workouts) for (const id of new Set(w.exercises.map((e) => e.exerciseId))) out.set(id, (out.get(id) || 0) + 1);
  return [...out.entries()].map(([exerciseId, count]) => ({ exerciseId, count })).sort((a, b) => b.count - a.count);
}

export function summarize(workouts: Workout[], lookup: ExerciseLookup) {
  let volume = 0, durationSec = 0, sets = 0, reps = 0;
  for (const w of workouts) {
    volume += workoutVolume(w, lookup);
    durationSec += workoutDurationSec(w);
    sets += completedSetCount(w);
    reps += w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.completed).reduce((r, s) => r + (s.reps || 0), 0), 0);
  }
  return { workouts: workouts.length, volume, durationSec, sets, reps };
}

/** Workouts whose start time falls in [from, to). */
export function inRange(workouts: Workout[], from: number, to: number) {
  return workouts.filter((w) => w.startedAt >= from && w.startedAt < to);
}

export const MILESTONES = [1, 10, 25, 50, 100, 150, 200, 300, 500, 750, 1000];
export function milestones(totalWorkouts: number) {
  return MILESTONES.map((n) => ({ n, reached: totalWorkouts >= n }));
}

/**
 * PR events for every workout in one chronological pass (O(total sets)).
 * Returns workoutId -> number of sets that set at least one record.
 */
export function prCountsByWorkout(workouts: Workout[], lookup: ExerciseLookup): Map<string, number> {
  const out = new Map<string, number>();
  const bests = new Map<string, Partial<{ [K in PRKind]: number }>>();
  const sorted = [...workouts].sort((a, b) => a.startedAt - b.startedAt);
  for (const w of sorted) {
    let count = 0;
    for (const we of w.exercises) {
      const type = lookup(we.exerciseId)?.type ?? "weight_reps";
      const seen = bests.has(we.exerciseId);
      const b = bests.get(we.exerciseId) ?? {};
      for (const s of we.sets) {
        if (!eligible(s)) continue;
        const m = setMetrics(s, type);
        let pr = false;
        for (const k of Object.keys(m) as PRKind[]) {
          const prev = b[k];
          if (prev !== undefined && m[k]! > prev + 1e-9) pr = true;
          if (prev === undefined || m[k]! > prev) b[k] = m[k]!;
        }
        if (pr && seen) count++;
      }
      bests.set(we.exerciseId, b);
    }
    out.set(w.id, count);
  }
  return out;
}

/** The six body regions used by the statistics page, and the muscles in each. */
export const REGIONS = {
  Back: ["Lats", "Upper Back", "Lower Back", "Traps"],
  Chest: ["Chest"],
  Core: ["Abdominals"],
  Shoulders: ["Shoulders", "Neck"],
  Arms: ["Biceps", "Triceps", "Forearms"],
  Legs: ["Quadriceps", "Hamstrings", "Glutes", "Calves", "Abductors", "Adductors"],
} as const;
export type Region = keyof typeof REGIONS;
export const REGION_ORDER: Region[] = ["Back", "Chest", "Core", "Shoulders", "Arms", "Legs"];

/** Working sets per region (primary muscle 1, secondary 0.5, as in muscleDistribution). */
export function regionSets(workouts: Workout[], lookup: ExerciseLookup): Record<Region, number> {
  const out = Object.fromEntries(REGION_ORDER.map((r) => [r, 0])) as Record<Region, number>;
  const byMuscle = new Map(muscleDistribution(workouts, lookup).map((m) => [m.muscle, m.sets]));
  for (const r of REGION_ORDER) for (const m of REGIONS[r]) out[r] += byMuscle.get(m) ?? 0;
  return out;
}

/** Totals for [from, to) and for the same-length period just before it. */
export function comparePeriods(workouts: Workout[], lookup: ExerciseLookup, from: number, to: number) {
  const len = to - from;
  const cur = inRange(workouts, from, to);
  const prev = inRange(workouts, from - len, from);
  return { current: summarize(cur, lookup), previous: summarize(prev, lookup), currentWorkouts: cur, previousWorkouts: prev };
}

/** The last n calendar days ending today, with the workouts on each. */
export function lastDays(workouts: Workout[], n = 7, now = Date.now()) {
  const today = startOfDay(now);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (n - 1 - i));
    const start = d.getTime();
    const next = new Date(start);
    next.setDate(next.getDate() + 1);
    return { start, workouts: inRange(workouts, start, next.getTime()) };
  });
}
