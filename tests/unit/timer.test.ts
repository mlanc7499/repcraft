import { describe, expect, it } from "vitest";
import { remainingSeconds, useRestTimer } from "@/store/timer";

describe("rest timer", () => {
  it("counts down from an absolute end time", () => {
    const t0 = 1_000_000;
    useRestTimer.getState().start(90, "Bench", t0);
    const { endsAt } = useRestTimer.getState();
    expect(remainingSeconds(endsAt, t0)).toBe(90);
    expect(remainingSeconds(endsAt, t0 + 30_000)).toBe(60);
    expect(remainingSeconds(endsAt, t0 + 120_000)).toBe(0);
  });
  it("adjusts by +/- seconds and stops when adjusted below zero", () => {
    const t0 = 2_000_000;
    useRestTimer.getState().start(60, "", t0);
    useRestTimer.getState().adjust(15, t0);
    expect(remainingSeconds(useRestTimer.getState().endsAt, t0)).toBe(75);
    useRestTimer.getState().adjust(-15, t0);
    expect(remainingSeconds(useRestTimer.getState().endsAt, t0)).toBe(60);
    useRestTimer.getState().adjust(-100, t0);
    expect(useRestTimer.getState().endsAt).toBeNull();
  });
  it("skip clears and persists to localStorage", () => {
    useRestTimer.getState().start(30, "x");
    expect(JSON.parse(localStorage.getItem("repcraft-rest-timer")!).state.endsAt).toBeGreaterThan(0);
    useRestTimer.getState().skip();
    expect(useRestTimer.getState().endsAt).toBeNull();
  });
  it("zero-second rest does not start a timer", () => {
    useRestTimer.getState().start(0);
    expect(useRestTimer.getState().endsAt).toBeNull();
  });
});
