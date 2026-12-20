import { db } from "@/lib/db";
import { uid } from "@/lib/id";
import { getSchedule, saveFolder, saveRoutine, setSchedule } from "@/lib/repo";
import type { Routine, RoutineExercise, Weekday } from "@/lib/types";

/** A routine inside a template: exercise id, working sets, rep target (min-max), rest seconds. */
type T = [exerciseId: string, sets: number, reps: number, repsMax: number | null, rest: number, warmups?: number];

export interface ProgramTemplate {
  id: string;
  name: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  daysPerWeek: number;
  description: string;
  routines: { name: string; notes?: string; exercises: T[] }[];
  /** Suggested weekday -> routine index */
  schedule: Partial<Record<Weekday, number>>;
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: "ppl",
    name: "Push / Pull / Legs",
    level: "Intermediate",
    daysPerWeek: 6,
    description: "Classic 6-day split. Run it twice per week, or three days per week for a lower-frequency version.",
    routines: [
      {
        name: "Push",
        notes: "Chest, shoulders, triceps. Add weight when you hit the top of the rep range on all sets.",
        exercises: [
          ["Barbell_Bench_Press_-_Medium_Grip", 4, 5, 8, 180, 2],
          ["Standing_Military_Press", 3, 6, 10, 150],
          ["Incline_Dumbbell_Press", 3, 8, 12, 120],
          ["Side_Lateral_Raise", 3, 12, 15, 60],
          ["Triceps_Pushdown_-_Rope_Attachment", 3, 10, 15, 60],
          ["Cable_Rope_Overhead_Triceps_Extension", 2, 10, 15, 60],
        ],
      },
      {
        name: "Pull",
        notes: "Back and biceps.",
        exercises: [
          ["Barbell_Deadlift", 3, 3, 5, 180, 2],
          ["Pullups", 3, 6, 10, 120],
          ["Bent_Over_Barbell_Row", 3, 6, 10, 120],
          ["Face_Pull", 3, 12, 15, 60],
          ["Barbell_Curl", 3, 8, 12, 60],
          ["Hammer_Curls", 2, 10, 15, 60],
        ],
      },
      {
        name: "Legs",
        notes: "Quads, hamstrings, glutes, calves.",
        exercises: [
          ["Barbell_Squat", 4, 5, 8, 180, 2],
          ["Romanian_Deadlift", 3, 8, 10, 120],
          ["Leg_Press", 3, 10, 15, 120],
          ["Lying_Leg_Curls", 3, 10, 15, 60],
          ["Standing_Calf_Raises", 4, 10, 15, 60],
        ],
      },
    ],
    schedule: { 1: 0, 2: 1, 3: 2, 4: 0, 5: 1, 6: 2 },
  },
  {
    id: "upper-lower",
    name: "Upper / Lower",
    level: "Intermediate",
    daysPerWeek: 4,
    description: "Four days per week: two upper-body and two lower-body sessions with a heavy and a volume focus.",
    routines: [
      {
        name: "Upper A (Strength)",
        exercises: [
          ["Barbell_Bench_Press_-_Medium_Grip", 4, 4, 6, 180, 2],
          ["Bent_Over_Barbell_Row", 4, 6, 8, 150],
          ["Standing_Military_Press", 3, 6, 8, 120],
          ["Wide-Grip_Lat_Pulldown", 3, 8, 10, 90],
          ["Barbell_Curl", 2, 8, 12, 60],
          ["Lying_Triceps_Press", 2, 8, 12, 60],
        ],
      },
      {
        name: "Lower A (Strength)",
        exercises: [
          ["Barbell_Squat", 4, 4, 6, 180, 2],
          ["Romanian_Deadlift", 3, 6, 8, 150],
          ["Leg_Press", 3, 8, 12, 120],
          ["Seated_Leg_Curl", 3, 10, 12, 60],
          ["Standing_Calf_Raises", 4, 8, 12, 60],
          ["Plank", 3, 0, null, 60],
        ],
      },
      {
        name: "Upper B (Volume)",
        exercises: [
          ["Incline_Dumbbell_Press", 4, 8, 12, 120],
          ["Seated_Cable_Rows", 4, 10, 12, 90],
          ["Dumbbell_Shoulder_Press", 3, 8, 12, 90],
          ["Pullups", 3, 6, 12, 120],
          ["Side_Lateral_Raise", 3, 12, 20, 60],
          ["Hammer_Curls", 3, 10, 15, 60],
          ["Triceps_Pushdown", 3, 10, 15, 60],
        ],
      },
      {
        name: "Lower B (Volume)",
        exercises: [
          ["Barbell_Deadlift", 3, 3, 5, 180, 2],
          ["Front_Barbell_Squat", 3, 6, 10, 150],
          ["Dumbbell_Lunges", 3, 10, 12, 90],
          ["Leg_Extensions", 3, 12, 15, 60],
          ["Seated_Calf_Raise", 4, 12, 15, 60],
          ["Hanging_Leg_Raise", 3, 10, 15, 60],
        ],
      },
    ],
    schedule: { 1: 0, 2: 1, 4: 2, 5: 3 },
  },
  {
    id: "full-body",
    name: "Full Body 3x",
    level: "Beginner",
    daysPerWeek: 3,
    description: "Three full-body sessions per week. A great starting point for building strength and habits.",
    routines: [
      {
        name: "Full Body A",
        exercises: [
          ["Barbell_Squat", 3, 5, 8, 150, 1],
          ["Barbell_Bench_Press_-_Medium_Grip", 3, 5, 8, 150, 1],
          ["Bent_Over_Barbell_Row", 3, 8, 10, 120],
          ["Side_Lateral_Raise", 2, 12, 15, 60],
          ["Plank", 3, 0, null, 60],
        ],
      },
      {
        name: "Full Body B",
        exercises: [
          ["Barbell_Deadlift", 3, 5, 5, 180, 1],
          ["Standing_Military_Press", 3, 6, 10, 120],
          ["Wide-Grip_Lat_Pulldown", 3, 8, 12, 90],
          ["Dumbbell_Lunges", 2, 10, 12, 90],
          ["Barbell_Curl", 2, 10, 12, 60],
        ],
      },
      {
        name: "Full Body C",
        exercises: [
          ["Leg_Press", 3, 8, 12, 120],
          ["Incline_Dumbbell_Press", 3, 8, 12, 120],
          ["Seated_Cable_Rows", 3, 10, 12, 90],
          ["Romanian_Deadlift", 3, 8, 10, 120],
          ["Triceps_Pushdown", 2, 10, 15, 60],
        ],
      },
    ],
    schedule: { 1: 0, 3: 1, 5: 2 },
  },
  {
    id: "strength-5x5",
    name: "Strength Basics (A/B)",
    level: "Beginner",
    daysPerWeek: 3,
    description: "Two alternating workouts built on compound lifts with 5 sets of 5. Add a little weight each session.",
    routines: [
      {
        name: "Strength A",
        exercises: [
          ["Barbell_Squat", 5, 5, null, 180, 2],
          ["Barbell_Bench_Press_-_Medium_Grip", 5, 5, null, 180, 2],
          ["Bent_Over_Barbell_Row", 5, 5, null, 180],
        ],
      },
      {
        name: "Strength B",
        exercises: [
          ["Barbell_Squat", 5, 5, null, 180, 2],
          ["Standing_Military_Press", 5, 5, null, 180, 1],
          ["Barbell_Deadlift", 1, 5, null, 180, 2],
        ],
      },
    ],
    schedule: { 1: 0, 3: 1, 5: 0 },
  },
];

