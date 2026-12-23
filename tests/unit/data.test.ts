import { beforeEach, describe, expect, it } from "vitest";
import { RepcraftDB, setDb, db } from "@/lib/db";
import {
  ensureSeeded, getPreviousSets, saveWorkout, workoutToRoutine, duplicateWorkout, deleteCustomExercise,
  createCustomExercise, findAlternatives, deleteFolder, saveFolder, saveRoutine, deleteRoutine, getSchedule, setSchedule,
} from "@/lib/repo";
import { PROGRAM_TEMPLATES, installProgram } from "@/data/templates";
import { createBackup, parseBackup, restoreBackup, workoutsToCSV, maybeAutoBackup } from "@/lib/backup";
import { previewHevyCSV, commitHevyImport, parseExportDate } from "@/lib/hevy-import";
import { D, s, w } from "./helpers";

let i = 0;
beforeEach(async () => {
  setDb(new RepcraftDB(`test-${++i}`));
  await ensureSeeded();
});

describe("exercise library", () => {
  it("seeds the built-in library once", async () => {
    const n = await db.exercises.count();
    expect(n).toBeGreaterThan(800);
    await ensureSeeded();
    expect(await db.exercises.count()).toBe(n);
    const bench = await db.exercises.get("Barbell_Bench_Press_-_Medium_Grip");
    expect(bench?.name).toBe("Bench Press (Barbell)");
  });
  it("every program template references real exercises", async () => {
    for (const t of PROGRAM_TEMPLATES)
      for (const r of t.routines) for (const [id] of r.exercises) expect(await db.exercises.get(id), id).toBeTruthy();
  });
  it("custom exercises: create, archive when used, delete when unused", async () => {
    const a = await createCustomExercise({ name: "Landmine Press", primaryMuscle: "Shoulders", secondaryMuscles: [], equipment: "Barbell", type: "weight_reps", instructions: [], images: [] });
    const b = await createCustomExercise({ name: "Unused", primaryMuscle: "Chest", secondaryMuscles: [], equipment: "None", type: "reps_only", instructions: [], images: [] });
    await saveWorkout(w("w1", D(2026, 1, 1), [[a.id, [s(40, 10)]]]));
    expect(await deleteCustomExercise(a.id)).toBe("archived");
    expect((await db.exercises.get(a.id))?.archived).toBe(true);
    expect(await deleteCustomExercise(b.id)).toBe("deleted");
    expect(await db.exercises.get(b.id)).toBeUndefined();
  });
  it("finds alternatives for the same muscle", async () => {
    const all = await db.exercises.toArray();
    const bench = all.find((e) => e.id === "Barbell_Bench_Press_-_Medium_Grip")!;
    const alts = findAlternatives(bench, all);
    expect(alts.length).toBeGreaterThan(3);
    expect(alts.every((a) => a.primaryMuscle === "Chest")).toBe(true);
  });
});

describe("workouts and routines", () => {
  it("previous sets come from the most recent earlier workout", async () => {
    await saveWorkout(w("old", D(2026, 1, 1), [["Barbell_Squat", [s(100, 5)]]]));
    await saveWorkout(w("new", D(2026, 1, 5), [["Barbell_Squat", [s(105, 5), s(105, 4), s(60, 10, { completed: false })]]]));
    const prev = await getPreviousSets("Barbell_Squat", D(2026, 1, 10));
    expect(prev.map((p) => p.weight)).toEqual([105, 105]);
    expect((await getPreviousSets("Barbell_Squat", D(2026, 1, 3)))[0].weight).toBe(100);
    expect(await getPreviousSets("Barbell_Squat", D(2025, 1, 1))).toEqual([]);
  });
  it("saves a workout as a routine and duplicates workouts", async () => {
    const saved = await saveWorkout(w("w", D(2026, 1, 1), [["Barbell_Squat", [s(100, 5), s(100, 5)]]]));
    const r = await workoutToRoutine(saved, "My Legs");
    expect(r.exercises[0].sets).toHaveLength(2);
    expect(r.exercises[0].sets[0].weight).toBe(100);
    const dup = await duplicateWorkout("w");
    expect(dup!.id).not.toBe("w");
    expect(await db.workouts.count()).toBe(2);
  });
  it("installs a program template with folder, routines and schedule", async () => {
    const { routines, folderId } = await installProgram(PROGRAM_TEMPLATES[0], true);
    expect(routines).toHaveLength(3);
    expect((await db.folders.get(folderId))?.name).toBe("Push / Pull / Legs");
    const sch = await getSchedule();
    expect(sch[1]).toBe(routines[0].id);
    expect(sch[0]).toBeNull();
    await deleteRoutine(routines[0].id);
    expect((await getSchedule())[1]).toBeNull();
  });
  it("deleting a folder keeps its routines by default", async () => {
    await saveFolder({ id: "f", name: "F", order: 0, createdAt: 0, updatedAt: 0 });
    await saveRoutine({ id: "r", name: "R", folderId: "f", order: 0, exercises: [], createdAt: 0, updatedAt: 0 });
    await deleteFolder("f");
    expect((await db.routines.get("r"))?.folderId).toBeNull();
  });
});

