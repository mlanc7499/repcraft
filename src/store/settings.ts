import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DistanceUnit, LengthUnit, WeightUnit } from "@/lib/units";

export type Theme = "dark" | "light" | "system";

export interface Settings {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  lengthUnit: LengthUnit;
  theme: Theme;
  defaultRestSeconds: number;
  weekStartsOn: 0 | 1;
  timerSound: boolean;
  vibration: boolean;
  keepAwake: boolean;
  autoBackup: boolean;
  /** Weight increments shown on +/- buttons */
  plateIncrementKg: number;
}

export const DEFAULT_SETTINGS: Settings = {
  weightUnit: "kg",
  distanceUnit: "km",
  lengthUnit: "cm",
  theme: "dark",
  defaultRestSeconds: 90,
  weekStartsOn: 1,
  timerSound: true,
  vibration: true,
  keepAwake: true,
  autoBackup: true,
  plateIncrementKg: 2.5,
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
