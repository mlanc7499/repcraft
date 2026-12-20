import type { MeasurementType, SetType } from "./types";

export const MUSCLES = [
  "Abdominals", "Abductors", "Adductors", "Biceps", "Calves", "Chest", "Forearms", "Glutes", "Hamstrings",
  "Lats", "Lower Back", "Neck", "Quadriceps", "Shoulders", "Traps", "Triceps", "Upper Back", "Cardio", "Full Body", "Other",
];
export const EQUIPMENT = [
  "None", "Barbell", "Dumbbell", "Kettlebell", "Machine", "Cable", "EZ Bar", "Band", "Plate", "Medicine Ball",
  "Exercise Ball", "Foam Roller", "Suspension", "Other",
];
export const SET_TYPE_META: Record<SetType, { short: string; label: string; className: string; description: string }> = {
  normal: { short: "", label: "Normal Set", className: "text-foreground", description: "A regular working set." },
  warmup: { short: "W", label: "Warm-up Set", className: "text-warning", description: "Excluded from personal records." },
  drop: { short: "D", label: "Drop Set", className: "text-drop", description: "Reduced weight right after the previous set." },
  failure: { short: "F", label: "Failure Set", className: "text-danger", description: "Taken to muscular failure." },
};
export const MEASUREMENTS: { type: MeasurementType; label: string; kind: "weight" | "percent" | "length" }[] = [
  { type: "bodyweight", label: "Body Weight", kind: "weight" },
  { type: "bodyfat", label: "Body Fat", kind: "percent" },
  { type: "neck", label: "Neck", kind: "length" },
  { type: "shoulders", label: "Shoulders", kind: "length" },
  { type: "chest", label: "Chest", kind: "length" },
  { type: "waist", label: "Waist", kind: "length" },
  { type: "hips", label: "Hips", kind: "length" },
  { type: "left_bicep", label: "Left Bicep", kind: "length" },
  { type: "right_bicep", label: "Right Bicep", kind: "length" },
  { type: "left_forearm", label: "Left Forearm", kind: "length" },
  { type: "right_forearm", label: "Right Forearm", kind: "length" },
  { type: "left_thigh", label: "Left Thigh", kind: "length" },
  { type: "right_thigh", label: "Right Thigh", kind: "length" },
  { type: "left_calf", label: "Left Calf", kind: "length" },
  { type: "right_calf", label: "Right Calf", kind: "length" },
];
export const REST_PRESETS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
export const SUPERSET_COLORS = ["#4d7cff", "#f5b524", "#30c46c", "#ff5c8a", "#b07cf0", "#22c3d6"];
