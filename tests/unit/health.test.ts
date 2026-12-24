import { describe, it, expect } from "vitest";
import { healthFix, healthShortcutUrl, workoutMinutes } from "@/lib/health";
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
    expect(healthShortcutUrl(45, null)).toContain(encodeURIComponent('{"minutes":45}'));
    expect(healthShortcutUrl(45, 0)).not.toContain("calories");
  });
  it("asks Shortcuts to report failures back to the app", () => {
    const u = healthShortcutUrl(30, 200.4, "https://x.test/repcraft/settings/health/?shortcut=error");
    expect(u.startsWith("shortcuts://x-callback-url/run-shortcut?name=Repcraft%20to%20Health&input=text&text=")).toBe(true);
    expect(u).toContain(encodeURIComponent('{"minutes":30,"calories":200}'));
    expect(u).toContain("&x-error=" + encodeURIComponent("https://x.test/repcraft/settings/health/?shortcut=error"));
    expect(u).not.toContain("x-success");
  });
  it("turns Shortcuts errors into a fix", () => {
    expect(healthFix("The shortcut “Repcraft to Health” couldn’t be found.").title).toMatch(/can't find/);
    expect(healthFix("Shortcuts is not allowed to access Health data").title).toMatch(/isn't allowed/);
    expect(healthFix("Could not convert from Dictionary to Duration").title).toMatch(/wrong thing/);
    expect(healthFix("Get Dictionary Value failed because Shortcuts couldn’t convert from Number to Dictionary.").title).toBe("The calories step is reading the minutes");
    expect(healthFix("Something odd").title).toMatch(/stopped/);
  });
});
