/**
 * Double progression: stay at a weight until you reach the top of the rep range on every working
 * set, then add a small step of weight and start again from the bottom of the range.
 * A suggestion is only made when there is a previous session to go on.
 */
import type { Exercise, WorkoutSet } from "./types";
import { fromDisplayWeight, toDisplayWeight, type WeightUnit } from "./units";

export interface Suggestion {
  kind: "increase" | "reps" | "range";
  /** Suggested weight in kg (stored unit). */
  weightKg: number;
  reps: number;
  reason: string;
}

const LOWER = new Set(["Quadriceps", "Hamstrings", "Glutes"]);

/** The weight step, in the user's unit: small for dumbbells and isolation work, bigger for heavy leg work. */
export function weightStep(ex: Pick<Exercise, "equipment" | "primaryMuscle">, unit: WeightUnit): number {
  const heavyLower = LOWER.has(ex.primaryMuscle) && ["Barbell", "Machine", "Plate"].includes(ex.equipment);
  if (unit === "lbs") return heavyLower ? 10 : 5;
  if (heavyLower) return 5;
  return ex.equipment === "Dumbbell" || ex.equipment === "Kettlebell" ? 2 : 2.5;
}

export function suggestNext(args: {
  ex: Pick<Exercise, "type" | "equipment" | "primaryMuscle">;
  previous: WorkoutSet[];
  range?: { min?: number | null; max?: number | null };
  unit: WeightUnit;
}): Suggestion | null {
  const { ex, previous, unit } = args;
  if (ex.type !== "weight_reps" && ex.type !== "weighted_bodyweight") return null;
  const work = previous.filter((s) => s.type !== "warmup" && s.completed && (s.weight ?? 0) > 0 && (s.reps ?? 0) > 0);
  if (!work.length) return null;
  const top = Math.max(...work.map((s) => s.weight!));
  const atTop = work.filter((s) => Math.abs(s.weight! - top) < 0.01);
  const reps = atTop.map((s) => s.reps!);
  const best = Math.max(...reps);
  const lowest = Math.min(...reps);
  const min = args.range?.min ?? null;
  const max = args.range?.max ?? args.range?.min ?? null;
  const shown = (kg: number) => toDisplayWeight(kg, unit);
  const u = unit === "lbs" ? "lbs" : "kg";

  if (max != null && lowest >= max) {
    const step = weightStep(ex, unit);
    const next = fromDisplayWeight(Math.round((shown(top) + step) * 100) / 100, unit);
    return { kind: "increase", weightKg: next, reps: min ?? max, reason: `You hit ${max}+ reps on every set at ${fmt(shown(top))} ${u} last time.` };
  }
  if (min != null && best < min) {
    return { kind: "range", weightKg: top, reps: min, reason: `Last time topped out at ${best} reps. Stay here until you reach ${min}.` };
  }
  const goal = max != null ? Math.min(max, lowest + 1) : lowest + 1;
  return { kind: "reps", weightKg: top, reps: goal, reason: max != null ? `Same weight. Work up toward ${max} reps on every set.` : "Same weight, one more rep than last time." };
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
