"use client";
import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Flame } from "lucide-react";
import { Card } from "@/components/ui/misc";
import { db } from "@/lib/db";
import { HABITS, habitStreak, toggleHabit } from "@/lib/habits";
import { dayOf, totals, type Targets } from "@/lib/nutrition";
import { haptic } from "@/lib/haptics";
import { useSettings, type HabitId } from "@/store/settings";
import { cn } from "@/lib/utils";

/** Habits that tick themselves from the food log on a day, given that day's food totals. */
export function autoTicks(t: { kcal: number; protein: number } | undefined, targets: Targets | null): HabitId[] {
  if (!t || !targets) return [];
  const out: HabitId[] = [];
  if (t.protein >= targets.protein) out.push("protein");
  if (t.kcal >= targets.kcal * 0.9 && t.kcal <= targets.kcal * 1.1) out.push("calories");
  return out;
}

export function HabitsCard({ targets }: { targets: Targets | null }) {
  const { habits, waterTargetL, stepTarget } = useSettings();
  const today = dayOf();
  const rows = useLiveQuery(() => db.habitDays.toArray(), []);
  const foods = useLiveQuery(() => db.foods.toArray(), []);
  const byDay = React.useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const r of rows ?? []) m.set(r.id, new Set(r.done));
    const foodDays = new Map<string, { kcal: number; protein: number; carbs: number; fat: number }[]>();
    for (const f of foods ?? []) foodDays.set(f.day, [...(foodDays.get(f.day) ?? []), f]);
    for (const [d, list] of foodDays) {
      const s = m.get(d) ?? new Set<string>();
      for (const h of autoTicks(totals(list), targets)) s.add(h);
      m.set(d, s);
    }
    return m;
  }, [rows, foods, targets]);
  if (!habits.length) return null;
  const done = byDay.get(today) ?? new Set();
  const auto = new Set(autoTicks(totals((foods ?? []).filter((f) => f.day === today)), targets));
  const stored = new Set(rows?.find((r) => r.id === today)?.done ?? []);
  const streak = habitStreak(byDay, habits, today);
  const detail = (h: HabitId) =>
    h === "water" ? `${waterTargetL} L` : h === "steps" ? `${stepTarget.toLocaleString()} steps`
    : h === "protein" ? (targets ? `${targets.protein} g${auto.has("protein") ? " · from your food log" : ""}` : "Set a target in Food")
    : targets ? `${Math.round(targets.kcal * 0.9).toLocaleString()}–${Math.round(targets.kcal * 1.1).toLocaleString()} kcal` : "Set a target in Food";
  return (
    <Card className="p-4" data-testid="habits-card">
      <div className="flex items-center justify-between">
        <div className="text-[15px] font-semibold">Daily habits</div>
        <div className="flex items-center gap-1 text-[13px] font-semibold text-warning" data-testid="habit-streak"><Flame className="h-4 w-4" /> {streak} day{streak === 1 ? "" : "s"}</div>
      </div>
      <div className="mt-3 space-y-2">
        {habits.map((h) => {
          const on = done.has(h);
          const isAuto = auto.has(h) && !stored.has(h);
          return (
            <button key={h} data-testid={`habit-${h}`} aria-pressed={on} disabled={isAuto}
              onClick={() => { haptic(); void toggleHabit(h, today); }}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors", on ? "bg-accent-soft" : "bg-surface-2")}>
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", on ? "border-accent bg-accent text-accent-foreground" : "border-border")}>{on && <Check className="h-4 w-4" strokeWidth={3} />}</span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{HABITS[h].name}</span><span className="block text-[12px] text-muted">{detail(h)}</span></span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 text-right"><Link href="/settings/#habits" className="text-[12px] font-semibold text-accent">Change habits</Link></div>
    </Card>
  );
}
