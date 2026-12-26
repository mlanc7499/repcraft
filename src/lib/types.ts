// Core domain types. All weights are stored in kilograms, distances in meters,
// durations in seconds and timestamps as epoch milliseconds.

export type ExerciseType =
  | "weight_reps"
  | "reps_only"
  | "weighted_bodyweight"
  | "assisted_bodyweight"
  | "duration"
  | "weight_duration"
  | "distance_duration"
  | "weight_distance"
  | "floors_duration";

export const EXERCISE_TYPES: { value: ExerciseType; label: string }[] = [
  { value: "weight_reps", label: "Weight & Reps" },
  { value: "reps_only", label: "Bodyweight Reps" },
  { value: "weighted_bodyweight", label: "Weighted Bodyweight" },
  { value: "assisted_bodyweight", label: "Assisted Bodyweight" },
  { value: "duration", label: "Duration" },
  { value: "weight_duration", label: "Weight & Duration" },
  { value: "distance_duration", label: "Distance & Duration" },
  { value: "weight_distance", label: "Weight & Distance" },
  { value: "floors_duration", label: "Floors & Time" },
];

export interface Exercise {
  id: string;
  name: string;
  aliases?: string[];
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  type: ExerciseType;
  category?: string;
  mechanic?: string | null;
  level?: string;
  instructions: string[];
  images: string[];
  popular?: boolean;
  custom?: boolean;
  archived?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export type SetType = "normal" | "warmup" | "drop" | "failure";

export interface WorkoutSet {
  id: string;
  type: SetType;
  weight?: number | null; // kg
  reps?: number | null;
  duration?: number | null; // seconds
  distance?: number | null; // meters
  floors?: number | null; // stair climber floors
  rpe?: number | null;
  completed: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  notes?: string;
  supersetId?: string | null;
  restSeconds?: number | null; // null = use default
  sets: WorkoutSet[];
}

/** Where a workout happened. Coordinates are optional (a typed-in name works on its own). */
export interface WorkoutLocation {
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export interface Workout {
  id: string;
  name: string;
  notes?: string;
  startedAt: number;
  endedAt: number;
  exercises: WorkoutExercise[];
  exerciseIds: string[]; // denormalized for indexed lookups
  routineId?: string | null;
  location?: WorkoutLocation | null;
  source?: "app" | "import-hevy" | "import-csv" | "import-json";
  createdAt: number;
  updatedAt: number;
}

export interface RoutineSet {
  id: string;
  type: SetType;
  weight?: number | null;
  reps?: number | null;
  repsMax?: number | null; // rep range upper bound
  duration?: number | null;
  distance?: number | null;
  floors?: number | null;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  notes?: string;
  supersetId?: string | null;
  restSeconds?: number | null;
  sets: RoutineSet[];
}

export interface Routine {
  id: string;
  name: string;
  notes?: string;
  folderId?: string | null;
  order: number;
  exercises: RoutineExercise[];
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  name: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type MeasurementType =
  | "bodyweight"
  | "bodyfat"
  | "neck"
  | "shoulders"
  | "chest"
  | "waist"
  | "hips"
  | "left_bicep"
  | "right_bicep"
  | "left_forearm"
  | "right_forearm"
  | "left_thigh"
  | "right_thigh"
  | "left_calf"
  | "right_calf";

export interface Measurement {
  id: string;
  type: MeasurementType;
  date: number;
  value: number; // kg for bodyweight, % for bodyfat, cm for lengths
  createdAt: number;
  updatedAt: number;
}

export interface ProgressPhoto {
  id: string;
  date: number;
  blob: Blob;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

/** One thing eaten. kcal and grams are as logged (an AI estimate the person accepted, or their own numbers). */
export interface FoodEntry {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  meal: MealSlot;
  name: string;
  portion?: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  source: "ai" | "manual";
  createdAt: number;
  updatedAt: number;
}

/** A weekly check-in: weight plus up to three progress photos (stored in the photos table). */
export interface CheckIn {
  id: string;
  date: number;
  weightKg?: number | null;
  photoIds: string[];
  note?: string;
  createdAt: number;
  updatedAt: number;
}

/** Which habits were ticked off on a day. id is the day (YYYY-MM-DD). */
export interface HabitDay {
  id: string;
  done: string[];
  createdAt: number;
  updatedAt: number;
}

export interface LocalBackup {
  id: string;
  createdAt: number;
  reason: "auto" | "pre-import" | "pre-relink" | "manual";
  json: string;
  sizeBytes: number;
}

export interface KV {
  key: string;
  value: unknown;
}

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
export type WeeklySchedule = Partial<Record<Weekday, string | null>>; // routineId per weekday
