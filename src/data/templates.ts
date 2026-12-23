import { db } from "@/lib/db";
import { uid } from "@/lib/id";
import { getSchedule, saveFolder, saveRoutine, setSchedule } from "@/lib/repo";
import type { Routine, RoutineExercise, Weekday } from "@/lib/types";

/** A routine inside a template: exercise id, working sets, rep target (min-max), rest seconds. */
type T = [exerciseId: string, sets: number, reps: number, repsMax: number | null, rest: number, warmups?: number, superset?: string];

export interface ProgramTemplate {
  id: string;
  name: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  daysPerWeek: number;
  description: string;
  /** Exercise whose public-domain photo (free-exercise-db) is the cover. */
  cover: string;
  /** Who the program is based on, with links to their own pages. */
  credit?: { text: string; links: { label: string; url: string }[] };
  routines: { name: string; notes?: string; exercises: T[] }[];
  /** Suggested weekday -> routine index */
  schedule: Partial<Record<Weekday, number>>;
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  {
    id: "ppl",
    cover: "Barbell_Bench_Press_-_Medium_Grip",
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
    cover: "Barbell_Squat",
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
    cover: "Barbell_Deadlift",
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
    cover: "Standing_Military_Press",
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
  {
    id: "bro-split",
    cover: "Pullups",
    name: "Body-Part Split",
    level: "Intermediate",
    daysPerWeek: 5,
    description: "One muscle group a day, lots of volume for each. Good if you like long, focused sessions and can train five days a week.",
    routines: [
      { name: "Chest", exercises: [
        ["Barbell_Bench_Press_-_Medium_Grip", 4, 6, 10, 150, 2],
        ["Incline_Dumbbell_Press", 3, 8, 12, 120],
        ["Dips_-_Chest_Version", 3, 8, 12, 90],
        ["Cable_Crossover", 3, 12, 15, 60],
        ["Dumbbell_Flyes", 2, 12, 15, 60],
      ] },
      { name: "Back", exercises: [
        ["Barbell_Deadlift", 3, 5, 8, 180, 2],
        ["Pullups", 3, 6, 10, 120],
        ["Bent_Over_Barbell_Row", 3, 8, 10, 120],
        ["Seated_Cable_Rows", 3, 10, 12, 90],
        ["Wide-Grip_Lat_Pulldown", 3, 10, 12, 90],
      ] },
      { name: "Shoulders", exercises: [
        ["Seated_Dumbbell_Press", 4, 6, 10, 120, 1],
        ["Side_Lateral_Raise", 4, 12, 15, 60],
        ["Reverse_Flyes", 3, 12, 15, 60],
        ["Face_Pull", 3, 12, 15, 60],
        ["Dumbbell_Shrug", 3, 10, 15, 60],
      ] },
      { name: "Legs", exercises: [
        ["Barbell_Squat", 4, 6, 10, 180, 2],
        ["Romanian_Deadlift", 3, 8, 10, 150],
        ["Leg_Press", 3, 10, 15, 120],
        ["Lying_Leg_Curls", 3, 10, 15, 60],
        ["Leg_Extensions", 3, 12, 15, 60],
        ["Standing_Calf_Raises", 4, 10, 15, 60],
      ] },
      { name: "Arms", exercises: [
        ["Close-Grip_Barbell_Bench_Press", 3, 6, 10, 120],
        ["Barbell_Curl", 3, 8, 12, 90],
        ["Lying_Triceps_Press", 3, 10, 12, 60],
        ["Hammer_Curls", 3, 10, 12, 60],
        ["Triceps_Pushdown", 3, 12, 15, 60],
        ["Incline_Dumbbell_Curl", 2, 12, 15, 60],
      ] },
    ],
    schedule: { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 },
  },
  {
    id: "glutes-legs",
    cover: "Barbell_Hip_Thrust",
    name: "Glutes & Legs Focus",
    level: "Beginner",
    daysPerWeek: 4,
    description: "Two lower-body days built around hip thrusts, squats and hinges, plus two lighter upper-body days to keep things balanced.",
    routines: [
      { name: "Lower A (Glutes)", notes: "Pause for a second at the top of each hip thrust.", exercises: [
        ["Barbell_Hip_Thrust", 4, 8, 12, 120, 2],
        ["Romanian_Deadlift", 3, 8, 10, 120],
        ["Split_Squat_with_Dumbbells", 3, 10, 12, 90],
        ["One-Legged_Cable_Kickback", 3, 12, 15, 60],
        ["Thigh_Abductor", 3, 15, 20, 60],
      ] },
      { name: "Upper A", exercises: [
        ["Dumbbell_Bench_Press", 3, 8, 12, 90],
        ["Wide-Grip_Lat_Pulldown", 3, 10, 12, 90],
        ["Dumbbell_Shoulder_Press", 3, 8, 12, 90],
        ["Seated_Cable_Rows", 3, 10, 12, 90],
        ["Plank", 3, 0, null, 60],
      ] },
      { name: "Lower B (Legs)", exercises: [
        ["Barbell_Squat", 4, 6, 10, 150, 2],
        ["Barbell_Glute_Bridge", 3, 10, 12, 90],
        ["Dumbbell_Lunges", 3, 10, 12, 90],
        ["Lying_Leg_Curls", 3, 10, 15, 60],
        ["Standing_Calf_Raises", 3, 12, 15, 60],
      ] },
      { name: "Upper B", exercises: [
        ["One-Arm_Dumbbell_Row", 3, 10, 12, 90],
        ["Incline_Dumbbell_Press", 3, 8, 12, 90],
        ["Side_Lateral_Raise", 3, 12, 15, 60],
        ["Face_Pull", 3, 12, 15, 60],
        ["Hanging_Leg_Raise", 3, 10, 15, 60],
      ] },
    ],
    schedule: { 1: 0, 2: 1, 4: 2, 5: 3 },
  },
  {
    id: "dumbbell-only",
    cover: "Hammer_Curls",
    name: "Dumbbells Only",
    level: "Beginner",
    daysPerWeek: 3,
    description: "Full-body training with nothing but a pair of dumbbells and a bench. Works at home or in a busy gym.",
    routines: [
      { name: "Dumbbell A", exercises: [
        ["Goblet_Squat", 3, 10, 12, 90],
        ["Dumbbell_Bench_Press", 3, 8, 12, 90],
        ["One-Arm_Dumbbell_Row", 3, 10, 12, 90],
        ["Dumbbell_Shoulder_Press", 3, 8, 12, 90],
        ["Hammer_Curls", 2, 10, 15, 60],
      ] },
      { name: "Dumbbell B", exercises: [
        ["Stiff-Legged_Dumbbell_Deadlift", 3, 8, 12, 90],
        ["Incline_Dumbbell_Press", 3, 8, 12, 90],
        ["Bent_Over_Two-Dumbbell_Row", 3, 10, 12, 90],
        ["Dumbbell_Lunges", 3, 10, 12, 90],
        ["Standing_Dumbbell_Triceps_Extension", 2, 10, 15, 60],
      ] },
      { name: "Dumbbell C", exercises: [
        ["Split_Squat_with_Dumbbells", 3, 10, 12, 90],
        ["Dumbbell_Flyes", 3, 10, 15, 60],
        ["Reverse_Flyes", 3, 12, 15, 60],
        ["Side_Lateral_Raise", 3, 12, 15, 60],
        ["Dumbbell_Step_Ups", 2, 10, 12, 60],
      ] },
    ],
    schedule: { 1: 0, 3: 1, 5: 2 },
  },
  {
    id: "starter-2day",
    cover: "Leg_Press",
    name: "First Month: 2-Day Starter",
    level: "Beginner",
    daysPerWeek: 2,
    description: "Mostly machines, so the movements are easy to learn. Two sessions a week, about 45 minutes each. A gentle place to start.",
    routines: [
      { name: "Starter A", notes: "Pick a weight you could lift 2–3 more times than the target.", exercises: [
        ["Leg_Press", 3, 10, 12, 90],
        ["Machine_Bench_Press", 3, 10, 12, 90],
        ["Wide-Grip_Lat_Pulldown", 3, 10, 12, 90],
        ["Lying_Leg_Curls", 2, 10, 15, 60],
        ["Plank", 2, 0, null, 60],
      ] },
      { name: "Starter B", exercises: [
        ["Goblet_Squat", 3, 10, 12, 90],
        ["Machine_Shoulder_Military_Press", 3, 10, 12, 90],
        ["Seated_Cable_Rows", 3, 10, 12, 90],
        ["Leg_Extensions", 2, 12, 15, 60],
        ["Crunches", 2, 12, 20, 60],
      ] },
    ],
    schedule: { 2: 0, 5: 1 },
  },
  {
    id: "eubank-perkfit",
    cover: "Wide-Grip_Lat_Pulldown",
    name: "4-Day Pull / Push / Legs / Upper",
    level: "Intermediate",
    daysPerWeek: 4,
    description: "Four sessions a week: pull, push, legs, then an upper day with a curl and pushdown superset. Machine- and cable-friendly.",
    credit: {
      text: "Adapted from free workouts shared by Alex Eubank and Perkfit. Not affiliated with or endorsed by them.",
      links: [
        { label: "Alex Eubank on Instagram", url: "https://www.instagram.com/alex_eubank15/" },
        { label: "Perkfit on Instagram", url: "https://www.instagram.com/perkfitt/" },
      ],
    },
    routines: [
      { name: "Day 1, Pull", notes: "Warm up with 2 dead hangs from a pull-up bar, as long as you can hold.", exercises: [
        ["Wide-Grip_Lat_Pulldown", 3, 6, 10, 120],
        ["Dumbbell_Incline_Row", 3, 8, 10, 120],
        ["Band_Assisted_Pull-Up", 3, 4, 6, 90],
        ["Incline_Dumbbell_Curl", 3, 10, 15, 90],
        ["Seated_One-arm_Cable_Pulley_Rows", 3, 8, 10, 45],
        ["Cable_Crunch", 3, 10, 20, 60],
        ["EZ-Bar_Curl", 3, 21, null, 50],
      ] },
      { name: "Day 2, Push", notes: "Warm up with 2 dead hangs. Finish on the stair machine.", exercises: [
        ["Incline_Dumbbell_Press", 3, 6, 8, 120],
        ["Leverage_Chest_Press", 3, 8, 10, 120],
        ["Dumbbell_Shoulder_Press", 2, 8, 10, 120],
        ["Side_Lateral_Raise", 3, 10, 15, 90],
        ["Cable_Rope_Overhead_Triceps_Extension", 3, 10, 14, 90],
        ["Triceps_Pushdown", 3, 10, 15, 90],
        ["EZ-Bar_Curl", 3, 15, 17, 50],
      ] },
      { name: "Day 3, Legs", notes: "Warm up with 2 dead hangs.", exercises: [
        ["Seated_Leg_Curl", 3, 12, 15, 90],
        ["Leg_Extensions", 3, 12, 15, 90],
        ["Leg_Press", 3, 6, 10, 150],
        ["Romanian_Deadlift", 3, 8, 10, 150],
      ] },
      { name: "Day 4, Upper", notes: "Warm up with 2 dead hangs. Superset the cable curl and pushdown. Finish on the stair machine.", exercises: [
        ["Dips_-_Triceps_Version", 3, 6, null, 80],
        ["Smith_Machine_Incline_Bench_Press", 3, 6, 10, 120],
        ["Wide-Grip_Lat_Pulldown", 3, 8, 10, 120],
        ["Butterfly", 3, 10, 15, 90],
        ["Side_Lateral_Raise", 3, 10, 12, 90],
        ["Standing_Biceps_Cable_Curl", 3, 12, 15, 90, 0, "a"],
        ["Triceps_Pushdown", 3, 12, 15, 90, 0, "a"],
      ] },
    ],
    schedule: { 1: 0, 2: 1, 4: 2, 5: 3 },
  },
];

export function templateToRoutineExercises(exercises: T[]): RoutineExercise[] {
  const groups = new Map<string, string>(); // template superset letter -> id for this copy
  return exercises.map(([exerciseId, sets, reps, repsMax, rest, warmups = 0, superset]) => ({
    id: uid("re_"),
    exerciseId,
    restSeconds: rest,
    supersetId: superset ? (groups.get(superset) ?? groups.set(superset, uid("ss_")).get(superset)!) : null,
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

/** Adds one routine from a program to the user's routines (not in a folder). */
export async function addTemplateRoutine(t: ProgramTemplate, index: number) {
  const r = t.routines[index];
  const now = Date.now();
  const order = await db.routines.filter((x) => !x.folderId).count();
  return saveRoutine({ id: uid("r_"), name: r.name, notes: r.notes, folderId: null, order, exercises: templateToRoutineExercises(r.exercises), createdAt: now, updatedAt: now });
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
