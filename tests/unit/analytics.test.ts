import { describe, expect, it } from "vitest";
import {
  completedSetCount, dayStreak, detectSetPRs, estimate1RM, exerciseBests, exerciseFrequency, exerciseSeries,
  monthlyTotals, muscleDistribution, prHistory, setVolume, startOfWeek, summarize, weekStreak, weeklyTotals,
  workoutPRs, workoutVolume,
} from "@/lib/analytics";
import { D, lookup, s, w } from "./helpers";

describe("estimate1RM", () => {
  it("uses Epley and returns weight for single reps", () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1);
    expect(estimate1RM(0, 5)).toBe(0);
    expect(estimate1RM(100, 0)).toBe(0);
  });
  it("caps rep count at 12 to avoid nonsense estimates", () => {
    expect(estimate1RM(50, 30)).toBe(estimate1RM(50, 12));
  });
});

describe("volume", () => {
  it("counts only completed weighted sets", () => {
    expect(setVolume(s(100, 5), "weight_reps")).toBe(500);
    expect(setVolume(s(100, 5, { completed: false }), "weight_reps")).toBe(0);
    expect(setVolume(s(null, 10), "reps_only")).toBe(0);
    expect(setVolume(s(20, 10), "assisted_bodyweight")).toBe(0);
  });
  it("sums a workout", () => {
    const wk = w("a", D(2026, 1, 1), [["bench", [s(100, 5), s(100, 5)]], ["squat", [s(140, 3)]], ["pullup", [s(null, 10)]]]);
    expect(workoutVolume(wk, lookup)).toBe(1420);
    expect(completedSetCount(wk)).toBe(4);
  });
});

describe("personal records", () => {
  const h = [
    w("1", D(2026, 1, 1), [["bench", [s(80, 8), s(90, 5)]]]),
    w("2", D(2026, 1, 8), [["bench", [s(95, 3), s(60, 15, { type: "warmup" })]]]),
  ];
  it("computes all-time bests ignoring warm-ups", () => {
    const b = exerciseBests(h, "bench", "weight_reps");
    expect(b.weight?.value).toBe(95);
    expect(b.reps?.value).toBe(8);
    expect(b.setVolume?.value).toBe(640);
    expect(b["1rm"]?.value).toBeCloseTo(105, 0);
    expect(b.sessionVolume?.value).toBe(1090);
  });
  it("detects new PRs against prior bests only", () => {
    const b = exerciseBests(h, "bench", "weight_reps");
    expect(detectSetPRs(s(100, 1), "weight_reps", b)).toEqual(["weight"]);
    expect(detectSetPRs(s(80, 10), "weight_reps", b).sort()).toEqual(["1rm", "reps", "setVolume"].sort());
    expect(detectSetPRs(s(50, 5), "weight_reps", b)).toEqual([]);
    expect(detectSetPRs(s(100, 1, { type: "warmup" }), "weight_reps", b)).toEqual([]);
  });
  it("does not award PRs when there is no history", () => {
    expect(detectSetPRs(s(100, 5), "weight_reps", {})).toEqual([]);
  });
  it("workoutPRs compares within the session too", () => {
    const cur = w("3", D(2026, 1, 15), [["bench", [s(97.5, 3), s(100, 3)]]]);
    const prs = workoutPRs(cur, [...h, cur], lookup);
    expect(prs.get(cur.exercises[0].sets[0].id)).toContain("weight");
    expect(prs.get(cur.exercises[0].sets[1].id)).toContain("weight");
  });
  it("prHistory lists each improvement chronologically", () => {
    expect(prHistory(h, "bench", "weight_reps", "weight").map((e) => e.value)).toEqual([80, 90, 95]);
  });
  it("exerciseSeries produces one point per workout", () => {
    const series = exerciseSeries(h, "bench", "weight_reps");
    expect(series).toHaveLength(2);
    expect(series[1].heaviest).toBe(95);
  });
});

describe("time aggregation", () => {
  const now = D(2026, 3, 18); // Wednesday
  const hist = [
    w("a", D(2026, 3, 16), [["bench", [s(100, 5)]]]), // Mon this week
    w("b", D(2026, 3, 10), [["squat", [s(100, 5)]]]), // last week
    w("c", D(2026, 3, 3), [["squat", [s(100, 5)]]]), // 2 weeks ago
    w("d", D(2026, 2, 10), [["squat", [s(100, 5)]]]), // gap
  ];
  it("startOfWeek honours Monday/Sunday starts", () => {
    expect(new Date(startOfWeek(now, 1)).getDate()).toBe(16);
    expect(new Date(startOfWeek(now, 0)).getDate()).toBe(15);
  });
  it("weekly totals", () => {
    const t = weeklyTotals(hist, lookup, 4, now);
    expect(t.map((x) => x.workouts)).toEqual([0, 1, 1, 1]);
    expect(t[3].volume).toBe(500);
  });
  it("monthly totals", () => {
    const t = monthlyTotals(hist, lookup, 3, now);
    expect(t.map((x) => x.workouts)).toEqual([0, 1, 3]);
  });
  it("week streak", () => {
    expect(weekStreak(hist, now)).toEqual({ current: 3, longest: 3 });
    expect(weekStreak([], now)).toEqual({ current: 0, longest: 0 });
  });
  it("day streak", () => {
    const days = [w("x", D(2026, 3, 18), []), w("y", D(2026, 3, 17), []), w("z", D(2026, 3, 15), [])];
    expect(dayStreak(days, now)).toBe(2);
  });
  it("muscle distribution weights secondary muscles by half", () => {
    const md = muscleDistribution([w("m", now, [["bench", [s(100, 5), s(100, 5)]]])], lookup);
    expect(md).toEqual([
      { muscle: "Chest", sets: 2 },
      { muscle: "Triceps", sets: 1 },
      { muscle: "Shoulders", sets: 1 },
    ]);
  });
  it("frequency and summary", () => {
    expect(exerciseFrequency(hist)[0]).toEqual({ exerciseId: "squat", count: 3 });
    expect(summarize(hist, lookup)).toMatchObject({ workouts: 4, volume: 2000, sets: 4, reps: 20, durationSec: 4 * 3600 });
  });
});

import { prCountsByWorkout } from "@/lib/analytics";
describe("prCountsByWorkout", () => {
  it("matches workoutPRs results and ignores first-ever sessions", () => {
    const h = [
      w("1", D(2026, 1, 1), [["bench", [s(80, 8)]]]),
      w("2", D(2026, 1, 8), [["bench", [s(85, 8), s(70, 5)]]]),
      w("3", D(2026, 1, 15), [["bench", [s(85, 8)]], ["squat", [s(100, 5)]]]),
    ];
    const c = prCountsByWorkout(h, lookup);
    expect(c.get("1")).toBe(0);
    expect(c.get("2")).toBe(1);
    expect(c.get("3")).toBe(0);
    expect(workoutPRs(h[1], h, lookup).size).toBe(1);
  });
});
