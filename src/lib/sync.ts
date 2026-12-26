/**
 * Account sync with the Repcraft sync server (worker/). Optional: without an account the app is
 * fully local, exactly as before.
 *
 * How it works
 * - The database reports every change to a synced item (src/lib/db.ts). While signed in, those
 *   item keys are kept in a "pending" list in localStorage until the server has them.
 * - A sync pushes pending items (deletions as tombstones), then pulls everything the server has
 *   that this device hasn't seen yet (tracked by the server's revision number).
 * - Pulled items never overwrite an item with unsent local changes; that local change is pushed
 *   on the next sync instead, so the most recent edit wins.
 * - Syncs run when the app opens, when it comes back to the foreground, when the connection
 *   returns, and a few seconds after any change.
 */
import { create } from "zustand";
import { db, setChangeListener, withoutTracking, SYNC_TABLES, type SyncKind } from "./db";
import { blobToDataUrl, dataUrlToBlob } from "./backup";
import { withDerived } from "./repo";
import { useSettings, getSettingsSnapshot, type Settings } from "@/store/settings";
import type { Exercise, ProgressPhoto, Workout } from "./types";

export const SYNC_URL = (process.env.NEXT_PUBLIC_SYNC_URL || "https://repcraft-sync.repcraft-sync.workers.dev").replace(/\/+$/, "");

type Kind = SyncKind | "settings";
const ACCOUNT_KEY = "repcraft-account";
const PENDING_KEY = "repcraft-sync-pending";
const PUSH_BATCH = 100;
const PUSH_BYTES = 4_000_000;
const MAX_ITEM_BYTES = 1_900_000;
/** Settings that describe the device rather than the person are not synced. */
const LOCAL_ONLY_SETTINGS: (keyof Settings)[] = ["onboarded", "restNotifications", "healthShortcut"];

export interface Account { username: string; token: string; rev: number; lastSync: number | null }

interface SyncState {
  account: Account | null;
  status: "idle" | "syncing" | "error" | "offline";
  error: string | null;
  skipped: number; // items too large to sync (photos over ~1.9 MB)
  set: (p: Partial<SyncState>) => void;
}

function loadAccount(): Account | null {
  if (typeof localStorage === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null"); } catch { return null; }
}
export const useSync = create<SyncState>((set) => ({
  account: loadAccount(),
  status: "idle",
  error: null,
  skipped: 0,
  set: (p) => set(p),
}));
function saveAccount(a: Account | null) {
  if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
  else localStorage.removeItem(ACCOUNT_KEY);
  useSync.getState().set({ account: a });
}

// ---------- pending changes ----------
// key "kind\u0000id" -> change counter. A key is cleared after a push only if it hasn't changed since.
let pending: Record<string, number> = {};
function loadPending() {
  try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "{}"); } catch { pending = {}; }
}
function savePending() {
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}
const keyOf = (kind: Kind, id: string) => `${kind}\u0000${id}`;
const splitKey = (k: string) => k.split("\u0000") as [Kind, string];
function markPending(kind: Kind, id: string) {
  const k = keyOf(kind, id);
  pending[k] = (pending[k] ?? 0) + 1;
  savePending();
  scheduleSync(3000);
}

// ---------- server calls ----------
export class SyncError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
async function api<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(SYNC_URL + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new SyncError(0, "Couldn't reach the sync server. Check your connection.");
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new SyncError(res.status, json.error || `Sync server error (${res.status}).`);
  return json;
}

// ---------- reading and writing items ----------
async function readItem(kind: Kind, id: string): Promise<unknown | undefined> {
  switch (kind) {
    case "settings": {
      const s = getSettingsSnapshot() as unknown as Record<string, unknown>;
      for (const k of LOCAL_ONLY_SETTINGS) delete s[k];
      return s;
    }
    case "profile": return (await db.kv.get("profile"))?.value;
    case "photo": {
      const p = await db.photos.get(id);
      return p ? { ...p, blob: undefined, dataUrl: await blobToDataUrl(p.blob) } : undefined;
    }
    case "exercise": {
      const e = await db.exercises.get(id);
      return e?.custom ? e : undefined;
    }
    default: {
      const table = SYNC_TABLES.find(([, k]) => k === kind)![0];
      return db.table(table).get(id);
    }
  }
}

