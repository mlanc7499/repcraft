/**
 * Calorie estimate for a strength workout. It's an estimate, not a measurement, and the UI always says so.
 *
 * Energy = MET × resting energy rate × minutes. MET values come from the Compendium of Physical
 * Activities: resistance training at moderate effort ≈ 3.5, vigorous ≈ 6.0.
 * - With height, age and sex, the resting rate is the person's own (revised Harris-Benedict,
 *   Roza & Shizgal 1984), the "corrected MET" method the Compendium recommends.
 * - With weight only, it's the standard 1 MET = 1 kcal per kg per hour.
 * It knows nothing about heart rate, rest times or how heavy the sets were.
 */
export type Effort = "moderate" | "vigorous";
export type Sex = "male" | "female";

export const EFFORT_MET: Record<Effort, number> = { moderate: 3.5, vigorous: 6.0 };

export interface BodyDetails {
  weightKg?: number | null;
  heightCm?: number | null;
  birthYear?: number | null;
  sex?: Sex | null;
}

export function ageFrom(birthYear: number | null | undefined, now = new Date()): number | null {
  if (!birthYear) return null;
  const a = now.getFullYear() - birthYear;
  return a >= 10 && a <= 110 ? a : null;
}

/** Resting energy, kcal per day (revised Harris-Benedict). */
export function restingKcalPerDay(weightKg: number, heightCm: number, age: number, sex: Sex) {
  return sex === "male"
    ? 88.362 + 13.397 * weightKg + 4.799 * heightCm - 5.677 * age
    : 447.593 + 9.247 * weightKg + 3.098 * heightCm - 4.33 * age;
}

export interface CalorieEstimate { kcal: number; method: "personal" | "standard" }

export function estimateCalories(minutes: number, body: BodyDetails, effort: Effort, now = new Date()): CalorieEstimate | null {
  const w = body.weightKg;
  if (!w || w < 25 || w > 350 || !(minutes > 0)) return null;
  const met = EFFORT_MET[effort];
  const age = ageFrom(body.birthYear, now);
  if (body.heightCm && body.heightCm >= 100 && body.heightCm <= 250 && age && body.sex) {
    const perMin = restingKcalPerDay(w, body.heightCm, age, body.sex) / 1440;
    return { kcal: Math.round(met * perMin * minutes), method: "personal" };
  }
  return { kcal: Math.round((met * w * minutes) / 60), method: "standard" };
}
