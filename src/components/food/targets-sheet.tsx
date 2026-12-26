"use client";
import * as React from "react";
import Link from "next/link";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { ACTIVITY, GOALS, dailyTargets } from "@/lib/nutrition";
import type { BodyDetails } from "@/lib/calories";
import { useSettings, type Activity, type Goal } from "@/store/settings";

export function TargetsSheet({ open, onOpenChange, body }: { open: boolean; onOpenChange: (o: boolean) => void; body: BodyDetails | undefined }) {
  const s = useSettings();
  const [mode, setMode] = React.useState<"auto" | "custom">(s.kcalTarget ? "custom" : "auto");
  const [kcal, setKcal] = React.useState(s.kcalTarget ? String(s.kcalTarget) : "");
  const [goal, setGoal] = React.useState<Goal>(s.nutritionGoal);
  const [activity, setActivity] = React.useState<Activity>(s.activity);
  const [ppk, setPpk] = React.useState(String(s.proteinPerKg));
  React.useEffect(() => { if (open) { setMode(s.kcalTarget ? "custom" : "auto"); setKcal(s.kcalTarget ? String(s.kcalTarget) : ""); setGoal(s.nutritionGoal); setActivity(s.activity); setPpk(String(s.proteinPerKg)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const proteinPerKg = Math.min(3, Math.max(0.8, Number(ppk) || 1.8));
  const preview = body ? dailyTargets(body, { kcalTarget: mode === "custom" ? Number(kcal) || null : null, goal, activity, proteinPerKg }) : null;
  const missing = body && !(body.weightKg && body.heightCm && body.birthYear && body.sex);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Daily targets">
      <div className="space-y-4 p-4">
        <Segmented value={mode} onChange={(v) => setMode(v as "auto" | "custom")} options={[{ value: "auto", label: "From my body" }, { value: "custom", label: "My own number" }]} />
        {mode === "auto" ? (
          <>
            {missing && <div className="rounded-xl bg-warning/10 p-3 text-[13px]">Needs your weight, height, birth year and sex. <Link href="/profile" className="font-semibold text-accent">Add them in Profile → Body</Link>.</div>}
            <div><Label>Goal</Label><Segmented value={goal} onChange={(v) => setGoal(v as Goal)} options={(Object.keys(GOALS) as Goal[]).map((g) => ({ value: g, label: GOALS[g].label }))} /></div>
            <div>
              <Label htmlFor="activity">Activity</Label>
              <select id="activity" data-testid="activity" className="h-11 w-full rounded-xl border border-border bg-surface-2 px-3 text-[15px]" value={activity} onChange={(e) => setActivity(e.target.value as Activity)}>
                {(Object.keys(ACTIVITY) as Activity[]).map((a) => <option key={a} value={a}>{ACTIVITY[a].label}</option>)}
              </select>
            </div>
          </>
        ) : (
          <div><Label htmlFor="kcal-target">Calories per day</Label><Input id="kcal-target" data-testid="kcal-target" inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="e.g. 2400" /></div>
        )}
        <div><Label htmlFor="ppk">Protein, grams per kg of body weight</Label><Input id="ppk" inputMode="decimal" value={ppk} onChange={(e) => setPpk(e.target.value)} /></div>
        <div className="rounded-xl bg-surface-2 p-3 text-[13px]" data-testid="targets-preview">
          {preview ? <><span className="font-semibold">{preview.kcal.toLocaleString()} kcal</span> · {preview.protein} g protein · {preview.carbs} g carbs · {preview.fat} g fat</> : "Enter a number, or add your body details."}
        </div>
        <p className="text-[12px] leading-relaxed text-muted">A starting point, not a prescription. &quot;From my body&quot; uses the Mifflin-St Jeor equation times your activity level, then −20% to lose or +10% to gain. Fat is 25% of calories, carbs the rest. If your weight doesn&apos;t move the way you expect after 2–3 weeks, adjust by 100–200 kcal.</p>
        <Button className="w-full" data-testid="targets-save" onClick={() => {
          s.set({ kcalTarget: mode === "custom" ? (Number(kcal) >= 800 ? Math.round(Number(kcal)) : null) : null, nutritionGoal: goal, activity, proteinPerKg });
          onOpenChange(false);
        }}>Save</Button>
      </div>
    </Sheet>
  );
}
