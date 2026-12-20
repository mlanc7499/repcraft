import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatWeight, fromDisplayWeight, parseClock, toDisplayWeight, toDisplayDistance, fromDisplayDistance } from "@/lib/units";

describe("units", () => {
  it("round-trips pounds without drift", () => {
    for (const lbs of [45, 135, 225, 315, 102.5]) expect(toDisplayWeight(fromDisplayWeight(lbs, "lbs"), "lbs")).toBe(lbs);
  });
  it("formats weights", () => {
    expect(formatWeight(100, "kg")).toBe("100 kg");
    expect(formatWeight(100, "lbs")).toBe("220.5 lbs");
    expect(formatWeight(null, "kg")).toBe("-");
  });
  it("distance", () => {
    expect(toDisplayDistance(5000, "km")).toBe(5);
    expect(toDisplayDistance(fromDisplayDistance(3.1, "mi"), "mi")).toBe(3.1);
  });
  it("clock formatting and parsing", () => {
    expect(formatClock(95)).toBe("1:35");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(parseClock("1:30")).toBe(90);
    expect(parseClock("90")).toBe(90);
    expect(parseClock("abc")).toBeNull();
    expect(formatDuration(3725)).toBe("1h 2m");
    expect(formatDuration(45)).toBe("45s");
  });
});