describe("backup, restore and CSV", () => {
  it("round-trips a full JSON backup (replace)", async () => {
    await saveWorkout(w("w1", D(2026, 1, 1), [["Barbell_Squat", [s(100, 5)]]]));
    await saveRoutine({ id: "r1", name: "R", order: 0, exercises: [], createdAt: 1, updatedAt: 1 });
    await setSchedule({ 1: "r1" });
    const json = JSON.stringify(await createBackup({ settings: { weightUnit: "lbs" } }));
    await db.workouts.clear();
    await db.routines.clear();
    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const res = await restoreBackup(parsed.backup, "replace");
    expect(res.workouts).toBe(1);
    expect(await db.workouts.get("w1")).toBeTruthy();
    expect((await getSchedule())[1]).toBe("r1");
    expect(await db.backups.count()).toBe(1); // pre-import safety snapshot
  });
  it("merge keeps the newer record on conflict", async () => {
    const a = w("w1", D(2026, 1, 1), [["Barbell_Squat", [s(100, 5)]]]);
    await db.workouts.put({ ...a, name: "local newer", updatedAt: 2000 });
    const b = await createBackup();
    b.data.workouts = [{ ...a, name: "backup older", updatedAt: 1000 }];
    const res = await restoreBackup(b, "merge");
    expect(res.skipped).toBe(1);
    expect((await db.workouts.get("w1"))?.name).toBe("local newer");
  });
  it("merge reuses a custom exercise with the same name instead of duplicating it", async () => {
    const mine = { id: "cx_phone", name: "Stair Machine (Floors)", primaryMuscle: "Other", secondaryMuscles: [], equipment: "Other", type: "floors_duration", instructions: [], images: [], custom: true, createdAt: 1, updatedAt: 1 } as const;
    await db.exercises.put({ ...mine, secondaryMuscles: [], instructions: [], images: [] });
    const b = await createBackup();
    b.data.exercises = [{ ...mine, id: "cx_other", name: "stair machine (floors) " }] as never;
    b.data.routines = [{ id: "r1", name: "Day 1", order: 0, exercises: [{ id: "re1", exerciseId: "cx_other", sets: [{ id: "rs1", type: "normal", duration: 600, floors: 50 }] }] }] as never;
    await restoreBackup(b, "merge");
    expect(await db.exercises.get("cx_other")).toBeUndefined();
    expect((await db.routines.get("r1"))?.exercises[0].exerciseId).toBe("cx_phone");
  });
  it("rejects invalid files safely", () => {
    expect(parseBackup("not json").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: "other" })).ok).toBe(false);
    const bad = { app: "repcraft", format: 1, schemaVersion: 1, exportedAt: 1, data: { workouts: [{ id: 1 }] } };
    const r = parseBackup(JSON.stringify(bad));
    expect(r.ok).toBe(false);
    const future = { app: "repcraft", format: 1, schemaVersion: 999, exportedAt: 1, data: { workouts: [] } };
    expect(parseBackup(JSON.stringify(future)).ok).toBe(false);
  });
  it("creates placeholder exercises for unknown references on import", async () => {
    const b = await createBackup();
    b.data.workouts = [w("x", D(2026, 1, 1), [["ghost_ex", [s(10, 10)]]])] as never;
    await restoreBackup(b, "merge");
    expect((await db.exercises.get("ghost_ex"))?.custom).toBe(true);
  });
  it("auto backup runs at most daily and only with data", async () => {
    expect(await maybeAutoBackup(D(2026, 1, 1))).toBe(false);
    await saveWorkout(w("w1", D(2026, 1, 1), [["Barbell_Squat", [s(100, 5)]]]));
    expect(await maybeAutoBackup(D(2026, 1, 1))).toBe(true);
    expect(await maybeAutoBackup(D(2026, 1, 1, 18))).toBe(false);
    expect(await maybeAutoBackup(D(2026, 1, 3))).toBe(true);
  });
  it("CSV export re-imports to identical data", async () => {
    const orig = w("w1", D(2026, 2, 3, 18), [["Barbell_Squat", [s(100, 5), s(60, 10, { type: "warmup" })]], ["Pullups", [s(null, 8)]]]);
    const names: Record<string, string> = { Barbell_Squat: "Squat (Barbell)", Pullups: "Pull Up" };
    const csv = workoutsToCSV([orig], (id) => names[id]);
    const p = await previewHevyCSV(csv);
    expect(p.errors).toEqual([]);
    expect(p.newExercises).toHaveLength(0);
    expect(p.workouts).toHaveLength(1);
    const iw = p.workouts[0];
    expect(iw.startedAt).toBe(orig.startedAt);
    expect(iw.exercises.map((e) => e.exerciseId)).toEqual(["Barbell_Squat", "Pullups"]);
    expect(iw.exercises[0].sets.map((x) => [x.weight, x.reps, x.type])).toEqual([[100, 5, "normal"], [60, 10, "warmup"]]);
  });
});

