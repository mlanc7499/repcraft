"use client";
import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { SortableList, moveId } from "@/components/ui/sortable-list";
import { useExercises, useWorkouts } from "@/lib/hooks";
import { exerciseFrequency } from "@/lib/analytics";
import { HOME_CARDS, useSettings, type HomeCardId } from "@/store/settings";

/** Pick which Home cards show and drag them into order. Hidden cards keep their place at the end. */
export function CustomizeHome({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { homeCards, favoriteLiftId, set } = useSettings();
  const workouts = useWorkouts();
  const { map } = useExercises();
  const all = [...homeCards, ...HOME_CARDS.map((c) => c.id).filter((id) => !homeCards.includes(id))];
  const [order, setOrder] = React.useState<HomeCardId[]>(all);
  React.useEffect(() => { if (open) setOrder([...homeCards, ...HOME_CARDS.map((c) => c.id).filter((id) => !homeCards.includes(id))]); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = new Set(homeCards);
  const commit = (ids: HomeCardId[], on: Set<HomeCardId>) => { setOrder(ids); set({ homeCards: ids.filter((id) => on.has(id)) }); };
  const lifts = React.useMemo(() => exerciseFrequency(workouts ?? []).map((f) => map.get(f.exerciseId)).filter((e) => e && e.type === "weight_reps").slice(0, 30), [workouts, map]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Customize Home">
      <div className="p-4" data-testid="customize-sheet">
        <p className="mb-3 text-[13px] text-muted">Turn cards on or off and drag them into the order you want.</p>
        <SortableList ids={order} onChange={(ids) => commit(ids as HomeCardId[], shown)} render={(id) => {
          const c = HOME_CARDS.find((x) => x.id === id)!;
          return (
            <div className="flex items-center gap-2" data-testid={`card-row-${id}`}>
              <div className="min-w-0 flex-1 text-[15px]">{c.name}</div>
              <button aria-label={`Move ${c.name} up`} className="grid h-8 w-8 place-items-center text-muted" onClick={() => commit(moveId(order, id, -1) as HomeCardId[], shown)}><ChevronUp className="h-4 w-4" /></button>
              <button aria-label={`Move ${c.name} down`} className="grid h-8 w-8 place-items-center text-muted" onClick={() => commit(moveId(order, id, 1) as HomeCardId[], shown)}><ChevronDown className="h-4 w-4" /></button>
              <Switch aria-label={`Show ${c.name}`} checked={shown.has(c.id)} data-testid={`card-toggle-${id}`} onCheckedChange={(v) => {
                const on = new Set(shown); if (v) on.add(c.id); else on.delete(c.id);
                commit(order, on);
              }} />
            </div>
          );
        }} />
        {shown.has("lift") && (
          <div className="mt-4">
            <label htmlFor="fav-lift" className="mb-1.5 block text-[13px] font-medium text-muted">Favourite lift</label>
            <select id="fav-lift" data-testid="fav-lift" className="h-11 w-full rounded-xl border border-border bg-surface-2 px-3 text-[15px]" value={favoriteLiftId ?? ""} onChange={(e) => set({ favoriteLiftId: e.target.value || null })}>
              <option value="">Most logged</option>
              {lifts.map((e) => <option key={e!.id} value={e!.id}>{e!.name}</option>)}
            </select>
          </div>
        )}
      </div>
    </Sheet>
  );
}
