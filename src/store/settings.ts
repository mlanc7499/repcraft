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
}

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
