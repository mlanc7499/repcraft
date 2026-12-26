"use client";
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, Plus, Target, Utensils } from "lucide-react";
import { toast } from "sonner";
import { PageBody, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card, Chip, SectionTitle } from "@/components/ui/misc";
import { MacroSummary } from "@/components/food/macro-summary";
import { AiChat } from "@/components/food/ai-chat";
import { FoodForm, type FoodDraft } from "@/components/food/food-form";
import { TargetsSheet } from "@/components/food/targets-sheet";
import { useFoodDay } from "@/components/food/use-food";
import { db } from "@/lib/db";
import { uid } from "@/lib/id";
import { MEALS, dayOf, mealForTime, recentFoods, shiftDay, totals } from "@/lib/nutrition";
import type { FoodEntry, MealSlot } from "@/lib/types";

const blank = (meal: MealSlot): FoodDraft => ({ name: "", portion: "", kcal: 0, protein: 0, carbs: 0, fat: 0, meal });

async function addFood(day: string, d: FoodDraft, source: FoodEntry["source"]) {
  const now = Date.now();
  const e: FoodEntry = { id: uid("f_"), day, meal: d.meal, name: d.name, portion: d.portion || undefined, kcal: Math.round(d.kcal), protein: d.protein, carbs: d.carbs, fat: d.fat, source, createdAt: now, updatedAt: now };
  await db.foods.put(e);
  return e;
}

function dayLabel(day: string) {
  const today = dayOf();
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function FoodPage() {
  const [day, setDay] = React.useState(() => dayOf());
  const { entries, total, targets, body } = useFoodDay(day);
  const recentAll = useLiveQuery(() => db.foods.orderBy("updatedAt").reverse().limit(200).toArray(), []);
  const recent = React.useMemo(() => recentFoods(recentAll ?? [], 8), [recentAll]);
  const [meal, setMeal] = React.useState<MealSlot>(() => mealForTime());
  const [form, setForm] = React.useState<{ title: string; initial: FoodDraft; edit?: FoodEntry } | null>(null);
  const [targetsOpen, setTargetsOpen] = React.useState(false);
  const isToday = day === dayOf();

  const undoable = (e: FoodEntry[], msg: string) => toast.success(msg, { action: { label: "Undo", onClick: () => void db.foods.bulkDelete(e.map((x) => x.id)) } });

  return (
    <>
      <PageHeader title="Food" large right={<Button variant="ghost" size="sm" onClick={() => setTargetsOpen(true)} data-testid="open-targets"><Target className="h-4 w-4" /> Targets</Button>} />
      <PageBody>
        <div className="mb-2 flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft className="h-5 w-5" /></Button>
          <div className="text-[15px] font-semibold" data-testid="food-day">{dayLabel(day)}</div>
          <Button variant="ghost" size="icon" aria-label="Next day" disabled={isToday} onClick={() => setDay(shiftDay(day, 1))}><ChevronRight className="h-5 w-5" /></Button>
        </div>
        <Card className="p-4">
          <MacroSummary total={total} targets={targets} />
          {!targets && body && (
            <button className="mt-3 w-full rounded-xl bg-accent-soft px-3 py-2 text-left text-[13px] font-semibold text-accent" onClick={() => setTargetsOpen(true)} data-testid="set-targets">Set a daily target →</button>
          )}
        </Card>

        <SectionTitle>Log a meal</SectionTitle>
        <Card className="p-4"><AiChat meal={meal} onMeal={setMeal} onLog={async (items, m) => {
          const added = await Promise.all(items.map((i) => addFood(day, { ...i, meal: m }, "ai")));
          undoable(added, `Logged ${totals(items).kcal} kcal to ${MEALS.find((x) => x.id === m)!.name.toLowerCase()}`);
        }} /></Card>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setForm({ title: "Add food", initial: blank(meal) })} data-testid="add-manual"><Plus className="h-4 w-4" /> Add by hand</Button>
          {recent.map((r) => (
            <Chip key={r.id} data-testid="recent-food" onClick={async () => { const e = await addFood(day, { ...r, meal }, r.source); undoable([e], `Added ${r.name}`); }}>
              + {r.name} <span className="text-muted tabular">{r.kcal}</span>
            </Chip>
          ))}
        </div>

        {MEALS.map((m) => {
          const list = (entries ?? []).filter((e) => e.meal === m.id);
          const t = totals(list);
          return (
            <section key={m.id} data-testid={`meal-${m.id}`}>
              <SectionTitle action={list.length ? <span className="text-[13px] text-muted tabular">{t.kcal} kcal</span> : undefined}>{m.name}</SectionTitle>
              <Card>
                {list.length === 0 ? (
                  <button className="flex w-full items-center gap-2 px-4 py-3 text-[14px] text-muted" onClick={() => setForm({ title: `Add to ${m.name.toLowerCase()}`, initial: blank(m.id) })}><Utensils className="h-4 w-4" /> Nothing yet</button>
                ) : list.map((e) => (
                  <button key={e.id} className="flex w-full items-center gap-3 border-b border-border px-4 py-2.5 text-left last:border-b-0" data-testid="food-entry"
                    onClick={() => setForm({ title: "Edit food", initial: { name: e.name, portion: e.portion, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, meal: e.meal }, edit: e })}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px]">{e.name}</div>
                      <div className="truncate text-[12px] text-muted">{[e.portion, `P ${Math.round(e.protein)} · C ${Math.round(e.carbs)} · F ${Math.round(e.fat)}`].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div className="text-[15px] font-semibold tabular">{e.kcal}</div>
                  </button>
                ))}
              </Card>
            </section>
          );
        })}
        <p className="mt-6 text-center text-[12px] text-muted">Your food log is stored on this device and syncs only if you sign in to an account.</p>
      </PageBody>

      {form && (
        <FoodForm open onOpenChange={(o) => !o && setForm(null)} title={form.title} initial={form.initial}
          onDelete={form.edit ? async () => { const e = form.edit!; await db.foods.delete(e.id); setForm(null); toast.success(`Deleted ${e.name}`, { action: { label: "Undo", onClick: () => void db.foods.put(e) } }); } : undefined}
          onSave={async (d) => {
            if (form.edit) await db.foods.update(form.edit.id, { ...d, kcal: Math.round(d.kcal), portion: d.portion || undefined, updatedAt: Date.now() });
            else await addFood(day, d, "manual");
            setForm(null);
          }} />
      )}
      <TargetsSheet open={targetsOpen} onOpenChange={setTargetsOpen} body={body} />
    </>
  );
}
