/**
 * Food log maths: daily targets and totals. Targets are a starting point, not a prescription,
 * and the UI says so.
 *
 * - Energy: Mifflin-St Jeor resting energy (1990; the equation the Academy of Nutrition and
 *   Dietetics found most accurate) × an activity factor, then a goal adjustment of −20% to
 *   lose or +10% to gain, never below 1,200 kcal (women) / 1,500 kcal (men).
 * - Protein: g per kg of body weight (1.6–2.2 g/kg is the range the ISSN position stand gives for
 *   people who lift; the default is 1.8). Fat: 25% of energy. Carbs: the rest.
 */
import { ageFrom, type BodyDetails } from "./calories";
import type { Activity, Goal } from "@/store/settings";
import type { FoodEntry, MealSlot } from "./types";

export const ACTIVITY: Record<Activity, { factor: number; label: string }> = {
  low: { factor: 1.2, label: "Mostly sitting" },
  light: { factor: 1.375, label: "Lightly active (training 1–3×/week)" },
  moderate: { factor: 1.55, label: "Active (training 3–5×/week)" },
  high: { factor: 1.725, label: "Very active (hard training or a physical job)" },
};
export const GOALS: Record<Goal, { label: string; change: number }> = {
  lose: { label: "Lose fat", change: -0.2 },
  maintain: { label: "Maintain", change: 0 },
  gain: { label: "Build muscle", change: 0.1 },
};
export const MEALS: { id: MealSlot; name: string }[] = [
  { id: "breakfast", name: "Breakfast" }, { id: "lunch", name: "Lunch" }, { id: "dinner", name: "Dinner" }, { id: "snack", name: "Snacks" },
];

export function mifflinStJeor(weightKg: number, heightCm: number, age: number, sex: "male" | "female") {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

export interface Targets { kcal: number; protein: number; carbs: number; fat: number; source: "custom" | "body" }

/** Daily targets, or null when there's neither a typed-in target nor enough body details. */
export function dailyTargets(body: BodyDetails, opts: { kcalTarget: number | null; goal: Goal; activity: Activity; proteinPerKg: number }, now = new Date()): Targets | null {
  let kcal: number | null = null;
  let source: Targets["source"] = "custom";
  if (opts.kcalTarget && opts.kcalTarget >= 800 && opts.kcalTarget <= 8000) kcal = opts.kcalTarget;
  else {
    const age = ageFrom(body.birthYear, now);
    if (body.weightKg && body.heightCm && age && body.sex) {
      const tdee = mifflinStJeor(body.weightKg, body.heightCm, age, body.sex) * ACTIVITY[opts.activity].factor;
      kcal = Math.max(body.sex === "male" ? 1500 : 1200, tdee * (1 + GOALS[opts.goal].change));
      source = "body";
    }
  }
  if (!kcal) return null;
  kcal = Math.round(kcal / 10) * 10;
  // Without a weight, protein falls back to 25% of energy.
  const protein = Math.round(body.weightKg ? Math.min(body.weightKg * opts.proteinPerKg, (kcal * 0.4) / 4) : (kcal * 0.25) / 4);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat, source };
}

export interface Totals { kcal: number; protein: number; carbs: number; fat: number }
export function totals(entries: Pick<FoodEntry, "kcal" | "protein" | "carbs" | "fat">[]): Totals {
  const t = entries.reduce((a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  return { kcal: Math.round(t.kcal), protein: Math.round(t.protein), carbs: Math.round(t.carbs), fat: Math.round(t.fat) };
}

/** The meal a new entry most likely belongs to, by time of day. */
export function mealForTime(d = new Date()): MealSlot {
  const h = d.getHours();
  return h < 10.5 ? "breakfast" : h < 15 ? "lunch" : h >= 17 && h < 22 ? "dinner" : "snack";
}

/** Most recent distinct foods (by name), newest first, for one-tap re-adding. */
export function recentFoods(entries: FoodEntry[], n = 8): FoodEntry[] {
  const seen = new Set<string>();
  const out: FoodEntry[] = [];
  for (const e of [...entries].sort((a, b) => b.createdAt - a.createdAt)) {
    const k = e.name.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
    if (out.length >= n) break;
  }
  return out;
}

/** Local calendar day key, YYYY-MM-DD. */
export function dayOf(t: number | Date = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function shiftDay(day: string, by: number) {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + by, 12));
}
