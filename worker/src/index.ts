/**
 * Repcraft sync server. Runs on Cloudflare Workers with a D1 (SQLite) database.
 *
 * Accounts are username + password; there is no email. At sign-up the user gets a one-time
 * recovery code, the only way back in after a forgotten password. Passwords and recovery codes
 * are stored as salted PBKDF2-SHA256 hashes; sign-in tokens are stored as SHA-256 hashes.
 *
 * Sync is per item ("records"): each change gets a per-user revision number, and a device asks
 * for everything after the last revision it saw. Deletions are kept as tombstones so they reach
 * other devices. Every query is scoped to the signed-in user's id, so no account can read another's data.
 */

import { isPushEndpoint, type PushSubscriptionJSON } from "./webpush";
import { allowAiRequest, cleanMessages, estimateMeal } from "./meal-ai";
export { PushTimer } from "./push-timer";

export interface Env {
  DB: D1Database;
  AI: Ai;
  ALLOWED_ORIGINS: string;
  PUSH_TIMER: DurableObjectNamespace<import("./push-timer").PushTimer>;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_JWK: string;
  VAPID_SUBJECT: string;
  /** Local testing only: also accept push endpoints starting with this. */
  PUSH_TEST_ENDPOINT_PREFIX?: string;
}

const MAX_REST_MS = 2 * 3600 * 1000;

const KINDS = new Set(["workout", "routine", "folder", "exercise", "measurement", "photo", "profile", "settings", "food", "checkin", "habitday"]);
const PBKDF2_ITERATIONS = 100_000; // the maximum Workers' WebCrypto allows
const MAX_RECORD_BYTES = 1_900_000; // D1 values are limited to 2 MB
const MAX_CHANGES = 200;
const MAX_PULL_BYTES = 8_000_000;
const SESSION_IDLE_MS = 180 * 24 * 3600 * 1000;
const LOCK_AFTER = 10;
const LOCK_MS = 15 * 60 * 1000;

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------- crypto helpers ----------
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const randomHex = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));

async function pbkdf2(secret: string, saltHex: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256));
}
async function sha256(s: string) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
/** Constant-time comparison of two hex strings. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/** Recovery code like "K7QF-3M9X-TT2P-8WNA": 16 characters from an alphabet without look-alikes (80 bits). */
function makeRecoveryCode() {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const s = [...bytes].map((b) => A[b % A.length]).join("");
  return s.match(/.{4}/g)!.join("-");
}
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

// ---------- validation ----------
function checkUsername(u: unknown): string {
  if (typeof u !== "string") throw new HttpError(400, "Username is required.");
  const v = u.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(v)) throw new HttpError(400, "Usernames are 3–32 characters: letters, numbers, . _ or -.");
  return v;
}
function checkPassword(p: unknown): string {
  if (typeof p !== "string" || p.length < 8) throw new HttpError(400, "Passwords need at least 8 characters.");
  if (p.length > 200) throw new HttpError(400, "That password is too long.");
  return p;
}
async function body<T>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw new HttpError(400, "Invalid request."); }
}

// ---------- sessions ----------
async function newSession(env: Env, userId: string) {
  const token = randomHex(32);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, last_used) VALUES (?, ?, ?, ?)").bind(await sha256(token), userId, now, now).run();
  return token;
}
async function auth(req: Request, env: Env): Promise<{ userId: string; username: string; tokenHash: string }> {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.get("Authorization") ?? "");
  if (!m) throw new HttpError(401, "Please sign in.");
  const tokenHash = await sha256(m[1]);
  const row = await env.DB.prepare("SELECT s.user_id, s.last_used, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?")
    .bind(tokenHash).first<{ user_id: string; last_used: number; username: string }>();
  if (!row || Date.now() - row.last_used > SESSION_IDLE_MS) throw new HttpError(401, "Your session ended. Please sign in again.");
  if (Date.now() - row.last_used > 3600_000) await env.DB.prepare("UPDATE sessions SET last_used = ? WHERE token_hash = ?").bind(Date.now(), tokenHash).run();
  return { userId: row.user_id, username: row.username, tokenHash };
}

