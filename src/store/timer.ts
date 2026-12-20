/**
 * Rest timer. Stores an absolute end timestamp (not a countdown), so it stays correct
 * across reloads, background tabs and a locked phone.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface TimerState {
  endsAt: number | null;
  total: number;
  label: string;
  start: (seconds: number, label?: string, now?: number) => void;
  adjust: (deltaSeconds: number, now?: number) => void;
  skip: () => void;
}

export const useRestTimer = create<TimerState>()(
  persist(
    (set, get) => ({
      endsAt: null,
      total: 0,
      label: "",
      start: (seconds, label = "", now = Date.now()) => {
        if (seconds <= 0) return set({ endsAt: null, total: 0, label: "" });
        set({ endsAt: now + seconds * 1000, total: seconds, label });
      },
      adjust: (delta, now = Date.now()) => {
        const { endsAt, total } = get();
        if (!endsAt) return;
        const next = endsAt + delta * 1000;
        if (next <= now) return set({ endsAt: null, total: 0 });
        set({ endsAt: next, total: Math.max(1, total + delta) });
      },
      skip: () => set({ endsAt: null, total: 0, label: "" }),
    }),
    { name: "repcraft-rest-timer" },
  ),
);

export function remainingSeconds(endsAt: number | null, now = Date.now()) {
  if (!endsAt) return 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