describe("Hevy CSV import", () => {
  const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"
"Push Day","15 Jan 2024, 18:30","15 Jan 2024, 19:42","Felt strong","Bench Press (Barbell)",,"Pause reps",0,"warmup",95,10,,,
"Push Day","15 Jan 2024, 18:30","15 Jan 2024, 19:42","Felt strong","Bench Press (Barbell)",,"Pause reps",1,"normal",185,5,,,8
"Push Day","15 Jan 2024, 18:30","15 Jan 2024, 19:42","Felt strong","Lateral Raise (Dumbbell)",0,,0,"normal",20,12,,,
"Push Day","15 Jan 2024, 18:30","15 Jan 2024, 19:42","Felt strong","Cable Fly Crossovers Custom",0,,0,"dropset",30,12,,,
"Push Day","15 Jan 2024, 18:30","15 Jan 2024, 19:42","Felt strong","Treadmill",,,0,"normal",,,1.5,900,
"Legs","17 Jan 2024, 07:05","17 Jan 2024, 08:00",,"Squat (Barbell)",,,0,"normal",225,5,,,
"Legs","17 Jan 2024, 07:05","17 Jan 2024, 08:00",,"Plank",,,0,"normal",,,,60,
`;
  it("parses dates in several export formats", () => {
    expect(parseExportDate("15 Jan 2024, 18:30")).toBe(new Date(2024, 0, 15, 18, 30).getTime());
    expect(parseExportDate("Jan 15, 2024, 6:30 PM")).toBe(new Date(2024, 0, 15, 18, 30).getTime());
    expect(parseExportDate("2024-01-15 18:30:00")).toBe(new Date(2024, 0, 15, 18, 30).getTime());
    expect(parseExportDate("garbage")).toBeNull();
  });
  it("maps exercises, converts pounds/miles and keeps supersets", async () => {
    const p = await previewHevyCSV(HEVY);
    expect(p.errors).toEqual([]);
    expect(p.workouts).toHaveLength(2);
    const push = p.workouts.find((x) => x.name === "Push Day")!;
    expect(push.notes).toBe("Felt strong");
    expect(push.endedAt - push.startedAt).toBe(72 * 60000);
    expect(push.exercises).toHaveLength(4);
    expect(push.exercises[0].exerciseId).toBe("Barbell_Bench_Press_-_Medium_Grip");
    expect(push.exercises[0].sets[1].weight).toBeCloseTo(83.91, 1);
    expect(push.exercises[0].sets[1].rpe).toBe(8);
    expect(push.exercises[0].sets[0].type).toBe("warmup");
    expect(push.exercises[2].sets[0].type).toBe("drop");
    expect(push.exercises[1].supersetId).toBeTruthy();
    expect(push.exercises[1].supersetId).toBe(push.exercises[2].supersetId);
    expect(push.exercises[3].sets[0].distance).toBeCloseTo(2414, 0);
    expect(p.newExercises.map((e) => e.name)).toEqual(["Cable Fly Crossovers Custom"]);
    const plankEx = p.workouts[1].exercises[1];
    expect(plankEx.exerciseId).toBe("Plank");
    await commitHevyImport(p);
    expect(await db.workouts.count()).toBe(2);
    const again = await previewHevyCSV(HEVY);
    expect(again.duplicates).toBe(2);
    expect(again.workouts).toHaveLength(0);
  });
  it("reports a helpful error for non-workout CSVs", async () => {
    const p = await previewHevyCSV("a,b\n1,2\n");
    expect(p.errors[0]).toMatch(/Missing column/);
  });
  it("treats '(Assisted)' exercises as assistance and reads ISO dates with an offset", async () => {
    const csv = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe
Pull,2026-11-03T03:15:06+00:00,2026-11-03T04:00:09+00:00,,Pull Up Assisted Custom Zz,,,0,normal,40,4,,,
`;
    const p = await previewHevyCSV(csv);
    expect(p.errors).toEqual([]);
    expect(p.workouts[0].startedAt).toBe(Date.UTC(2026, 10, 3, 3, 15, 6));
    expect(p.newExercises[0].type).toBe("assisted_bodyweight");
  });
});