export function templateToRoutineExercises(exercises: T[]): RoutineExercise[] {
  return exercises.map(([exerciseId, sets, reps, repsMax, rest, warmups = 0]) => ({
    id: uid("re_"),
    exerciseId,
    restSeconds: rest,
    supersetId: null,
    sets: [
      ...Array.from({ length: warmups }, () => ({ id: uid("s_"), type: "warmup" as const, reps: 8, repsMax: null })),
      ...Array.from({ length: sets }, () => ({
        id: uid("s_"),
        type: "normal" as const,
        reps: reps || null,
        repsMax,
        duration: reps === 0 ? 60 : null,
      })),
    ],
  }));
}

/** Installs a program as a new folder of routines. Optionally applies the suggested weekly schedule. */
export async function installProgram(t: ProgramTemplate, applySchedule: boolean) {
  const now = Date.now();
  const folderId = uid("f_");
  const order = (await db.folders.count()) || 0;
  await saveFolder({ id: folderId, name: t.name, order, createdAt: now, updatedAt: now });
  const routines: Routine[] = [];
  for (const [i, r] of t.routines.entries()) {
    routines.push(
      await saveRoutine({
        id: uid("r_"),
        name: r.name,
        notes: r.notes,
        folderId,
        order: i,
        exercises: templateToRoutineExercises(r.exercises),
        createdAt: now,
        updatedAt: now,
      }),
    );
  }
  if (applySchedule) {
    const s = await getSchedule();
    for (let d = 0 as Weekday; d <= 6; d = (d + 1) as Weekday) s[d] = t.schedule[d] !== undefined ? routines[t.schedule[d]!].id : null;
    await setSchedule(s);
  }
  return { folderId, routines };
}