interface UserRow { id: string; username: string; pass_hash: string; pass_salt: string; recovery_hash: string; recovery_salt: string; failed_logins: number; locked_until: number }

async function guardLock(env: Env, u: UserRow) {
  if (u.locked_until > Date.now()) throw new HttpError(429, "Too many wrong attempts. Try again in 15 minutes.");
}
async function recordFailure(env: Env, u: UserRow) {
  const fails = u.failed_logins + 1;
  const lock = fails >= LOCK_AFTER ? Date.now() + LOCK_MS : 0;
  await env.DB.prepare("UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?").bind(lock ? 0 : fails, lock, u.id).run();
}

// ---------- routes ----------
async function signup(req: Request, env: Env) {
  const b = await body<{ username?: unknown; password?: unknown }>(req);
  const username = checkUsername(b.username);
  const password = checkPassword(b.password);
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(username).first();
  if (exists) throw new HttpError(409, "That username is taken.");
  const id = randomHex(16);
  const passSalt = randomHex(16), recSalt = randomHex(16);
  const recoveryCode = makeRecoveryCode();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, username, pass_hash, pass_salt, recovery_hash, recovery_salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, username, await pbkdf2(password, passSalt), passSalt, await pbkdf2(normCode(recoveryCode), recSalt), recSalt, Date.now()),
      env.DB.prepare("INSERT INTO user_rev (user_id, rev) VALUES (?, 0)").bind(id),
    ]);
  } catch {
    throw new HttpError(409, "That username is taken.");
  }
  return { token: await newSession(env, id), username, recoveryCode };
}

async function login(req: Request, env: Env) {
  const b = await body<{ username?: unknown; password?: unknown }>(req);
  const username = typeof b.username === "string" ? b.username.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  const u = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first<UserRow>();
  if (!u) {
    await pbkdf2(password || "x", "00".repeat(16)); // same timing as a real check
    throw new HttpError(401, "Wrong username or password.");
  }
  await guardLock(env, u);
  if (!same(await pbkdf2(password, u.pass_salt), u.pass_hash)) {
    await recordFailure(env, u);
    throw new HttpError(401, "Wrong username or password.");
  }
  if (u.failed_logins) await env.DB.prepare("UPDATE users SET failed_logins = 0 WHERE id = ?").bind(u.id).run();
  return { token: await newSession(env, u.id), username: u.username };
}

/** Forgotten password: the recovery code sets a new password, signs out every device and issues a new code. */
async function recover(req: Request, env: Env) {
  const b = await body<{ username?: unknown; recoveryCode?: unknown; newPassword?: unknown }>(req);
  const username = typeof b.username === "string" ? b.username.trim().toLowerCase() : "";
  const code = typeof b.recoveryCode === "string" ? normCode(b.recoveryCode) : "";
  const password = checkPassword(b.newPassword);
  const u = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first<UserRow>();
  if (!u) throw new HttpError(401, "That username and recovery code don't match.");
  await guardLock(env, u);
  if (!same(await pbkdf2(code, u.recovery_salt), u.recovery_hash)) {
    await recordFailure(env, u);
    throw new HttpError(401, "That username and recovery code don't match.");
  }
  const passSalt = randomHex(16), recSalt = randomHex(16);
  const recoveryCode = makeRecoveryCode();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pass_hash = ?, pass_salt = ?, recovery_hash = ?, recovery_salt = ?, failed_logins = 0, locked_until = 0 WHERE id = ?")
      .bind(await pbkdf2(password, passSalt), passSalt, await pbkdf2(normCode(recoveryCode), recSalt), recSalt, u.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id),
  ]);
  return { token: await newSession(env, u.id), username: u.username, recoveryCode };
}

interface Change { kind: string; id: string; data?: unknown; deleted?: boolean; updatedAt?: number }

