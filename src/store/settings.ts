import type { Effort } from "@/lib/calories";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DistanceUnit, LengthUnit, WeightUnit } from "@/lib/units";
import type { FontKey } from "@/lib/looks";

export type Theme = "dark" | "light" | "system";

export interface Settings {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  lengthUnit: LengthUnit;
  theme: Theme;
  defaultRestSeconds: number;
  weekStartsOn: 0 | 1;
  timerSound: boolean;
  restNotifications: boolean;
  healthShortcut: boolean;
  /** Calorie estimates on finished workouts, and how hard they usually are. */
  showCalories: boolean;
  calorieEffort: Effort;
  /** Coaching during a workout: a form cue per exercise, and what to aim for next time. */
  showCues: boolean;
  showSuggestions: boolean;
  vibration: boolean;
  keepAwake: boolean;
  autoBackup: boolean;
  /** Weight increments shown on +/- buttons */
  plateIncrementKg: number;
  /** Appearance: a look from src/lib/looks.ts, plus optional fine-tuning (null = the look's own). */
  look: string;
  accent: string | null;
  font: FontKey | null;
  headingFont: FontKey | null;
  radius: number | null;
  upperHeadings: boolean | null;
  outlineCards: boolean | null;
  /** Whether the first-run welcome and profile setup has been completed on this device. */
  onboarded: boolean;
  /** Food: a daily calorie target typed in (null = worked out from body details, goal and activity). */
  kcalTarget: number | null;
  nutritionGoal: Goal;
  activity: Activity;
  /** Protein target, grams per kg of body weight. */
  proteinPerKg: number;
  /** Daily habits that are switched on, and their targets. */
  habits: HabitId[];
  waterTargetL: number;
  stepTarget: number;
  /** Home: which cards show, in order. */
  homeCards: HomeCardId[];
  /** Exercise charted on the Home "lift" card (null = most logged). */
  favoriteLiftId: string | null;
  /** Day of the week the check-in is due (0 = Sunday). */
  checkInDay: number;
  /** Body map figure: follows the sex in body details ("auto"), or a fixed choice. */
  bodyFigure: "auto" | "male" | "female";
}

export type Goal = "lose" | "maintain" | "gain";
export type Activity = "low" | "light" | "moderate" | "high";
export type HabitId = "protein" | "water" | "steps" | "calories";
export type HomeCardId = "week" | "today" | "checkin" | "habits" | "food" | "lift" | "history";
export const HOME_CARDS: { id: HomeCardId; name: string }[] = [
  { id: "week", name: "This week" },
  { id: "today", name: "Today's plan" },
  { id: "checkin", name: "Weekly check-in" },
  { id: "habits", name: "Daily habits" },
  { id: "food", name: "Food today" },
  { id: "lift", name: "Favourite lift" },
  { id: "history", name: "History" },
];

export const DEFAULT_SETTINGS: Settings = {
  weightUnit: "kg",
  distanceUnit: "km",
  lengthUnit: "cm",
  theme: "dark",
  defaultRestSeconds: 90,
  weekStartsOn: 1,
  timerSound: true,
  restNotifications: false,
  healthShortcut: false,
  showCalories: true,
  calorieEffort: "moderate",
  showCues: true,
  showSuggestions: true,
  vibration: true,
  keepAwake: true,
  autoBackup: true,
  plateIncrementKg: 2.5,
  look: "original",
  accent: null,
  font: null,
  headingFont: null,
  radius: null,
  upperHeadings: null,
  outlineCards: null,
  onboarded: false,
  kcalTarget: null,
  nutritionGoal: "maintain",
  activity: "light",
  proteinPerKg: 1.8,
  habits: ["protein", "water", "steps"],
  waterTargetL: 3,
  stepTarget: 8000,
  homeCards: ["week", "today", "checkin", "habits", "food", "history"],
  favoriteLiftId: null,
  checkInDay: 0,
  bodyFigure: "auto",
};

interface SettingsState extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    { name: "repcraft-settings", version: 1 },
  ),
);

export function getSettingsSnapshot(): Settings {
  const s = useSettings.getState();
  const out = {} as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_SETTINGS)) out[k] = (s as unknown as Record<string, unknown>)[k];
  return out as unknown as Settings;
}
