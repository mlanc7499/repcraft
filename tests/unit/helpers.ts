import type { Exercise, Workout, WorkoutSet } from "@/lib/types";

let n = 0;
export const s = (weight: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: `s${++n}`, type: "normal", weight, reps, completed: true, ...extra,
});
export const w = (id: string, startedAt: number, exercises: [string, WorkoutSet[]][], durMin = 60): Workout => ({
  id, name: id, startedAt, endedAt: startedAt + durMin * 60000,
  exercises: exercises.map(([exerciseId, sets], i) => ({ id: `${id}-e${i}`, exerciseId, sets })),
  exerciseIds: exercises.map(([e]) => e), createdAt: startedAt, updatedAt: startedAt,
});
export const EX: Record<string, Exercise> = {
  bench: { id: "bench", name: "Bench Press (Barbell)", primaryMuscle: "Chest", secondaryMuscles: ["Triceps", "Shoulders"], equipment: "Barbell", type: "weight_reps", instructions: [], images: [] },
  squat: { id: "squat", name: "Squat (Barbell)", primaryMuscle: "Quadriceps", secondaryMuscles: ["Glutes"], equipment: "Barbell", type: "weight_reps", instructions: [], images: [] },
  pullup: { id: "pullup", name: "Pull Up", primaryMuscle: "Lats", secondaryMuscles: ["Biceps"], equipment: "None", type: "reps_only", instructions: [], images: [] },
  plank: { id: "plank", name: "Plank", primaryMuscle: "Abdominals", secondaryMuscles: [], equipment: "None", type: "duration", instructions: [], images: [] },
};
export const lookup = (id: string) => EX[id];
export const D = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