async function push(req: Request, env: Env, userId: string) {
  const b = await body<{ changes?: Change[] }>(req);
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (changes.length > MAX_CHANGES) throw new HttpError(413, `Send at most ${MAX_CHANGES} changes at a time.`);
  const now = Date.now();
  const rows = changes.map((c) => {
    if (!c || typeof c.kind !== "string" || !KINDS.has(c.kind)) throw new HttpError(400, "Unknown item type.");
    if (typeof c.id !== "string" || !c.id || c.id.length > 200) throw new HttpError(400, "Invalid item id.");
    const data = c.deleted ? null : JSON.stringify(c.data ?? null);
    if (data && data.length > MAX_RECORD_BYTES) throw new HttpError(413, `An item is too large to sync (${c.kind}).`);
    return { kind: c.kind, id: c.id, data, deleted: c.deleted ? 1 : 0, updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : now };
  });
  if (!rows.length) {
    const r = await env.DB.prepare("SELECT rev FROM user_rev WHERE user_id = ?").bind(userId).first<{ rev: number }>();
    return { rev: r?.rev ?? 0, applied: 0 };
  }
  const n = rows.length;
  // One atomic batch: reserve n revisions, then write each change with its own revision.
  const stmts = [env.DB.prepare("UPDATE user_rev SET rev = rev + ? WHERE user_id = ?").bind(n, userId)];
  rows.forEach((r, i) => {
    stmts.push(env.DB.prepare(
      `INSERT INTO records (user_id, kind, id, data, deleted, rev, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, (SELECT rev FROM user_rev WHERE user_id = ?1) - ?6, ?7)
       ON CONFLICT (user_id, kind, id) DO UPDATE SET data = excluded.data, deleted = excluded.deleted, rev = excluded.rev, updated_at = excluded.updated_at`,
    ).bind(userId, r.kind, r.id, r.data, r.deleted, n - 1 - i, r.updatedAt));
  });
  stmts.push(env.DB.prepare("SELECT rev FROM user_rev WHERE user_id = ?").bind(userId));
  const res = await env.DB.batch<{ rev: number }>(stmts);
  return { rev: res[res.length - 1].results[0]?.rev ?? 0, applied: n };
}

async function pull(url: URL, env: Env, userId: string) {
  const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
  const { results } = await env.DB.prepare("SELECT kind, id, data, deleted, rev, updated_at FROM records WHERE user_id = ? AND rev > ? ORDER BY rev LIMIT 200")
    .bind(userId, since).all<{ kind: string; id: string; data: string | null; deleted: number; rev: number; updated_at: number }>();
  const out: { kind: string; id: string; data: unknown; deleted: boolean; rev: number; updatedAt: number }[] = [];
  let bytes = 0;
  for (const r of results) {
    bytes += r.data?.length ?? 0;
    if (out.length && bytes > MAX_PULL_BYTES) break;
    out.push({ kind: r.kind, id: r.id, data: r.data ? JSON.parse(r.data) : null, deleted: !!r.deleted, rev: r.rev, updatedAt: r.updated_at });
  }
  const more = out.length < results.length || results.length === 200;
  return { records: out, rev: out.length ? out[out.length - 1].rev : since, more };
}

