"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Segmented } from "@/components/ui/misc";
import { ExerciseFilters, ExerciseRow, searchExercises, useIncremental } from "@/components/exercise/exercise-picker";
import { ExerciseFormSheet } from "@/components/exercise/exercise-form";
import { useExercises } from "@/lib/hooks";

export default function ExercisesPage() {
  const router = useRouter();
  const { list } = useExercises();
  const [q, setQ] = React.useState("");
  const [muscle, setMuscle] = React.useState("");
  const [equipment, setEquipment] = React.useState("");
  const [type, setType] = React.useState("");
  const [tab, setTab] = React.useState<"all" | "custom">("all");
  const [creating, setCreating] = React.useState(false);
  const filtered = React.useMemo(() => searchExercises(tab === "custom" ? list.filter((e) => e.custom) : list, q, muscle, equipment, type), [list, q, muscle, equipment, type, tab]);
  const { visible, sentinel } = useIncremental(filtered);
  return (
    <>
      <PageHeader title="Exercises" back right={<button className="px-2 text-[15px] font-semibold text-accent" onClick={() => setCreating(true)} data-testid="create-exercise">Create</button>} />
      <PageBody className="px-0">
        <div className="sticky top-[calc(env(safe-area-inset-top)+48px)] z-20 space-y-2 bg-background px-4 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${list.length} exercises`} aria-label="Search exercises"
              className="h-10 w-full rounded-xl bg-surface pl-9 pr-9 text-[16px] outline-none placeholder:text-muted" />
            {q && <button aria-label="Clear" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted"><X className="h-4 w-4" /></button>}
          </div>
          <ExerciseFilters muscle={muscle} setMuscle={setMuscle} equipment={equipment} setEquipment={setEquipment} type={type} setType={setType} />
          <Segmented value={tab} onChange={setTab} options={[{ value: "all", label: "All" }, { value: "custom", label: "Custom" }]} />
        </div>
        <div className="mx-4 overflow-hidden rounded-2xl bg-surface">
          <div className="px-4 pt-3 text-[13px] text-muted">{filtered.length} exercises</div>
          {visible.map((ex) => <ExerciseRow key={ex.id} ex={ex} onClick={() => router.push(`/exercise?id=${encodeURIComponent(ex.id)}`)} />)}
          {sentinel}
          {tab === "custom" && filtered.length === 0 && <div className="px-4 py-8 text-center text-sm text-muted">No custom exercises yet. Tap Create to add one – unlimited and free.</div>}
        </div>
        <p className="px-6 pt-4 text-center text-[12px] text-muted">Exercise data and images: free-exercise-db (public domain). Images load when online and are cached for offline use.</p>
      </PageBody>
      <ExerciseFormSheet open={creating} onOpenChange={setCreating} defaultName={q} onSaved={(ex) => router.push(`/exercise?id=${encodeURIComponent(ex.id)}`)} />
    </>
  );
}
