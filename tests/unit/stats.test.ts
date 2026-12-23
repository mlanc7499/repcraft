import { describe, expect, it } from "vitest";
import { comparePeriods, lastDays, regionSets, type ExerciseLookup } from "@/lib/analytics";
import type { Workout } from "@/lib/types";

const ex: Record<string, ReturnType<ExerciseLookup>> = {
  bench: { name: "Bench", type: "weight_reps", primaryMuscle: "Chest", secondaryMuscles: ["Triceps", "Shoulders"] },
  row: { name: "Row", type: "weight_reps", primaryMuscle: "Upper Back", secondaryMuscles: ["Biceps"] },
  squat: { name: "Squat", type: "weight_reps", primaryMuscle: "Quadriceps", secondaryMuscles: ["Glutes"] },
};
const lookup: ExerciseLookup = (id) => ex[id];
const DAY = 86_400_000;
const now = new Date(2026, 11, 23, 18).getTime();
function w(id: string, daysAgo: number, sets: [string, number, number][], warmups = 0): Workout {
  const start = now - daysAgo * DAY;
  return {
    id, name: id, startedAt: start, endedAt: start + 3_600_000, createdAt: start, updatedAt: start, exerciseIds: [],
    exercises: sets.map(([exerciseId, weight, reps], i) => ({
      id: `${id}${i}`, exerciseId, supersetId: null, restSeconds: null,
      sets: [
        ...Array.from({ length: warmups }, (_, k) => ({ id: `wu${i}${k}`, type: "warmup" as const, weight: 20, reps: 10, completed: true })),
        ...Array.from({ length: 3 }, (_, k) => ({ id: `s${i}${k}`, type: "normal" as const, weight, reps, completed: true })),
      ],
    })),
  };
}

describe("statistics", () => {
  it("groups working sets into regions, half credit for secondary muscles, warm-ups excluded", () => {
    const r = regionSets([w("a", 0, [["bench", 100, 5], ["row", 80, 8]], 2)], lookup);
    expect(r).toEqual({ Back: 3, Chest: 3, Core: 0, Shoulders: 1.5, Arms: 1.5 + 1.5, Legs: 0 });
  });

  it("compares a period with the same-length period before it", () => {
    const ws = [w("now1", 1, [["squat", 100, 5]]), w("now2", 20, [["bench", 60, 10]]), w("prev", 40, [["row", 50, 10]]), w("old", 70, [["row", 50, 10]])];
    const c = comparePeriods(ws, lookup, now - 30 * DAY, now + 1);
    expect(c.current.workouts).toBe(2);
    expect(c.previous.workouts).toBe(1);
    expect(c.current.sets).toBe(6);
    expect(c.current.volume).toBe(3 * 500 + 3 * 600);
    expect(c.current.durationSec).toBe(7200);
  });

  it("lists the last 7 days ending today with their workouts", () => {
    const days = lastDays([w("t", 0, [["bench", 1, 1]]), w("y", 1, [["bench", 1, 1]]), w("old", 9, [["bench", 1, 1]])], 7, now);
    expect(days).toHaveLength(7);
    expect(new Date(days[6].start).getDate()).toBe(23);
    expect(new Date(days[0].start).getDate()).toBe(17);
    expect(days.map((d) => d.workouts.length)).toEqual([0, 0, 0, 0, 0, 1, 1]);
  });
});
