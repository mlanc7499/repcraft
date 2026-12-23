/**
 * Import of workout history from a CSV file exported by the Hevy app
 * (Hevy: Profile → Settings → Export & Import Data → Export Workouts).
 * Also accepts this app's own CSV export, which uses the same columns.
 *
 * Only the user's own exported file is read. No Hevy servers or APIs are contacted.
 */
import { db } from "./db";
import { parseCSVObjects } from "./csv";
import { uid } from "./id";
import { normalizeName, withDerived } from "./repo";
import { snapshot } from "./backup";
import { borrowDetails, buildLibraryIndex, guessMuscles, resolveImported } from "./exercise-match";
import { LBS_PER_KG, M_PER_MI } from "./units";
import type { Exercise, ExerciseType, SetType, Workout, WorkoutExercise } from "./types";

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

/** Parses the date formats seen in workout-app CSV exports. Interpreted as local time. */
export function parseExportDate(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  let m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,4})\w*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (m) return build(+m[3], MONTHS[m[2].toLowerCase()], +m[1], +m[4], +m[5], +(m[6] || 0), m[7]);
  m = t.match(/^([A-Za-z]{3,4})\w*\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (m) return build(+m[3], MONTHS[m[1].toLowerCase()], +m[2], +m[4], +m[5], +(m[6] || 0), m[7]);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/); // local "YYYY-MM-DD HH:mm:ss"
  if (m) return build(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  const p = Date.parse(t);
  return Number.isNaN(p) ? null : p;
}
function build(y: number, mo: number | undefined, d: number, h: number, mi: number, s: number, ampm?: string) {
  if (mo === undefined) return null;
  if (ampm) {
    const pm = ampm.toUpperCase() === "PM";
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  return new Date(y, mo, d, h, mi, s).getTime();
}

const num = (v: string | undefined) => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

function mapSetType(s: string): SetType {
  const t = s.toLowerCase();
  if (t.startsWith("warm")) return "warmup";
  if (t.startsWith("drop")) return "drop";
  if (t.startsWith("fail")) return "failure";
  return "normal";
}

export interface HevyImportPreview {
  workouts: Workout[];
  newExercises: Exercise[];
  matchedExercises: number;
  duplicates: number;
  rows: number;
  errors: string[];
}

/** Parses a CSV export into workouts without writing anything. */
export async function previewHevyCSV(text: string): Promise<HevyImportPreview> {
  const rows = parseCSVObjects(text);
  const errors: string[] = [];
  if (!rows.length) return { workouts: [], newExercises: [], matchedExercises: 0, duplicates: 0, rows: 0, errors: ["The file has no rows."] };
  const cols = Object.keys(rows[0]);
  for (const req of ["title", "start_time", "exercise_title"])
    if (!cols.includes(req)) errors.push(`Missing column "${req}". Is this a workout CSV export?`);
  if (errors.length) return { workouts: [], newExercises: [], matchedExercises: 0, duplicates: 0, rows: rows.length, errors };

  const weightCol = cols.includes("weight_kg") ? "weight_kg" : cols.includes("weight_lbs") ? "weight_lbs" : null;
  const distCol = cols.includes("distance_km") ? "distance_km" : cols.includes("distance_miles") ? "distance_miles" : cols.includes("distance_meters") ? "distance_meters" : null;
  const toKg = (v: number | null) => (v == null ? null : weightCol === "weight_lbs" ? v / LBS_PER_KG : v);
  const toM = (v: number | null) =>
    v == null ? null : distCol === "distance_miles" ? v * M_PER_MI : distCol === "distance_km" ? v * 1000 : v;

  // Exercise name lookup (names + aliases), case/punctuation-insensitive.
  const all = await db.exercises.toArray();
  const byName = new Map<string, Exercise>();
  for (const e of all) {
    byName.set(normalizeName(e.name), e);
    for (const a of e.aliases ?? []) if (!byName.has(normalizeName(a))) byName.set(normalizeName(a), e);
  }
  const created = new Map<string, Exercise>();
  const matched = new Set<string>();

  // Group rows into workouts by (title, start_time), keeping file order.
  const groups = new Map<string, Record<string, string>[]>();
  for (const r of rows) {
    const key = `${r.title}\u0000${r.start_time}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const existing = await db.workouts.toArray();
  let duplicates = 0;
  const workouts: Workout[] = [];
  let lineErrors = 0;

  for (const [, g] of groups) {
    const first = g[0];
    const startedAt = parseExportDate(first.start_time);
    if (startedAt == null) {
      if (lineErrors++ < 5) errors.push(`Could not read date "${first.start_time}" for workout "${first.title}".`);
      continue;
    }
    const endedAt = parseExportDate(first.end_time ?? "") ?? startedAt;
    if (existing.some((w) => Math.abs(w.startedAt - startedAt) < 60_000 && w.name === first.title)) {
      duplicates++;
      continue;
    }
    const exercises: WorkoutExercise[] = [];
    const ssMap = new Map<string, string>();
    let current: WorkoutExercise | null = null;
    let lastTitle = "";
    let lastIndex = -1;
    for (const r of g) {
      const title = r.exercise_title || "Unknown exercise";
      const setIndex = num(r.set_index) ?? lastIndex + 1;
      // A new exercise block starts when the title changes or set numbering restarts.
      if (!current || title !== lastTitle || setIndex <= lastIndex) {
        const key = normalizeName(title);
        let ex = byName.get(key) ?? created.get(key);
        if (ex && !created.has(key)) matched.add(ex.id);
        if (!ex) {
          ex = {
            id: uid("cx_"), name: title, primaryMuscle: "Other", secondaryMuscles: [], equipment: "Other",
            type: "weight_reps", instructions: [], images: [], custom: true, createdAt: Date.now(), updatedAt: Date.now(),
          };
          created.set(key, ex);
        }
        const ssRaw = r.superset_id?.trim();
        let supersetId: string | null = null;
        if (ssRaw) {
          if (!ssMap.has(ssRaw)) ssMap.set(ssRaw, uid("ss_"));
          supersetId = ssMap.get(ssRaw)!;
        }
        current = { id: uid("we_"), exerciseId: ex.id, notes: r.exercise_notes || undefined, supersetId, sets: [] };
        exercises.push(current);
      }
      current.sets.push({
        id: uid("s_"),
        type: mapSetType(r.set_type || "normal"),
        weight: weightCol ? toKg(num(r[weightCol])) : null,
        reps: num(r.reps),
        distance: distCol ? toM(num(r[distCol])) : null,
        duration: num(r.duration_seconds),
        // Floors: our own export's column, or Hevy's custom metric on stair-climber exercises.
        floors: num(r.floors) ?? (/floor|stair/i.test(title) ? num(r.custom_metric) : null),
        rpe: num(r.rpe),
        completed: true,
      });
      lastTitle = title;
      lastIndex = setIndex;
    }
    workouts.push(
      withDerived({
        id: uid("w_"), name: first.title || "Workout", notes: first.description || undefined,
        startedAt, endedAt: Math.max(endedAt, startedAt), exercises, exerciseIds: [],
        source: "import-hevy", createdAt: Date.now(), updatedAt: Date.now(),
      }),
    );
  }

  // Infer the logging type of newly created exercises from the data they contain.
  for (const ex of created.values()) {
    const sets = workouts.flatMap((w) => w.exercises.filter((e) => e.exerciseId === ex.id).flatMap((e) => e.sets));
    const has = (k: "weight" | "reps" | "duration" | "distance" | "floors") => sets.some((s) => (s[k] ?? 0) > 0);
    let type: ExerciseType = "weight_reps";
    if (has("floors")) type = "floors_duration";
    else if (has("distance")) type = has("weight") ? "weight_distance" : "distance_duration";
    else if (has("duration") && !has("reps")) type = has("weight") ? "weight_duration" : "duration";
    else if (has("reps") && !has("weight")) type = "reps_only";
    // Hevy logs the machine's assistance as the weight of an "(Assisted)" exercise.
    if (/assist/i.test(ex.name) && has("reps") && !has("distance") && !has("duration")) type = "assisted_bodyweight";
    ex.type = type;
  }

  // Link exercises with no exact name match to their library equivalent where one is clear,
  // so they get its pictures and instructions; otherwise borrow the details of a close entry.
  const index = buildLibraryIndex(all);
  const relink = new Map<string, string>();
  for (const [key, ex] of [...created]) {
    const r = resolveImported(ex.name, ex.type, index);
    if (r.kind === "link") {
      relink.set(ex.id, r.to.id);
      matched.add(r.to.id);
      created.delete(key);
    } else if (r.kind === "borrow") created.set(key, borrowDetails(ex, r.from));
  }
  // Anything still without a muscle group gets one from its name where the name makes it clear.
  for (const [key, ex] of [...created]) {
    if (ex.primaryMuscle !== "Other") continue;
    const g = guessMuscles(ex.name, index);
    if (g) created.set(key, { ...ex, ...g });
  }
  if (relink.size) {
    for (let i = 0; i < workouts.length; i++) {
      const w = workouts[i];
      workouts[i] = withDerived({ ...w, exercises: w.exercises.map((e) => ({ ...e, exerciseId: relink.get(e.exerciseId) ?? e.exerciseId })) });
    }
  }

  return { workouts, newExercises: [...created.values()], matchedExercises: matched.size, duplicates, rows: rows.length, errors };
}

export async function commitHevyImport(p: HevyImportPreview) {
  await snapshot("pre-import");
  await db.transaction("rw", db.workouts, db.exercises, async () => {
    await db.exercises.bulkPut(p.newExercises);
    await db.workouts.bulkPut(p.workouts);
  });
  return { workouts: p.workouts.length, exercises: p.newExercises.length };
}
