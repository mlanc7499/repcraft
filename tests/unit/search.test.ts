import { describe, expect, it } from "vitest";
import data from "@/data/exercises.json";
import { searchExercises } from "@/components/exercise/exercise-picker";
import type { Exercise } from "@/lib/types";

const list = data as unknown as Exercise[];
const top = (q: string) => searchExercises(list, q, "", "")[0]?.name;

describe("exercise search ranking", () => {
  it("puts the canonical lift first", () => {
    expect(top("squat barbell")).toBe("Squat (Barbell)");
    expect(top("squat")).toBe("Squat (Barbell)");
    expect(top("bench press barbell")).toBe("Bench Press (Barbell)");
    expect(top("bench")).toBe("Bench Press (Barbell)");
    expect(top("deadlift")).toBe("Deadlift (Barbell)");
    expect(top("ohp")).toBe("Overhead Press (Barbell)");
    expect(top("pull up")).toBe("Pull Up");
  });
  it("filters by muscle and equipment", () => {
    const r = searchExercises(list, "", "Biceps", "Dumbbell");
    expect(r.length).toBeGreaterThan(3);
    expect(r.every((e) => e.primaryMuscle === "Biceps" && e.equipment === "Dumbbell")).toBe(true);
  });
});
