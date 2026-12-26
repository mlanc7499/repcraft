"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { getBodyDetails } from "@/lib/repo";
import { dailyTargets, totals } from "@/lib/nutrition";
import { useSettings } from "@/store/settings";

export function useFoodDay(day: string) {
  const entries = useLiveQuery(() => db.foods.where("day").equals(day).sortBy("createdAt"), [day]);
  const body = useLiveQuery(() => getBodyDetails(), []);
  const { kcalTarget, nutritionGoal, activity, proteinPerKg } = useSettings();
  const targets = body ? dailyTargets(body, { kcalTarget, goal: nutritionGoal, activity, proteinPerKg }) : null;
  return { entries, total: totals(entries ?? []), targets, body, loading: entries === undefined || body === undefined };
}
