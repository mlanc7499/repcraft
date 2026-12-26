import { z } from "zod";
import { db, SCHEMA_VERSION } from "./db";
import { uid } from "./id";
import { toCSV } from "./csv";
import { withDerived } from "./repo";
import type { Exercise, LocalBackup, Workout } from "./types";

// ---------- Validation schemas (accept unknown extra keys, reject wrong shapes) ----------

const num = z.number().finite();
const optNum = num.nullable().optional();
const setType = z.enum(["normal", "warmup", "drop", "failure"]);

const workoutSet = z.object({
  id: z.string(),
  type: setType,
  weight: optNum,
  reps: optNum,
  duration: optNum,
  distance: optNum,
  floors: optNum,
  rpe: optNum,
  completed: z.boolean(),
});
const workoutExercise = z.object({
  id: z.string(),
  exerciseId: z.string(),
  notes: z.string().optional(),
  supersetId: z.string().nullable().optional(),
  restSeconds: optNum,
  sets: z.array(workoutSet),
});
export const workoutSchema = z.object({
  id: z.string(),
  name: z.string(),
  notes: z.string().optional(),
  startedAt: num,
  endedAt: num,
  exercises: z.array(workoutExercise),
  exerciseIds: z.array(z.string()).optional(),
  routineId: z.string().nullable().optional(),
  source: z.string().optional(),
  createdAt: num.optional(),
  updatedAt: num.optional(),
});
const routineSet = z.object({
  id: z.string(),
  type: setType,
  weight: optNum,
  reps: optNum,
  repsMax: optNum,
  duration: optNum,
  distance: optNum,
  floors: optNum,
});
const routineSchema = z.object({
  id: z.string(),
  name: z.string(),
  notes: z.string().optional(),
  folderId: z.string().nullable().optional(),
  order: num,
  exercises: z.array(workoutExercise.extend({ sets: z.array(routineSet) })),
  createdAt: num.optional(),
  updatedAt: num.optional(),
});
const folderSchema = z.object({ id: z.string(), name: z.string(), order: num, createdAt: num.optional(), updatedAt: num.optional() });
const exerciseSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  aliases: z.array(z.string()).optional(),
  primaryMuscle: z.string(),
  secondaryMuscles: z.array(z.string()),
  equipment: z.string(),
  type: z.enum([
    "weight_reps",
    "reps_only",
    "weighted_bodyweight",
    "assisted_bodyweight",
    "duration",
    "weight_duration",
    "distance_duration",
    "weight_distance",
    "floors_duration",
  ]),
  instructions: z.array(z.string()),
  images: z.array(z.string()),
  custom: z.boolean().optional(),
  archived: z.boolean().optional(),
  createdAt: num.optional(),
  updatedAt: num.optional(),
});
const measurementSchema = z.object({
  id: z.string(),
  type: z.string(),
  date: num,
  value: num,
  createdAt: num.optional(),
  updatedAt: num.optional(),
});
const photoSchema = z.object({ id: z.string(), date: num, dataUrl: z.string().startsWith("data:image/"), note: z.string().optional() });

