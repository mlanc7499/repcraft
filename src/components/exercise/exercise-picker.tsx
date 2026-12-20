"use client";
import * as React from "react";
import { Check, Plus, Search, X, Link2 } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { ExerciseThumb } from "./exercise-thumb";
import { ExerciseFormSheet } from "./exercise-form";
import { useExercises } from "@/lib/hooks";
import { db } from "@/lib/db";
import { EQUIPMENT, MUSCLES } from "@/lib/constants";
import { EXERCISE_TYPES, type Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Relevance score for a search query (higher is better). */
function score(e: Exercise, q: string, tokens: string[]) {
  const name = e.name.toLowerCase();
  const bare = name.replace(/\s*\(.*?\)\s*/g, " ").trim(); // "squat (barbell)" -> "squat"
  let s = 0;
  if (name === q || (e.aliases ?? []).some((a) => a.toLowerCase() === q)) s += 100;
  if (name.startsWith(q)) s += 50;
  if (bare === tokens[0] || name.startsWith(tokens[0] + " ")) s += 25;
  if (tokens.every((t) => name.includes(t))) s += 10;
  if (e.popular) s += 12;
  return s - name.length * 0.1;
}

export function searchExercises(list: Exercise[], q: string, muscle: string, equipment: string, type = "") {
  const query = q.toLowerCase().trim();
  const tokens = query.split(/\s+/).filter(Boolean);
  const out = list.filter((e) => {
    if (e.archived) return false;
    if (muscle && e.primaryMuscle !== muscle) return false;
    if (equipment && e.equipment !== equipment) return false;
    if (type && e.type !== type) return false;
    if (!tokens.length) return true;
    const hay = `${e.name} ${(e.aliases ?? []).join(" ")} ${e.primaryMuscle} ${e.equipment}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  if (!tokens.length) return out.sort((a, b) => a.name.localeCompare(b.name));
  const sc = new Map(out.map((e) => [e.id, score(e, query, tokens)]));
  return out.sort((a, b) => sc.get(b.id)! - sc.get(a.id)! || a.name.localeCompare(b.name));
}

export function ExerciseFilters({ muscle, setMuscle, equipment, setEquipment, type, setType }: {
  muscle: string; setMuscle: (v: string) => void; equipment: string; setEquipment: (v: string) => void; type?: string; setType?: (v: string) => void;
}) {
  return (
    <div className={cn("grid gap-2", setType ? "grid-cols-3" : "grid-cols-2")}>
      <Select aria-label="Muscle filter" value={muscle} onChange={(e) => setMuscle(e.target.value)} className={cn("h-9 text-[14px]", muscle && "border-accent text-accent")}>
        <option value="">All Muscles</option>
        {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
      </Select>
      <Select aria-label="Equipment filter" value={equipment} onChange={(e) => setEquipment(e.target.value)} className={cn("h-9 text-[14px]", equipment && "border-accent text-accent")}>
        <option value="">All Equipment</option>
        {EQUIPMENT.map((m) => <option key={m} value={m}>{m}</option>)}
      </Select>
      {setType && (
        <Select aria-label="Type filter" value={type} onChange={(e) => setType(e.target.value)} className={cn("h-9 text-[14px]", type && "border-accent text-accent")}>
          <option value="">All Types</option>
          {EXERCISE_TYPES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
      )}
    </div>
  );
}

export function ExerciseRow({ ex, selected, onClick, right }: { ex: Exercise; selected?: boolean; onClick: () => void; right?: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2", selected && "bg-accent-soft")} data-testid="exercise-row">
      <div className="relative">
        <ExerciseThumb ex={ex} />
        {selected && <div className="absolute inset-0 grid place-items-center rounded-full bg-accent"><Check className="h-5 w-5 text-white" /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{ex.name}</div>
        <div className="truncate text-[13px] text-muted">{ex.primaryMuscle}{ex.equipment !== "None" ? ` · ${ex.equipment}` : ""}{ex.custom ? " · Custom" : ""}</div>
      </div>
      {right}
    </button>
  );
}

/** Incrementally rendered list (keeps 900+ exercises smooth on phones). */
export function useIncremental<T>(items: T[], step = 60) {
  const [n, setN] = React.useState(step);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => setN(step), [items, step]);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setN((x) => x + step), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [items, step]);
  return { visible: items.slice(0, n), sentinel: n < items.length ? <div ref={ref} className="h-8" /> : null };
}

export function ExercisePicker({ open, onOpenChange, onAdd, title = "Add Exercise", single, allowSuperset = true }: {
  open: boolean; onOpenChange: (v: boolean) => void; onAdd: (ids: string[], asSuperset: boolean) => void; title?: string; single?: boolean; allowSuperset?: boolean;
}) {
  const { list } = useExercises();
  const [q, setQ] = React.useState("");
  const [muscle, setMuscle] = React.useState("");
  const [equipment, setEquipment] = React.useState("");
  const [sel, setSel] = React.useState<string[]>([]);
  const [creating, setCreating] = React.useState(false);
  React.useEffect(() => { if (open) { setSel([]); setQ(""); } }, [open]);

  const recentIds = useLiveQuery(async () => {
    const ws = await db.workouts.orderBy("startedAt").reverse().limit(15).toArray();
    return [...new Set(ws.flatMap((w) => w.exerciseIds))].slice(0, 8);
  }, [], [] as string[]);

  const filtered = React.useMemo(() => searchExercises(list, q, muscle, equipment), [list, q, muscle, equipment]);
  const recent = React.useMemo(() => (q || muscle || equipment ? [] : recentIds.map((id) => list.find((e) => e.id === id)).filter(Boolean) as Exercise[]), [recentIds, list, q, muscle, equipment]);
  const { visible, sentinel } = useIncremental(filtered);

  const toggle = (id: string) => {
    if (single) { onAdd([id], false); onOpenChange(false); return; }
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  const commit = (ss: boolean) => { onAdd(sel, ss); onOpenChange(false); };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} full
      headerRight={<button className="text-[15px] font-semibold text-accent" onClick={() => setCreating(true)}>Create</button>}>
      <div className="sticky top-0 z-10 space-y-2 bg-surface px-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercise" aria-label="Search exercise"
            className="h-10 w-full rounded-xl bg-surface-2 pl-9 pr-9 text-[16px] outline-none placeholder:text-muted" />
          {q && <button aria-label="Clear" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted"><X className="h-4 w-4" /></button>}
        </div>
        <ExerciseFilters muscle={muscle} setMuscle={setMuscle} equipment={equipment} setEquipment={setEquipment} />
      </div>
      <div className="pb-28">
        {recent.length > 0 && (
          <>
            <div className="px-4 pb-1 pt-3 text-[13px] font-semibold text-muted">Recent Exercises</div>
            {recent.map((ex) => <ExerciseRow key={"r" + ex.id} ex={ex} selected={sel.includes(ex.id)} onClick={() => toggle(ex.id)} />)}
          </>
        )}
        <div className="px-4 pb-1 pt-3 text-[13px] font-semibold text-muted">{q || muscle || equipment ? `${filtered.length} results` : "All Exercises"}</div>
        {visible.map((ex) => <ExerciseRow key={ex.id} ex={ex} selected={sel.includes(ex.id)} onClick={() => toggle(ex.id)} />)}
        {sentinel}
        {filtered.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted">
            No exercises found.
            <Button variant="soft" className="mt-3 w-full" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Create &ldquo;{q}&rdquo;</Button>
          </div>
        )}
      </div>
      {!single && sel.length > 0 && (
        <div className="absolute inset-x-0 bottom-0 flex gap-2 bg-gradient-to-t from-surface via-surface to-transparent px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-6">
          {allowSuperset && sel.length > 1 && (
            <Button variant="secondary" className="flex-1" onClick={() => commit(true)}><Link2 className="h-4 w-4" /> Superset</Button>
          )}
          <Button className="flex-[2]" onClick={() => commit(false)} data-testid="add-selected">Add {sel.length} exercise{sel.length > 1 ? "s" : ""}</Button>
        </div>
      )}
      <ExerciseFormSheet open={creating} onOpenChange={setCreating} defaultName={q} onSaved={(ex) => { if (single) { onAdd([ex.id], false); onOpenChange(false); } else setSel((s) => [...s, ex.id]); }} />
    </Sheet>
  );
}
