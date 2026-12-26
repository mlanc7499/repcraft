"use client";
import type { Targets, Totals } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

function Bar({ label, value, target, testid }: { label: string; value: number; target?: number; testid: string }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const over = target ? value > target * 1.05 : false;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-1 text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="tabular font-semibold" data-testid={testid}>{value}{target ? <span className="font-normal text-muted">/{target}g</span> : "g"}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div className={cn("h-full rounded-full", over ? "bg-warning" : "bg-accent")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Calories eaten vs target, with protein/carbs/fat bars. */
export function MacroSummary({ total, targets, compact }: { total: Totals; targets: Targets | null; compact?: boolean }) {
  const left = targets ? targets.kcal - total.kcal : null;
  const pct = targets ? Math.min(100, (total.kcal / targets.kcal) * 100) : 0;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className={cn("font-bold tabular leading-none", compact ? "text-[26px]" : "text-[34px]")} data-testid="kcal-eaten">{total.kcal.toLocaleString()}</div>
          <div className="mt-1 text-[12px] text-muted">{targets ? `of ${targets.kcal.toLocaleString()} kcal` : "kcal eaten"}</div>
        </div>
        {left !== null && (
          <div className="text-right">
            <div className={cn("text-[20px] font-bold tabular leading-none", left < 0 && "text-warning")} data-testid="kcal-left">{Math.abs(left).toLocaleString()}</div>
            <div className="mt-1 text-[12px] text-muted">{left < 0 ? "kcal over" : "kcal left"}</div>
          </div>
        )}
      </div>
      {targets && <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label="Calories eaten" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div className={cn("h-full rounded-full", total.kcal > targets.kcal * 1.05 ? "bg-warning" : "bg-accent")} style={{ width: `${pct}%` }} /></div>}
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Bar label="Protein" value={total.protein} target={targets?.protein} testid="protein-eaten" />
        <Bar label="Carbs" value={total.carbs} target={targets?.carbs} testid="carbs-eaten" />
        <Bar label="Fat" value={total.fat} target={targets?.fat} testid="fat-eaten" />
      </div>
    </div>
  );
}
