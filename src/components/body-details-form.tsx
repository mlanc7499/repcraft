"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { useSettings } from "@/store/settings";
import { CM_PER_IN, fromDisplayWeight, round, toDisplayWeight } from "@/lib/units";
import type { BodyDetails, Sex } from "@/lib/calories";

type SexChoice = Sex | "none";
const num = (s: string) => { const n = parseFloat(s.replace(",", ".")); return Number.isFinite(n) ? n : null; };

/** Weight, height, year of birth and sex, in the user's units. Everything is optional. */
export function BodyDetailsForm({ initial, onSave, saveLabel = "Save", secondary }: {
  initial: BodyDetails;
  onSave: (b: BodyDetails) => Promise<void> | void;
  saveLabel?: string;
  secondary?: React.ReactNode;
}) {
  const { weightUnit: wu, lengthUnit: lu, set } = useSettings();
  const [weight, setWeight] = React.useState(initial.weightKg ? String(toDisplayWeight(initial.weightKg, wu)) : "");
  const inches = initial.heightCm ? initial.heightCm / CM_PER_IN : null;
  const [cm, setCm] = React.useState(initial.heightCm ? String(round(initial.heightCm, 0)) : "");
  const [ft, setFt] = React.useState(inches ? String(Math.floor(Math.round(inches) / 12)) : "");
  const [inch, setInch] = React.useState(inches ? String(Math.round(inches) % 12) : "");
  const [year, setYear] = React.useState(initial.birthYear ? String(initial.birthYear) : "");
  const [sex, setSex] = React.useState<SexChoice>(initial.sex ?? "none");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const save = async () => {
    setError("");
    const w = num(weight);
    const weightKg = w ? fromDisplayWeight(w, wu) : null;
    if (weight.trim() && (!weightKg || weightKg < 25 || weightKg > 350)) return setError("That weight doesn't look right.");
    let heightCm: number | null = null;
    if (lu === "cm") { const c = num(cm); if (cm.trim()) heightCm = c; }
    else if (ft.trim() || inch.trim()) heightCm = ((num(ft) ?? 0) * 12 + (num(inch) ?? 0)) * CM_PER_IN;
    if (heightCm != null && (heightCm < 100 || heightCm > 250)) return setError("That height doesn't look right.");
    const y = num(year);
    const thisYear = new Date().getFullYear();
    if (year.trim() && (!y || y < thisYear - 110 || y > thisYear - 10)) return setError("Enter your year of birth, like 1995.");
    setBusy(true);
    try { await onSave({ weightKg, heightCm: heightCm ? round(heightCm, 1) : null, birthYear: y ? Math.round(y) : null, sex: sex === "none" ? null : sex }); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4" data-testid="body-form">
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Label htmlFor="body-weight">Body weight</Label>
          <Segmented className="w-28" value={wu} onChange={(v) => { const w = num(weight); if (w) setWeight(String(toDisplayWeight(fromDisplayWeight(w, wu), v))); set({ weightUnit: v }); }} options={[{ value: "kg", label: "kg" }, { value: "lbs", label: "lbs" }]} />
        </div>
        <Input id="body-weight" inputMode="decimal" placeholder={wu === "kg" ? "e.g. 80" : "e.g. 175"} value={weight} onChange={(e) => setWeight(e.target.value)} />
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Label htmlFor={lu === "cm" ? "body-height" : "body-height-ft"}>Height</Label>
          <Segmented className="w-28" value={lu} onChange={(v) => set({ lengthUnit: v })} options={[{ value: "cm", label: "cm" }, { value: "in", label: "ft" }]} />
        </div>
        {lu === "cm" ? (
          <Input id="body-height" inputMode="decimal" placeholder="e.g. 178" value={cm} onChange={(e) => setCm(e.target.value)} />
        ) : (
          <div className="flex gap-2">
            <div className="relative flex-1"><Input id="body-height-ft" aria-label="Height, feet" inputMode="numeric" placeholder="5" value={ft} onChange={(e) => setFt(e.target.value)} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">ft</span></div>
            <div className="relative flex-1"><Input aria-label="Height, inches" inputMode="numeric" placeholder="10" value={inch} onChange={(e) => setInch(e.target.value)} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">in</span></div>
          </div>
        )}
      </div>
      <div>
        <Label htmlFor="body-year">Year of birth</Label>
        <Input id="body-year" inputMode="numeric" placeholder="e.g. 1995" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} />
      </div>
      <div>
        <Label>Sex</Label>
        <Segmented value={sex} onChange={setSex} options={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "none", label: "Skip" }]} />
        <p className="mt-1.5 text-[12px] text-muted">Height, age and sex make the calorie estimate fit you. Weight alone works too.</p>
      </div>
      {error && <p className="text-[13px] text-danger" role="alert" data-testid="body-error">{error}</p>}
      <Button size="lg" className="w-full" disabled={busy} onClick={save} data-testid="body-save">{saveLabel}</Button>
      {secondary}
    </div>
  );
}
