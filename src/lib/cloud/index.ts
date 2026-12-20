/**
 * OPTIONAL cloud module (Supabase). Disabled unless NEXT_PUBLIC_SUPABASE_URL and
 * NEXT_PUBLIC_SUPABASE_ANON_KEY are set at build time. The rest of the app never
 * depends on it: all core features are local-first and work offline.
 *
 * Supabase has a free tier; you run your own project, so your data stays yours.
 * Database schema + row-level security policies: supabase/schema.sql
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createBackup, parseBackup, restoreBackup } from "@/lib/backup";
import { BASE_PATH } from "@/lib/utils";
import type { Routine, Workout } from "@/lib/types";

export const CLOUD_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const CLOUD_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const cloudEnabled = Boolean(CLOUD_URL && CLOUD_KEY);

let client: SupabaseClient | null = null;
export async function getClient(): Promise<SupabaseClient> {
  if (!cloudEnabled) throw new Error("Cloud features are not configured.");
  if (!client) {
    const { createClient } = await import("@supabase/supabase-js");
    client = createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  return client;
}

// ---------- Auth ----------
export async function getUser(): Promise<User | null> {
  const c = await getClient();
  const { data } = await c.auth.getUser();
  return data.user ?? null;
}
export async function signInWithEmail(email: string) {
  const c = await getClient();
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}${BASE_PATH}/social/` } });
  if (error) throw error;
}
export async function signOut() {
  const c = await getClient();
  await c.auth.signOut();
}

// ---------- Sync (whole-backup snapshot, merged by id + updatedAt) ----------
export async function pushBackup(settings?: Record<string, unknown>) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const backup = await createBackup({ includePhotos: false, settings });
  const { error } = await c.from("user_backups").upsert({ user_id: user.id, data: backup, updated_at: new Date().toISOString() });
  if (error) throw error;
  return backup.exportedAt;
}
export async function pullAndMerge() {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { data, error } = await c.from("user_backups").select("data").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const parsed = parseBackup(JSON.stringify(data.data));
  if (!parsed.ok) throw new Error(parsed.error);
  return restoreBackup(parsed.backup, "merge");
}
/** Two-way sync: merge the cloud copy into this device, then upload the merged result. */
export async function syncNow(settings?: Record<string, unknown>) {
  const merged = await pullAndMerge();
  await pushBackup(settings);
  return merged;
}

// ---------- Social ----------
export interface SocialProfile { id: string; username: string; display_name: string | null }
export interface Post {
  id: string; user_id: string; created_at: string; summary: WorkoutSummary;
  profiles?: { username: string; display_name: string | null };
  like_count: number; comment_count: number; liked_by_me: boolean;
}
export interface WorkoutSummary {
  name: string; startedAt: number; durationSec: number; volumeKg: number; sets: number; prs: number;
  exercises: { name: string; sets: number; best?: string }[];
}

export async function getMyProfile(): Promise<SocialProfile | null> {
  const c = await getClient();
  const user = await getUser();
  if (!user) return null;
  const { data } = await c.from("profiles").select("id, username, display_name").eq("id", user.id).maybeSingle();
  return data;
}
export async function saveMyProfile(username: string, displayName: string) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { error } = await c.from("profiles").upsert({ id: user.id, username: username.toLowerCase(), display_name: displayName });
  if (error) throw error;
}
export async function follow(username: string) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { data: target } = await c.from("profiles").select("id").eq("username", username.toLowerCase()).maybeSingle();
  if (!target) throw new Error(`No user called @${username}`);
  const { error } = await c.from("follows").upsert({ follower_id: user.id, followee_id: target.id });
  if (error) throw error;
}
export async function unfollow(userId: string) {
  const c = await getClient();
  const user = await getUser();
  if (!user) return;
  await c.from("follows").delete().eq("follower_id", user.id).eq("followee_id", userId);
}
export async function listFollowing(): Promise<SocialProfile[]> {
  const c = await getClient();
  const user = await getUser();
  if (!user) return [];
  const { data } = await c.from("follows").select("profiles:followee_id(id, username, display_name)").eq("follower_id", user.id);
  return (data ?? []).map((r) => (r as unknown as { profiles: SocialProfile }).profiles).filter(Boolean);
}
export async function shareWorkout(summary: WorkoutSummary) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { error } = await c.from("posts").insert({ user_id: user.id, summary });
  if (error) throw error;
}
export async function getFeed(): Promise<Post[]> {
  const c = await getClient();
  const { data, error } = await c.from("feed").select("*").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []) as Post[];
}
export async function toggleLike(postId: string, liked: boolean) {
  const c = await getClient();
  const user = await getUser();
  if (!user) return;
  if (liked) await c.from("likes").delete().eq("post_id", postId).eq("user_id", user.id);
  else await c.from("likes").insert({ post_id: postId, user_id: user.id });
}
export async function getComments(postId: string) {
  const c = await getClient();
  const { data } = await c.from("comments").select("id, body, created_at, profiles:user_id(username)").eq("post_id", postId).order("created_at");
  return (data ?? []) as unknown as { id: string; body: string; created_at: string; profiles: { username: string } }[];
}
export async function addComment(postId: string, body: string) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { error } = await c.from("comments").insert({ post_id: postId, user_id: user.id, body });
  if (error) throw error;
}
export async function shareRoutine(r: Routine, exerciseNames: Record<string, string>) {
  const c = await getClient();
  const user = await getUser();
  if (!user) throw new Error("Sign in first");
  const { error } = await c.from("shared_routines").insert({ user_id: user.id, name: r.name, routine: r, exercise_names: exerciseNames });
  if (error) throw error;
}
export async function listSharedRoutines() {
  const c = await getClient();
  const { data } = await c.from("shared_routines").select("id, name, routine, exercise_names, created_at, profiles:user_id(username)").order("created_at", { ascending: false }).limit(50);
  return (data ?? []) as unknown as { id: string; name: string; routine: Routine; exercise_names: Record<string, string>; profiles: { username: string } }[];
}

export function summarizeForShare(w: Workout, names: (id: string) => string, volumeKg: number, prs: number): WorkoutSummary {
  return {
    name: w.name, startedAt: w.startedAt, durationSec: Math.round((w.endedAt - w.startedAt) / 1000), volumeKg, prs,
    sets: w.exercises.reduce((n, e) => n + e.sets.length, 0),
    exercises: w.exercises.map((e) => ({ name: names(e.exerciseId), sets: e.sets.length })),
  };
}