async function writeItem(kind: Kind, id: string, data: unknown) {
  switch (kind) {
    case "settings": {
      const patch = { ...(data as Partial<Settings>) };
      for (const k of LOCAL_ONLY_SETTINGS) delete patch[k];
      applyingSettings = true;
      try { useSettings.getState().set(patch); } finally { applyingSettings = false; }
      return;
    }
    case "profile": await db.kv.put({ key: "profile", value: data }); return;
    case "photo": {
      const { dataUrl, ...rest } = data as ProgressPhoto & { dataUrl: string };
      await db.photos.put({ ...rest, blob: dataUrlToBlob(dataUrl) });
      return;
    }
    case "workout": await db.workouts.put(withDerived(data as Workout)); return;
    case "exercise": await db.exercises.put({ ...(data as Exercise), custom: true }); return;
    default: {
      const table = SYNC_TABLES.find(([, k]) => k === kind)![0];
      await db.table(table).put(data);
    }
  }
}

async function deleteItem(kind: Kind, id: string) {
  if (kind === "settings") return;
  if (kind === "profile") { await db.kv.delete("profile"); return; }
  const table = SYNC_TABLES.find(([, k]) => k === kind)![0];
  await db.table(table).delete(id);
}

// ---------- sync ----------
let running: Promise<void> | null = null;
let again = false;

/** Runs a sync now (or right after the one in progress). Safe to call any time. */
export function syncNow(): Promise<void> {
  if (!useSync.getState().account) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function syncOnce() {
  const st = useSync.getState();
  const acct = st.account;
  if (!acct) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) { st.set({ status: "offline" }); return; }
  st.set({ status: "syncing", error: null });
  try {
    // 1. push
    let skipped = 0;
    const keys = Object.keys(pending);
    for (let i = 0; i < keys.length;) {
      const batch: { kind: Kind; id: string; data?: unknown; deleted?: boolean; updatedAt: number }[] = [];
      const sent: [string, number][] = [];
      let bytes = 0;
      while (i < keys.length && batch.length < PUSH_BATCH && bytes < PUSH_BYTES) {
        const k = keys[i++];
        const [kind, id] = splitKey(k);
        const data = await readItem(kind, id);
        const size = data === undefined ? 0 : JSON.stringify(data).length;
        if (size > MAX_ITEM_BYTES) { skipped++; delete pending[k]; continue; }
        bytes += size;
        batch.push(data === undefined ? { kind, id, deleted: true, updatedAt: Date.now() } : { kind, id, data, updatedAt: Date.now() });
        sent.push([k, pending[k]]);
      }
      if (batch.length) await api("POST", "/v1/sync", { changes: batch }, acct.token);
      for (const [k, n] of sent) if (pending[k] === n) delete pending[k];
      savePending();
    }
    // 2. pull
    let rev = acct.rev;
    for (;;) {
      const r = await api<{ records: { kind: Kind; id: string; data: unknown; deleted: boolean; rev: number }[]; rev: number; more: boolean }>(
        "GET", `/v1/sync?since=${rev}`, undefined, acct.token);
      await withoutTracking(async () => {
        for (const rec of r.records) {
          if (pending[keyOf(rec.kind, rec.id)]) continue; // a newer local edit is waiting to be pushed
          if (rec.deleted) await deleteItem(rec.kind, rec.id);
          else await writeItem(rec.kind, rec.id, rec.data);
        }
      });
      rev = r.rev;
      const cur = useSync.getState().account;
      if (!cur || cur.token !== acct.token) return; // signed out meanwhile
      saveAccount({ ...cur, rev });
      if (!r.more) break;
    }
    const cur = useSync.getState().account;
    if (cur) saveAccount({ ...cur, lastSync: Date.now() });
    useSync.getState().set({ status: "idle", error: null, skipped: useSync.getState().skipped + skipped });
  } catch (e) {
    const err = e as SyncError;
    if (err.status === 401) {
      // Session ended (password reset on another device, or the account was deleted).
      clearLocalAccount();
      useSync.getState().set({ status: "error", error: "You were signed out. Sign in again to keep syncing." });
      return;
    }
    useSync.getState().set({ status: err.status === 0 ? "offline" : "error", error: err.message });
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync(ms: number) {
  if (!useSync.getState().account || typeof window === "undefined") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void syncNow(); }, ms);
}

