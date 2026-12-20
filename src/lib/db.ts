import Dexie, { type Table } from "dexie";
import type {
  Exercise,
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
  }
}

export const SCHEMA_VERSION = 2;

let _db: RepcraftDB | null = null;
export function getDb(): RepcraftDB {
  if (!_db) _db = new RepcraftDB();
  return _db;
}
/** Test helper: replace the database instance. */
export function setDb(db: RepcraftDB) {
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
