import Dexie, { type Table } from "dexie";
import type {
  CheckIn,
  Exercise,
  FoodEntry,
  HabitDay,
  Folder,
  KV,
  LocalBackup,
  Measurement,
  ProgressPhoto,
  Routine,
  Workout,
} from "./types";

/**
 * IndexedDB database. Schema versions are append-only: never edit an existing
 * `version(n)` block, add a new one with an `upgrade()` function instead.
 * See docs/DATABASE.md for the full migration process.
 */
export class RepcraftDB extends Dexie {
  exercises!: Table<Exercise, string>;
  workouts!: Table<Workout, string>;
  routines!: Table<Routine, string>;
  folders!: Table<Folder, string>;
  measurements!: Table<Measurement, string>;
  photos!: Table<ProgressPhoto, string>;
  backups!: Table<LocalBackup, string>;
  kv!: Table<KV, string>;
  foods!: Table<FoodEntry, string>;
  checkins!: Table<CheckIn, string>;
  habitDays!: Table<HabitDay, string>;

  constructor(name = "repcraft") {
    super(name);

    // v1: initial schema
    this.version(1).stores({
      exercises: "id, name, primaryMuscle, equipment, type, custom",
      workouts: "id, startedAt, *exerciseIds, routineId",
      routines: "id, folderId, order",
      folders: "id, order",
      measurements: "id, type, date, [type+date]",
      photos: "id, date",
      kv: "key",
    });

    // v2: local automatic backups + updatedAt indexes for optional cloud sync
    this.version(2)
      .stores({
        backups: "id, createdAt",
        workouts: "id, startedAt, *exerciseIds, routineId, updatedAt",
        routines: "id, folderId, order, updatedAt",
      })
      .upgrade(async (tx) => {
        const now = Date.now();
        await tx.table("workouts").toCollection().modify((w: Workout) => {
          if (!w.updatedAt) w.updatedAt = w.endedAt || now;
          if (!w.createdAt) w.createdAt = w.startedAt || now;
        });
        await tx.table("routines").toCollection().modify((r: Routine) => {
          if (!r.updatedAt) r.updatedAt = now;
        });
      });

    // v3: food log, weekly check-ins, daily habits
    this.version(3).stores({
      foods: "id, day, updatedAt",
      checkins: "id, date",
      habitDays: "id",
    });
  }
}

export const SCHEMA_VERSION = 3;

// ---------- Change tracking (for account sync) ----------
// Every create, update and delete of a synced item is reported to a listener (src/lib/sync.ts),
// which remembers it until the next sync. Changes that came *from* the server are applied inside
// `withoutTracking` so they aren't sent back.
export type SyncKind = "workout" | "routine" | "folder" | "exercise" | "measurement" | "photo" | "profile" | "food" | "checkin" | "habitday";
type ChangeListener = (kind: SyncKind, id: string, deleted: boolean) => void;
let changeListener: ChangeListener | null = null;
let muted = 0;
export function setChangeListener(l: ChangeListener | null) {
  changeListener = l;
}
export async function withoutTracking<T>(fn: () => Promise<T>): Promise<T> {
  muted++;
  try { return await fn(); } finally { muted--; }
}
export const SYNC_TABLES: [keyof RepcraftDB & string, SyncKind][] = [
  ["workouts", "workout"], ["routines", "routine"], ["folders", "folder"], ["exercises", "exercise"],
  ["measurements", "measurement"], ["photos", "photo"],
  ["foods", "food"], ["checkins", "checkin"], ["habitDays", "habitday"],
];
function installTracking(d: RepcraftDB) {
  const report = (kind: SyncKind, id: unknown, deleted: boolean) => {
    if (!muted && changeListener && typeof id === "string") changeListener(kind, id, deleted);
  };
  for (const [table, kind] of SYNC_TABLES) {
    // Only custom exercises sync; the built-in library is the same on every device.
    const keep = (obj: unknown) => kind !== "exercise" || Boolean((obj as Exercise | undefined)?.custom);
    const t = d.table(table);
    t.hook("creating", (pk, obj) => { if (keep(obj)) report(kind, pk ?? (obj as { id?: string }).id, false); });
    t.hook("updating", (mods, pk, obj) => { if (keep(obj) || (mods as Partial<Exercise>).custom) report(kind, pk, false); });
    t.hook("deleting", (pk, obj) => { if (keep(obj)) report(kind, pk, true); });
  }
  const kv = d.table("kv");
  const kvReport = (key: unknown, deleted: boolean) => { if (key === "profile") report("profile", "profile", deleted); };
  kv.hook("creating", (pk, obj) => kvReport(pk ?? (obj as KV).key, false));
  kv.hook("updating", (_m, pk) => kvReport(pk, false));
  kv.hook("deleting", (pk) => kvReport(pk, true));
}

let _db: RepcraftDB | null = null;
export function getDb(): RepcraftDB {
  if (!_db) {
    _db = new RepcraftDB();
    installTracking(_db);
  }
  return _db;
}
/** Test helper: replace the database instance. */
export function setDb(db: RepcraftDB) {
  installTracking(db);
  _db = db;
}

export const db = new Proxy({} as RepcraftDB, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}
export async function kvSet(key: string, value: unknown) {
  await db.kv.put({ key, value });
}
