import { describe, expect, it } from "vitest";
import { suggestNext, weightStep } from "@/lib/progression";
import type { WorkoutSet } from "@/lib/types";

const set = (weight: number, reps: number, type: WorkoutSet["type"] = "normal"): WorkoutSet => ({ id: Math.random().toString(), type, weight, reps, completed: true });
const bench = { type: "weight_reps" as const, equipment: "Barbell", primaryMuscle: "Chest" };

describe("double progression", () => {
  it("adds weight once every working set reached the top of the range (warm-ups ignored)", () => {
    const s = suggestNext({ ex: bench, previous: [set(40, 10, "warmup"), set(80, 10), set(80, 10), set(80, 11)], range: { min: 6, max: 10 }, unit: "kg" });
    expect(s).toMatchObject({ kind: "increase", weightKg: 82.5, reps: 6 });
  });
  it("keeps the weight and asks for one more rep while still inside the range", () => {
    const s = suggestNext({ ex: bench, previous: [set(80, 9), set(80, 8), set(80, 7)], range: { min: 6, max: 10 }, unit: "kg" });
    expect(s).toMatchObject({ kind: "reps", weightKg: 80, reps: 8 });
  });
  it("holds the weight when last time was below the range", () => {
    expect(suggestNext({ ex: bench, previous: [set(80, 4), set(80, 3)], range: { min: 6, max: 10 }, unit: "kg" })).toMatchObject({ kind: "range", weightKg: 80, reps: 6 });
  });
  it("uses the heaviest weight and its sets only", () => {
    const s = suggestNext({ ex: bench, previous: [set(85, 10), set(85, 10), set(70, 6)], range: { min: 6, max: 10 }, unit: "kg" });
    expect(s).toMatchObject({ kind: "increase", weightKg: 87.5 });
  });
  it("works in pounds with clean 5 lb steps", () => {
    const s = suggestNext({ ex: bench, previous: [set(185 / 2.2046226218, 10), set(185 / 2.2046226218, 10)], range: { min: 6, max: 10 }, unit: "lbs" })!;
    expect(Math.round(s.weightKg * 2.2046226218 * 100) / 100).toBe(190);
  });
  it("steps: dumbbells 2 kg, heavy leg work 5 kg / 10 lbs", () => {
    expect(weightStep({ equipment: "Dumbbell", primaryMuscle: "Shoulders" }, "kg")).toBe(2);
    expect(weightStep({ equipment: "Machine", primaryMuscle: "Quadriceps" }, "kg")).toBe(5);
    expect(weightStep({ equipment: "Barbell", primaryMuscle: "Hamstrings" }, "lbs")).toBe(10);
    expect(weightStep({ equipment: "Cable", primaryMuscle: "Triceps" }, "lbs")).toBe(5);
  });
  it("makes no suggestion without history or for non-weight exercises", () => {
    expect(suggestNext({ ex: bench, previous: [], range: { min: 6, max: 10 }, unit: "kg" })).toBeNull();
    expect(suggestNext({ ex: { ...bench, type: "duration" }, previous: [set(1, 1)], unit: "kg" })).toBeNull();
  });
  it("without a range: one more rep at the same weight", () => {
    expect(suggestNext({ ex: bench, previous: [set(60, 8), set(60, 7)], unit: "kg" })).toMatchObject({ kind: "reps", weightKg: 60, reps: 8 });
  });
});

import { cueFor } from "@/lib/cues";
describe("form cues", () => {
  const ex = (name: string, primaryMuscle = "Chest", type: "weight_reps" | "duration" = "weight_reps") => ({ name, primaryMuscle, type });
  it("picks the most specific cue", () => {
    expect(cueFor(ex("Romanian Deadlift (Barbell)"))).toMatch(/hips back/);
    expect(cueFor(ex("Deadlift (Barbell)"))).toMatch(/mid-foot/);
    expect(cueFor(ex("Rear Delt Reverse Fly (Dumbbell)"))).toMatch(/Arms wide/);
    expect(cueFor(ex("Incline Bench Press (Dumbbell)"))).toMatch(/upper chest/);
    expect(cueFor(ex("Leg Press Calf Raise"))).toMatch(/Full stretch/);
    expect(cueFor(ex("Seated Leg Curl (Machine)"))).toMatch(/Hips pinned/);
  });
  it("falls back to the muscle, and skips cardio", () => {
    expect(cueFor(ex("Mystery Machine", "Lats"))).toMatch(/elbows/);
    expect(cueFor(ex("Treadmill Run", "Cardio", "duration"))).toBeNull();
    expect(cueFor(undefined)).toBeNull();
  });
});