export const backupSchema = z.object({
  app: z.literal("repcraft"),
  format: z.literal(1),
  schemaVersion: z.number().int().positive(),
  exportedAt: num,
  data: z.object({
    workouts: z.array(workoutSchema),
    routines: z.array(routineSchema).default([]),
    folders: z.array(folderSchema).default([]),
    exercises: z.array(exerciseSchema).default([]), // custom exercises + archived flags
    measurements: z.array(measurementSchema).default([]),
    photos: z.array(photoSchema).default([]),
    kv: z.array(z.object({ key: z.string(), value: z.unknown() })).default([]),
    foods: z.array(z.object({ id: z.string(), day: z.string(), meal: z.enum(["breakfast", "lunch", "dinner", "snack"]), name: z.string(), portion: z.string().optional(), kcal: num, protein: num, carbs: num, fat: num, source: z.enum(["ai", "manual"]), createdAt: num, updatedAt: num })).default([]),
    checkins: z.array(z.object({ id: z.string(), date: num, weightKg: num.nullable().optional(), photoIds: z.array(z.string()), note: z.string().optional(), createdAt: num, updatedAt: num })).default([]),
    habitDays: z.array(z.object({ id: z.string(), done: z.array(z.string()), createdAt: num, updatedAt: num })).default([]),
    settings: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type Backup = z.infer<typeof backupSchema>;

// ---------- Export ----------

export async function blobToDataUrl(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${b.type || "image/jpeg"};base64,${btoa(bin)}`;
}
export function dataUrlToBlob(url: string): Blob {
  const [head, b64] = url.split(",");
  const mime = head.match(/data:(.*?);/)?.[1] || "image/jpeg";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

export async function createBackup(opts: { includePhotos?: boolean; settings?: Record<string, unknown> } = {}): Promise<Backup> {
  const [foods, checkins, habitDays] = await Promise.all([db.foods.toArray(), db.checkins.toArray(), db.habitDays.toArray()]);
  const [workouts, routines, folders, exercises, measurements, photos, kv] = await Promise.all([
    db.workouts.toArray(),
    db.routines.toArray(),
    db.folders.toArray(),
    db.exercises.filter((e) => Boolean(e.custom || e.archived)).toArray(),
    db.measurements.toArray(),
    opts.includePhotos === false ? Promise.resolve([]) : db.photos.toArray(),
    db.kv.filter((k) => k.key !== "exerciseSeedVersion" && k.key !== "lastAutoBackup").toArray(),
  ]);
  return {
    app: "repcraft",
    format: 1,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    data: {
      workouts,
      routines,
      folders,
      exercises,
      measurements,
      photos: await Promise.all(photos.map(async (p) => ({ id: p.id, date: p.date, note: p.note, dataUrl: await blobToDataUrl(p.blob) }))),
      kv,
      foods,
      checkins,
      habitDays,
      settings: opts.settings,
    },
  } as Backup;
}

// ---------- Import ----------

export type ImportMode = "merge" | "replace";
export interface ImportResult {
  workouts: number;
  routines: number;
  folders: number;
  exercises: number;
  measurements: number;
  photos: number;
  skipped: number;
}

export function parseBackup(text: string): { ok: true; backup: Backup } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  const r = backupSchema.safeParse(json);
  if (!r.success) {
    const issue = r.error.issues[0];
    return { ok: false, error: `Invalid backup file: ${issue.path.join(".") || "root"} – ${issue.message}` };
  }
  if (r.data.schemaVersion > SCHEMA_VERSION)
    return { ok: false, error: "This backup was made by a newer version of the app. Update the app first." };
  // Referential checks: every exercise used must exist (built-in or in backup)
  return { ok: true, backup: r.data };
}

/**
 * Restores a backup. Always snapshots current data first so the import can be undone.
 * merge: records are added; on id conflicts the newer `updatedAt` wins.
 * replace: all user data is cleared first (built-in exercise library is kept).
 */
export async function restoreBackup(b: Backup, mode: ImportMode): Promise<ImportResult> {
  await snapshot("pre-import");
  const res: ImportResult = { workouts: 0, routines: 0, folders: 0, exercises: 0, measurements: 0, photos: 0, skipped: 0 };
  const newer = <T extends { id: string; updatedAt?: number }>(incoming: T, existing: T | undefined) =>
    !existing || (incoming.updatedAt ?? 0) >= (existing.updatedAt ?? 0);

  await db.transaction("rw", [db.workouts, db.routines, db.folders, db.exercises, db.measurements, db.photos, db.kv, db.foods, db.checkins, db.habitDays], async () => {
    if (mode === "replace") {
      await Promise.all([db.workouts.clear(), db.routines.clear(), db.folders.clear(), db.measurements.clear(), db.photos.clear(), db.foods.clear(), db.checkins.clear(), db.habitDays.clear()]);
      const custom = await db.exercises.filter((e) => Boolean(e.custom)).primaryKeys();
      await db.exercises.bulkDelete(custom);
      await db.exercises.toCollection().modify({ archived: false });
      await db.kv.filter((k) => k.key !== "exerciseSeedVersion").delete();
    }
    // Merging: a custom exercise with the same name as one already here (made separately on
    // another device, or by an import) is the same exercise, so reuse it instead of duplicating it.
    const remap = new Map<string, string>();
    if (mode === "merge") {
      const byName = new Map<string, string>();
      await db.exercises.each((x) => { if (x.custom && !x.archived) byName.set(x.name.trim().toLowerCase(), x.id); });
      for (const e of b.data.exercises) {
        const same = e.custom ? byName.get(e.name.trim().toLowerCase()) : undefined;
        if (same && same !== e.id) remap.set(e.id, same);
      }
    }
    const mapId = (id: string) => remap.get(id) ?? id;
    for (const e of b.data.exercises) {
      if (remap.has(e.id)) { res.skipped++; continue; }
      const ex = await db.exercises.get(e.id);
      if (e.custom) {
        if (newer(e, ex)) {
          await db.exercises.put({ ...(e as Exercise) });
          res.exercises++;
        } else res.skipped++;
      } else if (ex && e.archived) await db.exercises.update(e.id, { archived: true });
    }
    // Make sure every referenced exercise exists, otherwise create a placeholder custom exercise.
    const known = new Set(await db.exercises.toCollection().primaryKeys());
    const ensure = async (id: string) => {
      if (known.has(id)) return;
      await db.exercises.put({
        id, name: `Unknown exercise (${id})`, primaryMuscle: "Other", secondaryMuscles: [], equipment: "Other",
        type: "weight_reps", instructions: [], images: [], custom: true, createdAt: Date.now(), updatedAt: Date.now(),
      });
      known.add(id);
      res.exercises++;
    };
    for (const w0 of b.data.workouts) {
      const w = { ...w0, exercises: w0.exercises.map((e) => ({ ...e, exerciseId: mapId(e.exerciseId) })) };
      for (const e of w.exercises) await ensure(e.exerciseId);
      const cur = await db.workouts.get(w.id);
      const rec = withDerived({ ...(w as Workout), createdAt: w.createdAt ?? w.startedAt, updatedAt: w.updatedAt ?? w.endedAt });
      if (newer(rec, cur)) {
        await db.workouts.put(rec);
        res.workouts++;
      } else res.skipped++;
    }
    for (const r0 of b.data.routines) {
      const r = { ...r0, exercises: r0.exercises.map((e) => ({ ...e, exerciseId: mapId(e.exerciseId) })) };
      for (const e of r.exercises) await ensure(e.exerciseId);
      const cur = await db.routines.get(r.id);
      const rec = { ...r, createdAt: r.createdAt ?? Date.now(), updatedAt: r.updatedAt ?? Date.now() };
      if (newer(rec, cur)) {
        await db.routines.put(rec as never);
        res.routines++;
      } else res.skipped++;
    }
    for (const f of b.data.folders) {
      await db.folders.put({ ...f, createdAt: f.createdAt ?? Date.now(), updatedAt: f.updatedAt ?? Date.now() });
      res.folders++;
    }
    for (const m of b.data.measurements) {
      await db.measurements.put({ ...m, createdAt: m.createdAt ?? m.date, updatedAt: m.updatedAt ?? m.date } as never);
      res.measurements++;
    }
    for (const p of b.data.photos) {
      const now = Date.now();
      await db.photos.put({ id: p.id, date: p.date, note: p.note, blob: dataUrlToBlob(p.dataUrl), createdAt: now, updatedAt: now });
      res.photos++;
    }
    for (const k of b.data.kv) await db.kv.put(k);
    for (const f of b.data.foods) if (newer(f, await db.foods.get(f.id))) await db.foods.put(f);
    for (const c of b.data.checkins) if (newer(c, await db.checkins.get(c.id))) await db.checkins.put(c);
    for (const h of b.data.habitDays) if (newer(h, await db.habitDays.get(h.id))) await db.habitDays.put(h);
  });
  return res;
}

// ---------- Local automatic backups ----------

const MAX_LOCAL_BACKUPS = 7;

export async function snapshot(reason: LocalBackup["reason"]) {
  const b = await createBackup({ includePhotos: false });
  const json = JSON.stringify(b);
  const rec: LocalBackup = { id: uid("b_"), createdAt: Date.now(), reason, json, sizeBytes: json.length };
  await db.backups.put(rec);
  const all = await db.backups.orderBy("createdAt").toArray();
  if (all.length > MAX_LOCAL_BACKUPS) await db.backups.bulkDelete(all.slice(0, all.length - MAX_LOCAL_BACKUPS).map((x) => x.id));
  return rec;
}

/** Creates a daily automatic snapshot if the last one is older than 24h and there is data worth saving. */
export async function maybeAutoBackup(now = Date.now()) {
  const last = await db.kv.get("lastAutoBackup");
  if (last && now - (last.value as number) < 86_400_000) return false;
  if ((await db.workouts.count()) === 0 && (await db.routines.count()) === 0) return false;
  await snapshot("auto");
  await db.kv.put({ key: "lastAutoBackup", value: now });
  return true;
}

// ---------- CSV export (Hevy-compatible column layout, so it can be re-imported) ----------

export const CSV_HEADER = [
  "title", "start_time", "end_time", "description", "exercise_title", "superset_id", "exercise_notes",
  "set_index", "set_type", "weight_kg", "reps", "distance_km", "duration_seconds", "rpe", "floors",
];

export function formatCsvDate(t: number) {
  const d = new Date(t);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function workoutsToCSV(workouts: Workout[], nameOf: (id: string) => string): string {
  const rows: (string | number | null | undefined)[][] = [CSV_HEADER];
  const sorted = [...workouts].sort((a, b) => b.startedAt - a.startedAt);
  const setTypeOut = { normal: "normal", warmup: "warmup", drop: "dropset", failure: "failure" } as const;
  for (const w of sorted) {
    const ssIndex = new Map<string, number>();
    for (const e of w.exercises) {
      if (e.supersetId && !ssIndex.has(e.supersetId)) ssIndex.set(e.supersetId, ssIndex.size);
      e.sets.forEach((s, i) => {
        if (!s.completed) return;
        rows.push([
          w.name, formatCsvDate(w.startedAt), formatCsvDate(w.endedAt), w.notes ?? "", nameOf(e.exerciseId),
          e.supersetId ? ssIndex.get(e.supersetId) : "", e.notes ?? "", i, setTypeOut[s.type],
          s.weight != null ? Math.round(s.weight * 100) / 100 : "", s.reps ?? "",
          s.distance != null ? Math.round(s.distance) / 1000 : "", s.duration ?? "", s.rpe ?? "", s.floors ?? "",
        ]);
      });
    }
  }
  return toCSV(rows);
}
