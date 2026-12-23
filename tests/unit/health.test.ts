import { describe, it, expect } from "vitest";
import { healthShortcutUrl, workoutMinutes } from "@/lib/health";
import type { Workout } from "@/lib/types";

const w = (mins: number) => ({ startedAt: 0, endedAt: mins * 60_000 }) as Workout;

describe("Apple Health shortcut bridge", () => {
  it("passes whole minutes, at least 1", () => {
    expect(workoutMinutes(w(52.4))).toBe(52);
    expect(workoutMinutes(w(52.6))).toBe(53);
    expect(workoutMinutes(w(0.2))).toBe(1);
  });
  it("builds the Shortcuts link with the exact shortcut name", () => {
    expect(healthShortcutUrl(45, 310)).toBe("shortcuts://run-shortcut?name=Repcraft%20to%20Health&input=text&text=" + encodeURIComponent('{"minutes":45,"calories":310}'));
    expect(healthShortcutUrl(45, null)).toContain(encodeURIComponent('"calories":0'));
  });
});
