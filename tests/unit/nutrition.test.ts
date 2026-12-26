import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { dailyTargets, mifflinStJeor, recentFoods, shiftDay, totals, mealForTime, dayOf } from "@/lib/nutrition";
import { checkInDue, compareTarget, dayComplete, habitStreak, toggleHabit } from "@/lib/habits";
import { autoTicks } from "@/components/home/habits-card";
import { RepcraftDB, setDb, db } from "@/lib/db";
import { createBackup, parseBackup, restoreBackup } from "@/lib/backup";
import type { CheckIn, FoodEntry } from "@/lib/types";

const NOW = new Date(2026, 11, 23);
const body = { weightKg: 80, heightCm: 180, birthYear: 1996, sex: "male" as const };
const opts = { kcalTarget: null, goal: "maintain" as const, activity: "moderate" as const, proteinPerKg: 1.8 };

describe("daily targets", () => {
  it("Mifflin-St Jeor", () => {
    // 800 + 1125 − 150 + 5
    expect(mifflinStJeor(80, 180, 30, "male")).toBe(1780);
    expect(mifflinStJeor(60, 165, 30, "female")).toBeCloseTo(1320.25, 2);
  });
  it("maintain: resting × activity, macros add up", () => {
    const t = dailyTargets(body, opts, NOW)!;
    expect(t.kcal).toBe(2760); // 1780 × 1.55 = 2759 → nearest 10
    expect(t.protein).toBe(144); // 80 × 1.8
    expect(t.fat).toBe(77); // 25% ÷ 9
    expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThan(10);
    expect(t.source).toBe("body");
  });
  it("lose is −20% with a floor; gain is +10%", () => {
    expect(dailyTargets(body, { ...opts, goal: "lose" }, NOW)!.kcal).toBe(2210);
    expect(dailyTargets(body, { ...opts, goal: "gain" }, NOW)!.kcal).toBe(3030);
    const small = { weightKg: 45, heightCm: 150, birthYear: 1950, sex: "female" as const };
    expect(dailyTargets(small, { ...opts, goal: "lose", activity: "low" }, NOW)!.kcal).toBe(1200);
  });
  it("a typed-in target wins; nothing without data", () => {
    expect(dailyTargets({}, { ...opts, kcalTarget: 2000 }, NOW)).toMatchObject({ kcal: 2000, protein: 125, source: "custom" });
    expect(dailyTargets({ weightKg: 80 }, opts, NOW)).toBeNull();
  });
});

describe("food helpers", () => {
  const f = (name: string, createdAt: number, kcal = 100): FoodEntry => ({ id: name + createdAt, day: "2026-12-23", meal: "lunch", name, kcal, protein: 10.4, carbs: 5, fat: 2.2, source: "manual", createdAt, updatedAt: createdAt });
  it("totals round", () => expect(totals([f("a", 1), f("b", 2)])).toEqual({ kcal: 200, protein: 21, carbs: 10, fat: 4 }));
  it("recent foods are distinct by name, newest first", () => {
    expect(recentFoods([f("Eggs", 1), f("eggs ", 3), f("Rice", 2)]).map((x) => x.createdAt)).toEqual([3, 2]);
  });
  it("days and meals", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(mealForTime(new Date(2026, 0, 1, 8))).toBe("breakfast");
    expect(mealForTime(new Date(2026, 0, 1, 19))).toBe("dinner");
    expect(mealForTime(new Date(2026, 0, 1, 23))).toBe("snack");
  });
});

describe("habits", () => {
  it("streak counts complete days, today optional", () => {
    const m = new Map([["2026-12-21", new Set(["water", "steps"])], ["2026-12-22", new Set(["water", "steps"])], ["2026-12-20", new Set(["water"])]]);
    expect(habitStreak(m, ["water", "steps"], "2026-12-23")).toBe(2);
    m.set("2026-12-23", new Set(["water", "steps"]));
    expect(habitStreak(m, ["water", "steps"], "2026-12-23")).toBe(3);
    expect(dayComplete([], [])).toBe(false);
  });
  it("protein and calories tick from the food log", () => {
    const t = { kcal: 2000, protein: 150, carbs: 0, fat: 0, source: "custom" as const };
    expect(autoTicks({ kcal: 1900, protein: 150 }, t)).toEqual(["protein", "calories"]);
    expect(autoTicks({ kcal: 2300, protein: 149 }, t)).toEqual([]);
    expect(autoTicks({ kcal: 2000, protein: 200 }, null)).toEqual([]);
  });
  it("check-in due and comparison pick", () => {
    const d = (days: number, id = String(days)): CheckIn => ({ id, date: NOW.getTime() - days * 86_400_000, photoIds: [], createdAt: 0, updatedAt: 0 });
    expect(checkInDue(undefined, 0, NOW)).toBe(true);
    expect(checkInDue(d(3), NOW.getDay(), NOW)).toBe(false);
    expect(checkInDue(d(6), NOW.getDay(), NOW)).toBe(true);
    expect(checkInDue(d(6), (NOW.getDay() + 1) % 7, NOW)).toBe(false);
    const all = [d(0), d(7), d(21), d(28), d(35)];
    expect(compareTarget(all, all[0])!.id).toBe("28");
    expect(compareTarget([d(0), d(3)], d(0))).toBeUndefined();
  });
});

let n = 0;
beforeEach(() => setDb(new RepcraftDB(`nutri-${++n}`)));
describe("storage", () => {
  it("habit ticks toggle and food/check-ins survive a backup round trip", async () => {
    await toggleHabit("water", "2026-12-23");
    expect((await db.habitDays.get("2026-12-23"))!.done).toEqual(["water"]);
    await toggleHabit("water", "2026-12-23");
    expect((await db.habitDays.get("2026-12-23"))!.done).toEqual([]);
    await toggleHabit("steps", dayOf());
    await db.foods.put({ id: "f1", day: "2026-12-23", meal: "lunch", name: "Rice", kcal: 200, protein: 4, carbs: 44, fat: 0.4, source: "ai", createdAt: 1, updatedAt: 1 });
    await db.checkins.put({ id: "c1", date: 5, weightKg: 80, photoIds: [], createdAt: 5, updatedAt: 5 });
    const b = await createBackup();
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    setDb(new RepcraftDB(`nutri-${++n}`));
    await restoreBackup((parsed as { ok: true; backup: typeof b }).backup, "merge");
    expect(await db.foods.get("f1")).toMatchObject({ name: "Rice", kcal: 200 });
    expect(await db.checkins.get("c1")).toMatchObject({ weightKg: 80 });
    expect((await db.habitDays.get(dayOf()))!.done).toEqual(["steps"]);
  });
});
