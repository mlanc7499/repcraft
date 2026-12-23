import { describe, it, expect } from "vitest";
import { ageFrom, estimateCalories, restingKcalPerDay } from "@/lib/calories";

const NOW = new Date(2026, 11, 23);

describe("calorie estimate", () => {
  it("weight only: MET × kg × hours", () => {
    expect(estimateCalories(60, { weightKg: 80 }, "moderate", NOW)).toEqual({ kcal: 280, method: "standard" });
    expect(estimateCalories(30, { weightKg: 80 }, "vigorous", NOW)).toEqual({ kcal: 240, method: "standard" });
  });
  it("with height, age and sex: uses the person's own resting rate", () => {
    // 80 kg, 180 cm, 30, male: 88.362 + 1071.76 + 863.82 − 170.31 = 1853.632 kcal/day
    expect(restingKcalPerDay(80, 180, 30, "male")).toBeCloseTo(1853.632, 2);
    // 3.5 × 1853.632 / 1440 × 60 = 270.3
    expect(estimateCalories(60, { weightKg: 80, heightCm: 180, birthYear: 1996, sex: "male" }, "moderate", NOW)).toEqual({ kcal: 270, method: "personal" });
    // 60 kg, 165 cm, 25, female: 447.593 + 554.82 + 511.17 − 108.25 = 1405.333
    expect(restingKcalPerDay(60, 165, 25, "female")).toBeCloseTo(1405.333, 2);
  });
  it("gives nothing rather than guessing", () => {
    expect(estimateCalories(60, {}, "moderate", NOW)).toBeNull();
    expect(estimateCalories(0, { weightKg: 80 }, "moderate", NOW)).toBeNull();
    expect(estimateCalories(60, { weightKg: 5 }, "moderate", NOW)).toBeNull();
  });
  it("falls back to weight only when height, age or sex is missing or implausible", () => {
    expect(estimateCalories(60, { weightKg: 80, heightCm: 180, birthYear: 1996 }, "moderate", NOW)?.method).toBe("standard");
    expect(estimateCalories(60, { weightKg: 80, heightCm: 180, birthYear: 2025, sex: "male" }, "moderate", NOW)?.method).toBe("standard");
    expect(ageFrom(1996, NOW)).toBe(30);
  });
});
