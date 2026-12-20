"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useStore, type StoreApi } from "zustand";
import { db } from "./db";
import type { Exercise, Workout } from "./types";
import type { ExerciseLookup } from "./analytics";

export function useExercises() {
  const list = useLiveQuery(() => db.exercises.toArray(), []);
  return useMemo(() => {
    const map = new Map<string, Exercise>((list ?? []).map((e) => [e.id, e]));
    const lookup: ExerciseLookup = (id) => map.get(id);
    return { list: list ?? [], map, lookup, loading: list === undefined };
  }, [list]);
}

export function useWorkouts(): Workout[] | undefined {
  return useLiveQuery(() => db.workouts.orderBy("startedAt").reverse().toArray(), []);
}

export function useNow(intervalMs = 1000, active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs, active]);
  return now;
}

export function useBoundStore<S, T>(store: StoreApi<S>, selector: (s: S) => T): T {
  return useStore(store, selector);
}

const noopSubscribe = () => () => {};
/** true only on the client after hydration */
export function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
