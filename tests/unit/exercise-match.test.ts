import { describe, expect, it } from "vitest";
import lib from "@/data/exercises.json";
import type { Exercise } from "@/lib/types";
import { buildLibraryIndex, findLibraryEquivalent, resolveImported, typesCompatible } from "@/lib/exercise-match";

const idx = buildLibraryIndex(lib as unknown as Exercise[]);
const eq = (n: string) => findLibraryEquivalent(n, idx)?.id ?? null;

describe("library matching", () => {
  it("links hand-checked equivalents", () => {
    expect(eq("Butterfly (Pec Deck)")).toBe("Butterfly");
    expect(eq("Chest Press (Machine)")).toBe("Leverage_Chest_Press");
    expect(eq("Single Arm Cable Row")).toBe("Seated_One-arm_Cable_Pulley_Rows");
  });
  it("links clear fuzzy matches", () => {
    expect(eq("Incline Bench Press (Smith Machine)")).toBe("Smith_Machine_Incline_Bench_Press");
    expect(eq("Lat Pulldown (Cable)")).not.toBeNull();
  });
  it("refuses a match with different equipment or no clear winner", () => {
    expect(eq("Lateral Raise (Machine)")).toBeNull(); // the library only has dumbbell/cable/band versions
    expect(eq("Forearm Twists")).toBeNull();
    expect(eq("Seated Incline Curl")).toBeNull(); // incline curl vs seated curl: ambiguous without the hand-checked name
  });
  it("borrows pictures instead of merging when the data doesn't fit the library entry", () => {
    expect(resolveImported("Stair Machine (Floors)", "floors_duration", idx)).toMatchObject({ kind: "borrow", from: { id: "Stairmaster" } });
    expect(resolveImported("Pull Up (Assisted)", "assisted_bodyweight", idx)).toMatchObject({ kind: "borrow", from: { id: "Pullups" } });
    expect(resolveImported("Chest Press (Machine)", "weight_reps", idx)).toMatchObject({ kind: "link", to: { id: "Leverage_Chest_Press" } });
  });
  it("type compatibility", () => {
    expect(typesCompatible("reps_only", "weight_reps")).toBe(true);
    expect(typesCompatible("weight_reps", "reps_only")).toBe(false);
    expect(typesCompatible("duration", "distance_duration")).toBe(true);
  });
});

import { RepcraftDB, setDb, db } from "@/lib/db";
import { createCustomExercise, ensureSeeded, saveRoutine, saveWorkout } from "@/lib/repo";
import { applyRelink, planRelink } from "@/lib/relink";
import { previewHevyCSV } from "@/lib/hevy-import";
import { D, s, w } from "./helpers";

describe("linking existing and imported exercises", () => {
  it("relinks custom exercises from an earlier import, moving their history and routines", async () => {
    setDb(new RepcraftDB(`match-${Date.now()}`));
    await ensureSeeded();
    const mk = (name: string, type: Exercise["type"]) => createCustomExercise({ name, primaryMuscle: "Other", secondaryMuscles: [], equipment: "Other", type, instructions: [], images: [] });
    const chest = await mk("Chest Press (Machine)", "weight_reps");
    const stair = await mk("Stair Machine (Floors)", "floors_duration");
    const odd = await mk("Forearm Twists", "weight_reps");
    await saveWorkout(w("w1", D(2026, 1, 1), [[chest.id, [s(60, 10)]], [odd.id, [s(5, 10)]]]));
    await saveRoutine({ id: "r1", name: "Push", folderId: null, order: 0, exercises: [{ id: "re1", exerciseId: chest.id, sets: [] }], createdAt: 0, updatedAt: 0 } as never);
    const plan = await planRelink();
    expect(plan.links.map((l) => [l.custom.name, l.to.id])).toEqual([["Chest Press (Machine)", "Leverage_Chest_Press"]]);
    expect(plan.borrows.map((b) => b.from.id)).toEqual(["Stairmaster"]);
    await applyRelink(plan);
    const wk = await db.workouts.get("w1");
    expect(wk!.exerciseIds).toContain("Leverage_Chest_Press");
    expect(wk!.exerciseIds).toContain(odd.id);
    expect((await db.routines.get("r1"))!.exercises[0].exerciseId).toBe("Leverage_Chest_Press");
    expect(await db.exercises.get(chest.id)).toBeUndefined();
    const st = await db.exercises.get(stair.id);
    expect(st!.type).toBe("floors_duration");
    expect(st!.images.length).toBeGreaterThan(0);
    expect((await planRelink()).links.length + (await planRelink()).borrows.length).toBe(0);
  });
  it("a fresh Hevy import links straight to the library", async () => {
    setDb(new RepcraftDB(`match2-${Date.now()}`));
    await ensureSeeded();
    const csv = "title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps,duration_seconds,custom_metric\n" +
      'Push,"2026-01-05 18:00","2026-01-05 19:00",Chest Press (Machine),0,normal,60,10,,\n' +
      'Push,"2026-01-05 18:00","2026-01-05 19:00",Stair Machine (Floors),0,normal,,,600,50\n';
    const p = await previewHevyCSV(csv);
    expect(p.workouts[0].exerciseIds[0]).toBe("Leverage_Chest_Press");
    expect(p.newExercises.map((e) => [e.name, e.type, e.images.length > 0])).toEqual([["Stair Machine (Floors)", "floors_duration", true]]);
  });
});
