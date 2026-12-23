import { describe, expect, it } from "vitest";
import { detectSetPRs, exerciseBests, exerciseSeries, setVolume } from "@/lib/analytics";
import { fieldsFor, formatPrevious, missingRequired } from "@/components/workout/set-row";
import { workoutsToCSV } from "@/lib/backup";
import { previewHevyCSV } from "@/lib/hevy-import";
import { D, s, w } from "./helpers";

const T = "floors_duration" as const;

describe("Floors & Time exercises", () => {
  it("shows floors and time inputs", () => {
    expect(fieldsFor(T)).toEqual(["floors", "duration"]);
  });
  it("needs floors or time before a set can be completed", () => {
    expect(missingRequired(T, {})).toBe("floors");
    expect(missingRequired(T, { floors: 40 })).toBeNull();
    expect(missingRequired(T, { duration: 600 })).toBeNull();
  });
  it("formats the previous value", () => {
    expect(formatPrevious(s(null, null, { floors: 40, duration: 459 }), T, "lbs", "mi")).toBe("40 fl 7:39");
  });
  it("tracks most floors as a record and charts total floors, with no volume", () => {
    const a = w("a", D(2026, 12, 1), [["stair", [s(null, null, { floors: 60, duration: 720 })]]]);
    const b = w("b", D(2026, 12, 8), [["stair", [s(null, null, { floors: 85, duration: 921 })]]]);
    const bests = exerciseBests([a, b], "stair", T);
    expect(bests.floors?.value).toBe(85);
    expect(bests.duration?.value).toBe(921);
    expect(detectSetPRs(s(null, null, { floors: 90 }), T, exerciseBests([a], "stair", T))).toContain("floors");
    expect(exerciseSeries([a, b], "stair", T).map((p) => p.floors)).toEqual([60, 85]);
    expect(setVolume(a.exercises[0].sets[0], T)).toBe(0);
  });
  it("keeps floors through CSV export and re-import", async () => {
    const orig = w("w1", D(2026, 12, 3, 18), [["stair-x", [s(null, null, { floors: 40, duration: 459 })]]]);
    const csv = workoutsToCSV([orig], () => "Stair Climber Custom Qq");
    expect(csv.split("\n")[0]).toContain("floors");
    const p = await previewHevyCSV(csv);
    expect(p.errors).toEqual([]);
    expect(p.workouts[0].exercises[0].sets[0]).toMatchObject({ floors: 40, duration: 459 });
    expect(p.newExercises[0].type).toBe(T);
  });
  it("reads Hevy's custom_metric as floors only for stair exercises", async () => {
    const csv = `title,start_time,end_time,exercise_title,set_index,set_type,weight_lbs,reps,duration_seconds,custom_metric
Pull,2026-12-15T02:04:10+00:00,2026-12-15T03:16:40+00:00,Stair Machine (Floors) Zq,0,normal,,,921,85
Pull,2026-12-15T02:04:10+00:00,2026-12-15T03:16:40+00:00,Odd Metric Thing Zq,0,normal,,,60,7
`;
    const p = await previewHevyCSV(csv);
    const [stair, odd] = p.workouts[0].exercises;
    expect(stair.sets[0].floors).toBe(85);
    expect(odd.sets[0].floors ?? null).toBeNull();
  });
});