// ---------- rest-timer notifications (no account needed) ----------
async function pushTimerFor(env: Env, endpoint: string) {
  const id = env.PUSH_TIMER.idFromName(hex(await crypto.subtle.digest("SHA-256", enc.encode(endpoint))));
  return env.PUSH_TIMER.get(id);
}
function str(v: unknown, max: number, fallback: string) {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback;
}
async function pushSchedule(req: Request, env: Env) {
  const b = await body<{ subscription?: PushSubscriptionJSON; at?: number; title?: string; body?: string }>(req);
  const sub = b.subscription;
  if (!sub || typeof sub.endpoint !== "string" || sub.endpoint.length > 1000 || typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string")
    throw new HttpError(400, "Missing notification subscription.");
  if (!isPushEndpoint(sub.endpoint, env.PUSH_TEST_ENDPOINT_PREFIX)) throw new HttpError(400, "Unsupported push service.");
  const at = Number(b.at);
  if (!Number.isFinite(at) || at < Date.now() - 5000 || at > Date.now() + MAX_REST_MS) throw new HttpError(400, "Bad time.");
  const job = {
    sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh.slice(0, 200), auth: sub.keys.auth.slice(0, 100) } },
    at: Math.max(at, Date.now()),
    title: str(b.title, 80, "Rest is over"),
    body: str(b.body, 160, "Time for your next set."),
  };
  await (await pushTimerFor(env, sub.endpoint)).schedule(job);
  return { ok: true };
}
async function pushCancel(req: Request, env: Env) {
  const b = await body<{ endpoint?: string }>(req);
  if (typeof b.endpoint !== "string" || !isPushEndpoint(b.endpoint, env.PUSH_TEST_ENDPOINT_PREFIX)) throw new HttpError(400, "Unsupported push service.");
  await (await pushTimerFor(env, b.endpoint)).cancel();
  return { ok: true };
}

// ---------- AI meal estimates (no account needed) ----------
async function mealEstimate(req: Request, env: Env) {
  const allowed = env.ALLOWED_ORIGINS.split(",").map((x) => x.trim());
  if (!allowed.includes(req.headers.get("Origin") ?? "")) throw new HttpError(403, "Not allowed.");
  const b = await body<{ messages?: unknown; image?: unknown }>(req);
  const messages = cleanMessages(b.messages);
  if (!messages.length) throw new HttpError(400, "Say what you ate.");
  const image = typeof b.image === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(b.image) ? b.image : null;
  if (image && image.length > 1_500_000) throw new HttpError(413, "That photo is too large.");
  const gate = await allowAiRequest(env, req.headers.get("CF-Connecting-IP") ?? "unknown");
  if (!gate.ok) throw new HttpError(429, gate.reason!);
  try { return await estimateMeal(env, messages, image); }
  catch (e) { throw new HttpError(502, (e as Error).message); }
}

async function route(req: Request, env: Env): Promise<unknown> {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, "");
  const m = req.method;
  if (m === "GET" && (p === "" || p === "/v1/health")) return { ok: true, service: "repcraft-sync" };
  if (m === "POST" && p === "/v1/signup") return signup(req, env);
  if (m === "POST" && p === "/v1/login") return login(req, env);
  if (m === "POST" && p === "/v1/recover") return recover(req, env);
  if (m === "GET" && p === "/v1/push/key") return { publicKey: env.VAPID_PUBLIC_KEY };
  if (m === "POST" && p === "/v1/push/schedule") return pushSchedule(req, env);
  if (m === "POST" && p === "/v1/push/cancel") return pushCancel(req, env);
  if (m === "POST" && p === "/v1/ai/meal") return mealEstimate(req, env);
  const a = await auth(req, env);
  if (m === "GET" && p === "/v1/me") return { username: a.username };
  if (m === "POST" && p === "/v1/logout") {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(a.tokenHash).run();
    return { ok: true };
  }
  if (m === "DELETE" && p === "/v1/account") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM records WHERE user_id = ?").bind(a.userId),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(a.userId),
      env.DB.prepare("DELETE FROM user_rev WHERE user_id = ?").bind(a.userId),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(a.userId),
    ]);
    return { ok: true };
  }
  if (m === "GET" && p === "/v1/sync") return pull(url, env, a.userId);
  if (m === "POST" && p === "/v1/sync") return push(req, env, a.userId);
  throw new HttpError(404, "Not found.");
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());
  if (!allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    try {
      const data = await route(req, env);
      return Response.json(data, { headers: { ...h, "Cache-Control": "no-store" } });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      const error = e instanceof HttpError ? e.message : "Something went wrong on the server.";
      return Response.json({ error }, { status, headers: { ...h, "Cache-Control": "no-store" } });
    }
  },
};