/** Marks everything on this device as needing upload (first sign-in or sign-up). */
async function markAllLocal(includeSettings: boolean) {
  for (const [table, kind] of SYNC_TABLES) {
    const ids = kind === "exercise"
      ? (await db.exercises.filter((e) => Boolean(e.custom)).primaryKeys())
      : ((await db.table(table).toCollection().primaryKeys()) as string[]);
    for (const id of ids) pending[keyOf(kind, id as string)] = (pending[keyOf(kind, id as string)] ?? 0) + 1;
  }
  if (includeSettings) {
    if (await db.kv.get("profile")) pending[keyOf("profile", "profile")] = 1;
    pending[keyOf("settings", "settings")] = 1;
  }
  savePending();
}

// ---------- account actions ----------
function clearLocalAccount() {
  pending = {};
  savePending();
  saveAccount(null);
}

/** Creates an account and uploads everything on this device to it. Returns the recovery code. */
export async function signUp(username: string, password: string): Promise<string> {
  const r = await api<{ token: string; username: string; recoveryCode: string }>("POST", "/v1/signup", { username, password });
  pending = {};
  await markAllLocal(true);
  saveAccount({ username: r.username, token: r.token, rev: 0, lastSync: null });
  void syncNow();
  return r.recoveryCode;
}

/**
 * Signs in and downloads the account's data. Workouts etc. already on this device are added to
 * the account; the account's profile and settings (look, units...) replace this device's.
 */
export async function signIn(username: string, password: string) {
  const r = await api<{ token: string; username: string }>("POST", "/v1/login", { username, password });
  pending = {};
  await markAllLocal(false);
  saveAccount({ username: r.username, token: r.token, rev: 0, lastSync: null });
  await syncNow();
  const err = useSync.getState().error;
  if (err) throw new SyncError(0, err);
}

/** Forgotten password: sets a new one with the recovery code. Returns the NEW recovery code. */
export async function recover(username: string, recoveryCode: string, newPassword: string): Promise<string> {
  const r = await api<{ token: string; username: string; recoveryCode: string }>("POST", "/v1/recover", { username, recoveryCode, newPassword });
  pending = {};
  await markAllLocal(false);
  saveAccount({ username: r.username, token: r.token, rev: 0, lastSync: null });
  await syncNow();
  return r.recoveryCode;
}

/**
 * Signs out. With eraseDevice, all workouts, routines, photos and settings are also removed from
 * this phone (for a shared or borrowed device); they stay safe in the account.
 */
export async function signOut(eraseDevice: boolean) {
  const acct = useSync.getState().account;
  if (acct && !eraseDevice) await syncNow().catch(() => {});
  if (acct) await api("POST", "/v1/logout", {}, acct.token).catch(() => {});
  clearLocalAccount();
  if (eraseDevice) await eraseLocalData();
}

/** Permanently deletes the account and everything stored in it. Data on this phone is kept. */
export async function deleteAccount() {
  const acct = useSync.getState().account;
  if (!acct) return;
  await api("DELETE", "/v1/account", undefined, acct.token);
  clearLocalAccount();
}

export async function eraseLocalData() {
  await withoutTracking(async () => {
    await db.transaction("rw", [db.workouts, db.routines, db.folders, db.measurements, db.photos, db.exercises, db.kv, db.backups, db.foods, db.checkins, db.habitDays], async () => {
      await Promise.all([db.workouts.clear(), db.routines.clear(), db.folders.clear(), db.measurements.clear(), db.photos.clear(), db.backups.clear(), db.foods.clear(), db.checkins.clear(), db.habitDays.clear()]);
      await db.exercises.filter((e) => Boolean(e.custom)).delete();
      await db.kv.delete("profile");
    });
  });
  for (const k of Object.keys(localStorage)) if (k.startsWith("repcraft-") && k !== "repcraft-settings") localStorage.removeItem(k);
  useSettings.getState().reset();
}

// ---------- start-up ----------
let applyingSettings = false;
let started = false;
/** Call once when the app starts (client only). */
export function startSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  loadPending();
  useSync.getState().set({ account: loadAccount() });
  setChangeListener((kind, id) => {
    if (useSync.getState().account) markPending(kind, id);
  });
  useSettings.subscribe((s, prev) => {
    if (applyingSettings || !useSync.getState().account) return;
    const changed = (Object.keys(s) as (keyof Settings)[]).some((k) => typeof s[k] !== "function" && !LOCAL_ONLY_SETTINGS.includes(k) && s[k] !== prev[k]);
    if (changed) markPending("settings", "settings");
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") scheduleSync(500); });
  window.addEventListener("online", () => scheduleSync(500));
  scheduleSync(800);
}
