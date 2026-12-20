import { beforeEach, describe, expect, it } from "vitest";
import { createWorkoutStore, normalizeSupersets, type Draft } from "@/store/workout";
import type { Routine } from "@/lib/types";

const routine: Routine = {
  id: "r1", name: "Push", order: 0, createdAt: 0, updatedAt: 0,
  exercises: [
    { id: "re1", exerciseId: "bench", restSeconds: 120, supersetId: null, sets: [
      { id: "a", type: "warmup", reps: 8 }, { id: "b", type: "normal", weight: 100, reps: 5, repsMax: 8 } ] },
    { id: "re2", exerciseId: "fly", supersetId: "SS", sets: [{ id: "c", type: "normal", reps: 12 }] },
    { id: "re3", exerciseId: "pushdown", supersetId: "SS", sets: [{ id: "d", type: "normal", reps: 12 }] },
  ],
};

describe("workout draft store", () => {
  beforeEach(() => localStorage.clear());

  it("starts from a routine with targets but no logged values", () => {
    const st = createWorkoutStore("t1");
    const d = st.getState().start({ routine });
    expect(d.name).toBe("Push");
    expect(d.exercises).toHaveLength(3);
    const s = d.exercises[0].sets[1];
    expect(s.completed).toBe(false);
    expect(s.weight).toBeNull();
    expect(s.target).toMatchObject({ weight: 100, reps: 5, repsMax: 8 });
    expect(d.exercises[1].supersetId).toBeTruthy();
    expect(d.exercises[1].supersetId).toBe(d.exercises[2].supersetId);
    expect(d.exercises[1].supersetId).not.toBe("SS"); // fresh ids
  });

  it("adds, updates, completes, reorders and removes sets", () => {
    const st = createWorkoutStore("t2");
    st.getState().start();
    st.getState().addExercises(["squat"]);
    const we = st.getState().draft!.exercises[0];
    st.getState().addSet(we.id);
    let sets = st.getState().draft!.exercises[0].sets;
    expect(sets).toHaveLength(2);
    st.getState().updateSet(we.id, sets[0].id, { weight: 100, reps: 5, completed: true });
    st.getState().setSetType(we.id, sets[1].id, "failure");
    st.getState().moveSet(we.id, sets[1].id, -1);
    sets = st.getState().draft!.exercises[0].sets;
    expect(sets[0].type).toBe("failure");
    expect(sets[1].weight).toBe(100);
    st.getState().removeSet(we.id, sets[0].id);
    expect(st.getState().draft!.exercises[0].sets).toHaveLength(1);
  });

  it("toWorkout keeps only completed sets and drops empty exercises", () => {
    const st = createWorkoutStore("t3");
    st.getState().start({ name: "Test" });
    st.getState().addExercises(["squat", "bench"]);
    const [sq] = st.getState().draft!.exercises;
    st.getState().updateSet(sq.id, sq.sets[0].id, { weight: 100, reps: 5, completed: true });
    const w = st.getState().toWorkout()!;
    expect(w.exercises).toHaveLength(1);
    expect(w.exerciseIds).toEqual(["squat"]);
    expect(w.exercises[0].sets[0]).not.toHaveProperty("target");
    expect(w.endedAt).toBeGreaterThanOrEqual(w.startedAt);
  });

  it("survives a reload (rehydrates from localStorage)", () => {
    const st = createWorkoutStore("t4");
    st.getState().start({ name: "Persist me" });
    st.getState().addExercises(["bench"]);
    const we = st.getState().draft!.exercises[0];
    st.getState().updateSet(we.id, we.sets[0].id, { weight: 80, reps: 8, completed: true });
    const reloaded = createWorkoutStore("t4"); // a new store reading the same key == page reload
    expect(reloaded.getState().draft?.name).toBe("Persist me");
    expect(reloaded.getState().draft?.exercises[0].sets[0]).toMatchObject({ weight: 80, reps: 8, completed: true });
  });

  it("supersets: grouping moves the partner adjacent; lone members are ungrouped", () => {
    const st = createWorkoutStore("t5");
    st.getState().start();
    st.getState().addExercises(["a", "b", "c"]);
    const [a, , c] = st.getState().draft!.exercises;
    st.getState().toggleSuperset(a.id, c.id);
    const ex = st.getState().draft!.exercises;
    expect(ex.map((e) => e.exerciseId)).toEqual(["a", "c", "b"]);
    expect(ex[0].supersetId).toBe(ex[1].supersetId);
    st.getState().removeExercise(ex[1].id);
    expect(st.getState().draft!.exercises.every((e) => !e.supersetId)).toBe(true);
  });

  it("normalizeSupersets splits non-adjacent groups", () => {
    const d = { exercises: [
      { id: "1", exerciseId: "x", supersetId: "S", sets: [] },
      { id: "2", exerciseId: "y", supersetId: null, sets: [] },
      { id: "3", exerciseId: "z", supersetId: "S", sets: [] },
    ] } as unknown as Draft;
    expect(normalizeSupersets(d).exercises.every((e) => !e.supersetId)).toBe(true);
  });

  it("editing a saved workout keeps its id and times", () => {
    const st = createWorkoutStore("t6");
    st.getState().load({ id: "w1", name: "Old", startedAt: 1000, endedAt: 5000, exercises: [
      { id: "e", exerciseId: "bench", sets: [{ id: "s", type: "normal", weight: 50, reps: 5, completed: true }] }],
      exerciseIds: ["bench"], createdAt: 1000, updatedAt: 1000 });
    st.getState().patch({ name: "Renamed" });
    const w = st.getState().toWorkout()!;
    expect(w).toMatchObject({ id: "w1", name: "Renamed", startedAt: 1000, endedAt: 5000 });
  });
});
