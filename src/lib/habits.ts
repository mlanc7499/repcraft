/**
 * Daily habits and weekly check-ins.
 * - A habit day counts when every habit that's switched on is ticked. Protein and calories can be
 *   ticked automatically from the food log when the target is reached; water and steps are ticked by hand.
 * - The streak is consecutive counted days ending today, or ending yesterday while today is still open.
 */
import { db } from "./db";
import { uid } from "./id";
import { dayOf, shiftDay } from "./nutrition";
import type { CheckIn, HabitDay } from "./types";
import type { HabitId } from "@/store/settings";

export const HABITS: Record<HabitId, { name: string; unit?: string }> = {
  protein: { name: "Protein target" },
  calories: { name: "Calories on target" },
  water: { name: "Water" },
  steps: { name: "Steps" },
};

export async function toggleHabit(id: HabitId, day = dayOf()) {
  const now = Date.now();
  const cur = await db.habitDays.get(day);
  const done = new Set(cur?.done ?? []);
  if (done.has(id)) done.delete(id); else done.add(id);
  await db.habitDays.put({ id: day, done: [...done], createdAt: cur?.createdAt ?? now, updatedAt: now });
}

/** A day is complete when all `enabled` habits are in `done` (auto-ticks included). */
export function dayComplete(done: Iterable<string>, enabled: HabitId[]) {
  if (!enabled.length) return false;
  const s = new Set(done);
  return enabled.every((h) => s.has(h));
}

export function habitStreak(daysDone: Map<string, Set<string>>, enabled: HabitId[], today = dayOf()) {
  let d = dayComplete(daysDone.get(today) ?? [], enabled) ? today : shiftDay(today, -1);
  let n = 0;
  while (dayComplete(daysDone.get(d) ?? [], enabled)) { n++; d = shiftDay(d, -1); }
  return n;
}

export function habitDaysMap(rows: HabitDay[]) {
  return new Map(rows.map((r) => [r.id, new Set(r.done)]));
}

// ---------- weekly check-in ----------

export async function saveCheckIn(c: { weightKg?: number | null; photoIds: string[]; note?: string; date?: number }) {
  const now = Date.now();
  const rec: CheckIn = { id: uid("ci_"), date: c.date ?? now, weightKg: c.weightKg ?? null, photoIds: c.photoIds, note: c.note, createdAt: now, updatedAt: now };
  await db.checkins.put(rec);
  return rec;
}

/** Due when there's been no check-in in the last 6 days and today is (or is past) the check-in day. */
export function checkInDue(last: CheckIn | undefined, checkInDay: number, now = new Date()) {
  if (last && now.getTime() - last.date < 6 * 86_400_000) return false;
  if (!last) return true;
  return now.getDay() === checkInDay || now.getTime() - last.date >= 7 * 86_400_000;
}

/** The check-in closest to `weeks` weeks before `ref` (at least a week older), for comparing. */
export function compareTarget(all: CheckIn[], ref: CheckIn, weeks = 4) {
  const want = ref.date - weeks * 7 * 86_400_000;
  const older = all.filter((c) => c.id !== ref.id && c.date <= ref.date - 6 * 86_400_000);
  if (!older.length) return undefined;
  return older.reduce((best, c) => (Math.abs(c.date - want) < Math.abs(best.date - want) ? c : best));
}
