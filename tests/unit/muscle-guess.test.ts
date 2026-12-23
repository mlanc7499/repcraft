import { describe, expect, it } from "vitest";
import lib from "@/data/exercises.json";
import { buildLibraryIndex, guessMuscles } from "@/lib/exercise-match";
import type { Exercise } from "@/lib/types";

const index = buildLibraryIndex(lib as unknown as Exercise[]);
describe("muscle groups for exercises saved as Other", () => {
  it.each([
    ["Lateral Raise (Machine)", "Shoulders"],
    ["Forearm Twists", "Forearms"],
    ["Forearm Vertical Twists", "Forearms"],
    ["Dead Hang", "Forearms"],
    ["Stair Machine (Floors)", "Quadriceps"], // matches the library's Stairmaster
    ["Pull Up (Assisted)", "Lats"],
    ["Hip Thrust (Smith Machine)", "Glutes"],
    ["Preacher Curl (Machine)", "Biceps"],
  ])("%s → %s", (name, muscle) => {
    expect(guessMuscles(name, index)?.primaryMuscle).toBe(muscle);
  });
  it("leaves names that say nothing about the muscle alone", () => {
    expect(guessMuscles("Coach's Special", index)).toBeNull();
    expect(guessMuscles("Monday thing", index)).toBeNull();
  });
});
