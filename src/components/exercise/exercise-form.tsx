"use client";
import * as React from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Chip } from "@/components/ui/misc";
import { EQUIPMENT, MUSCLES } from "@/lib/constants";
import { createCustomExercise, updateExercise } from "@/lib/repo";
import { EXERCISE_TYPES, type Exercise, type ExerciseType } from "@/lib/types";

export function ExerciseFormSheet({ open, onOpenChange, initial, onSaved, defaultName }: {
  open: boolean; onOpenChange: (v: boolean) => void; initial?: Exercise | null; onSaved?: (ex: Exercise) => void; defaultName?: string;
}) {
  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<ExerciseType>("weight_reps");
  const [primary, setPrimary] = React.useState("Chest");
  const [secondary, setSecondary] = React.useState<string[]>([]);
  const [equipment, setEquipment] = React.useState("Barbell");
  const [instructions, setInstructions] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? defaultName ?? "");
    setType(initial?.type ?? "weight_reps");
    setPrimary(initial?.primaryMuscle ?? "Chest");
    setSecondary(initial?.secondaryMuscles ?? []);
    setEquipment(initial?.equipment ?? "Barbell");
    setInstructions((initial?.instructions ?? []).join("\n"));
  }, [open, initial, defaultName]);

  const save = async () => {
    if (!name.trim()) return toast.error("Give the exercise a name");
    const data = {
      name: name.trim(), type, primaryMuscle: primary, secondaryMuscles: secondary.filter((m) => m !== primary), equipment,
      instructions: instructions.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    if (initial) {
      await updateExercise(initial.id, data);
      onSaved?.({ ...initial, ...data });
      toast.success("Exercise updated");
    } else {
      const ex = await createCustomExercise({ ...data, images: [] });
      onSaved?.(ex);
      toast.success("Custom exercise created");
    }
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={initial ? "Edit Exercise" : "Create Exercise"} full
      headerRight={<Button size="sm" onClick={save} data-testid="save-exercise">Save</Button>}>
      <div className="space-y-4 px-4 pb-8 pt-2">
        <div><Label htmlFor="ex-name">Exercise name</Label><Input id="ex-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Landmine Press" autoFocus /></div>
        <div><Label htmlFor="ex-type">Exercise type</Label>
          <Select id="ex-type" value={type} onChange={(e) => setType(e.target.value as ExerciseType)}>
            {EXERCISE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
        </div>
        <div><Label htmlFor="ex-eq">Equipment</Label>
          <Select id="ex-eq" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
            {EQUIPMENT.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </div>
        <div><Label htmlFor="ex-primary">Primary muscle group</Label>
          <Select id="ex-primary" value={primary} onChange={(e) => setPrimary(e.target.value)}>
            {MUSCLES.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </div>
        <div><Label>Secondary muscles</Label>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.filter((m) => m !== primary).map((m) => (
              <Chip key={m} type="button" active={secondary.includes(m)} onClick={() => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))}>{m}</Chip>
            ))}
          </div>
        </div>
        <div><Label htmlFor="ex-ins">Instructions (one step per line)</Label><Textarea id="ex-ins" rows={5} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></div>
      </div>
    </Sheet>
  );
}
