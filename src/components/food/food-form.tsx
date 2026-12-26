"use client";
import * as React from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { MEALS } from "@/lib/nutrition";
import type { FoodEntry, MealSlot } from "@/lib/types";

export type FoodDraft = Pick<FoodEntry, "name" | "portion" | "kcal" | "protein" | "carbs" | "fat" | "meal">;

const n = (v: string) => { const x = Number(v.replace(",", ".")); return Number.isFinite(x) && x >= 0 ? x : 0; };

/** Add or edit one food by hand. Calories fill in from the macros when left empty. */
export function FoodForm({ open, onOpenChange, initial, title, onSave, onDelete }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial: FoodDraft; title: string;
  onSave: (d: FoodDraft) => void; onDelete?: () => void;
}) {
  const [d, setD] = React.useState(() => ({ ...initial, kcalS: initial.kcal ? String(initial.kcal) : "", pS: initial.protein ? String(initial.protein) : "", cS: initial.carbs ? String(initial.carbs) : "", fS: initial.fat ? String(initial.fat) : "" }));
  React.useEffect(() => { if (open) setD({ ...initial, kcalS: initial.kcal ? String(initial.kcal) : "", pS: initial.protein ? String(initial.protein) : "", cS: initial.carbs ? String(initial.carbs) : "", fS: initial.fat ? String(initial.fat) : "" }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const fromMacros = Math.round(n(d.pS) * 4 + n(d.cS) * 4 + n(d.fS) * 9);
  const kcal = d.kcalS.trim() ? Math.round(n(d.kcalS)) : fromMacros;
  const ok = d.name.trim() && kcal > 0;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title}>
      <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (!ok) return; onSave({ name: d.name.trim(), portion: d.portion?.trim() || undefined, meal: d.meal, kcal, protein: n(d.pS), carbs: n(d.cS), fat: n(d.fS) }); }}>
        <Segmented value={d.meal} onChange={(m) => setD({ ...d, meal: m as MealSlot })} options={MEALS.map((m) => ({ value: m.id, label: m.name }))} />
        <div><Label htmlFor="food-name">Food</Label><Input id="food-name" data-testid="food-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="e.g. Greek yogurt" autoFocus /></div>
        <div><Label htmlFor="food-portion">Portion (optional)</Label><Input id="food-portion" value={d.portion ?? ""} onChange={(e) => setD({ ...d, portion: e.target.value })} placeholder="e.g. 200 g" /></div>
        <div className="grid grid-cols-4 gap-2">
          <div><Label htmlFor="food-kcal">kcal</Label><Input id="food-kcal" data-testid="food-kcal" inputMode="numeric" value={d.kcalS} placeholder={fromMacros ? String(fromMacros) : ""} onChange={(e) => setD({ ...d, kcalS: e.target.value })} /></div>
          <div><Label htmlFor="food-p">Protein g</Label><Input id="food-p" data-testid="food-protein" inputMode="decimal" value={d.pS} onChange={(e) => setD({ ...d, pS: e.target.value })} /></div>
          <div><Label htmlFor="food-c">Carbs g</Label><Input id="food-c" inputMode="decimal" value={d.cS} onChange={(e) => setD({ ...d, cS: e.target.value })} /></div>
          <div><Label htmlFor="food-f">Fat g</Label><Input id="food-f" inputMode="decimal" value={d.fS} onChange={(e) => setD({ ...d, fS: e.target.value })} /></div>
        </div>
        {!d.kcalS.trim() && fromMacros > 0 && <div className="text-[12px] text-muted">Calories worked out from the macros (4/4/9 kcal per gram).</div>}
        <div className="flex gap-2 pt-1">
          {onDelete && <Button type="button" variant="destructive" onClick={onDelete} data-testid="food-delete">Delete</Button>}
          <Button type="submit" className="flex-1" disabled={!ok} data-testid="food-save">Save</Button>
        </div>
      </form>
    </Sheet>
  );
}
