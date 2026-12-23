"use client";
import * as React from "react";
import { Check, Trophy, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SET_TYPE_META } from "@/lib/constants";
import { usesDistance, usesDuration, usesFloors, usesReps, usesWeight } from "@/lib/analytics";
import { formatClock, fromDisplayDistance, fromDisplayWeight, parseClock, toDisplayDistance, toDisplayWeight, type DistanceUnit, type WeightUnit } from "@/lib/units";
import type { ExerciseType, WorkoutSet } from "@/lib/types";
import type { DraftSet } from "@/store/workout";

export type Field = "weight" | "reps" | "duration" | "distance" | "floors";

export function fieldsFor(type: ExerciseType): Field[] {
  const f: Field[] = [];
  if (usesWeight(type)) f.push("weight");
  if (usesDistance(type)) f.push("distance");
  if (usesFloors(type)) f.push("floors");
  if (usesReps(type)) f.push("reps");
  if (usesDuration(type)) f.push("duration");
  return f;
}

export function fieldHeader(f: Field, type: ExerciseType, wu: WeightUnit, du: DistanceUnit) {
  if (f === "weight") return type === "weighted_bodyweight" ? `+${wu}` : type === "assisted_bodyweight" ? `-${wu}` : wu;
  if (f === "distance") return du;
  if (f === "reps") return "Reps";
  if (f === "floors") return "Floors";
  return "Time";
}

/** Which fields must be filled for a set to count as completed. */
export function missingRequired(type: ExerciseType, s: Pick<WorkoutSet, Field>): Field | null {
  if (usesReps(type) && !s.reps) return "reps";
  if (type === "duration" && !s.duration) return "duration";
  if (type === "weight_duration" && !s.duration) return "duration";
  if (type === "distance_duration" && !s.distance && !s.duration) return "distance";
  if (type === "weight_distance" && !s.distance) return "distance";
  if (type === "floors_duration" && !s.floors && !s.duration) return "floors";
  return null;
}

export function formatPrevious(s: WorkoutSet | undefined, type: ExerciseType, wu: WeightUnit, du: DistanceUnit) {
  if (!s) return "—";
  const parts: string[] = [];
  const w = s.weight != null ? toDisplayWeight(s.weight, wu) : null;
  if (usesWeight(type) && w != null) parts.push(`${type === "weighted_bodyweight" ? "+" : type === "assisted_bodyweight" ? "-" : ""}${w}${wu}`);
  if (usesDistance(type) && s.distance) parts.push(`${toDisplayDistance(s.distance, du)}${du}`);
  if (usesFloors(type) && s.floors) parts.push(`${s.floors} fl`);
  if (usesReps(type) && s.reps != null) parts.push(parts.length ? `× ${s.reps}` : `${s.reps} reps`);
  if (usesDuration(type) && s.duration) parts.push(formatClock(s.duration));
  return parts.join(" ") || "—";
}

/** Parses duration typed as "130" (=1:30), "90" (=1:30 as seconds? no: 90s) or "1:30". */
export function parseDurationInput(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (t.includes(":")) return parseClock(t);
  const digits = t.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length <= 2) return Number(digits);
  return Number(digits.slice(0, -2)) * 60 + Number(digits.slice(-2));
}

function toText(f: Field, v: number | null | undefined, wu: WeightUnit, du: DistanceUnit) {
  if (v == null) return "";
  if (f === "weight") return String(toDisplayWeight(v, wu));
  if (f === "distance") return String(toDisplayDistance(v, du));
  if (f === "duration") return formatClock(v);
  return String(v);
}
function fromText(f: Field, t: string, wu: WeightUnit, du: DistanceUnit): number | null {
  if (f === "duration") return parseDurationInput(t);
  const n = Number(t.replace(",", "."));
  if (t.trim() === "" || !Number.isFinite(n) || n < 0) return null;
  if (f === "weight") return fromDisplayWeight(n, wu);
  if (f === "distance") return fromDisplayDistance(n, du);
  return Math.round(n);
}

/** Numeric cell that keeps the raw typed text while focused and commits on every keystroke. */
export function NumberCell({ field, value, placeholder, onCommit, wu, du, completed, testId }: {
  field: Field; value: number | null | undefined; placeholder: string; onCommit: (v: number | null) => void; wu: WeightUnit; du: DistanceUnit; completed?: boolean; testId?: string;
}) {
  const [text, setText] = React.useState(() => toText(field, value, wu, du));
  const focused = React.useRef(false);
  React.useEffect(() => {
    if (!focused.current) setText(toText(field, value, wu, du));
  }, [value, field, wu, du]);
  return (
    <input
      data-testid={testId}
      aria-label={field}
      inputMode={field === "reps" || field === "duration" || field === "floors" ? "numeric" : "decimal"}
      enterKeyHint="next"
      value={text}
      placeholder={placeholder}
      onFocus={(e) => { focused.current = true; e.currentTarget.select(); }}
      onBlur={() => { focused.current = false; setText(toText(field, value, wu, du)); }}
      onChange={(e) => {
        const t = field === "duration" ? e.target.value.replace(/[^\d:]/g, "") : e.target.value.replace(/[^\d.,]/g, "");
        setText(t);
        onCommit(fromText(field, t, wu, du));
      }}
      className={cn(
        "h-9 w-full min-w-0 rounded-lg bg-surface-2 text-center text-[16px] font-semibold tabular outline-none placeholder:font-medium placeholder:text-muted/70 focus:bg-surface-3 focus:ring-2 focus:ring-accent",
        completed && "bg-transparent focus:bg-surface-2",
      )}
    />
  );
}

export interface SetRowProps {
  set: DraftSet;
  index: number; // display number among non-warmup sets (or -1 for warmup)
  type: ExerciseType;
  previous?: WorkoutSet;
  wu: WeightUnit;
  du: DistanceUnit;
  prs?: string[];
  shake?: boolean;
  showCheck?: boolean;
  onUpdate: (p: Partial<DraftSet>) => void;
  onToggle: () => void;
  onDelete: () => void;
  onTypeMenu: () => void;
  onFillPrevious: () => void;
}

export function SetRow(p: SetRowProps) {
  const { set, type, wu, du } = p;
  const fields = fieldsFor(type);
  const [dx, setDx] = React.useState(0);
  const drag = React.useRef<{ x: number; y: number; active: boolean; decided: boolean } | null>(null);
  const meta = SET_TYPE_META[set.type];
  const label = set.type === "normal" ? String(p.index) : meta.short;

  const placeholder = (f: Field) => {
    const prev = p.previous?.[f];
    if (prev != null) return toText(f, prev, wu, du);
    const t = set.target;
    if (!t) return f === "duration" ? "0:00" : "-";
    if (f === "reps") return t.reps != null ? (t.repsMax && t.repsMax !== t.reps ? `${t.reps}-${t.repsMax}` : String(t.reps)) : "-";
    const v = t[f];
    return v != null ? toText(f, v, wu, du) : f === "duration" ? "0:00" : "-";
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("input,button")) return;
    drag.current = { x: e.clientX, y: e.clientY, active: false, decided: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (!d.decided && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      d.decided = true;
      d.active = Math.abs(mx) > Math.abs(my) && mx < 0;
    }
    if (d.active) setDx(Math.max(-140, Math.min(0, mx)));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.active && dx < -90) p.onDelete();
    setDx(0);
  };

  return (
    <div className="relative overflow-hidden" data-testid="set-row">
      <div className="absolute inset-y-0 right-0 flex w-36 items-center justify-end bg-danger pr-5 text-white" aria-hidden>
        <Trash2 className="h-5 w-5" />
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          transform: `translateX(${dx}px)`,
          transition: drag.current ? "none" : "transform .2s",
          touchAction: "pan-y",
          // solid surface underneath the translucent tint so the delete layer never shows through
          background: set.completed ? "linear-gradient(var(--success-soft), var(--success-soft)), var(--surface)" : "var(--surface)",
        }}
        className={cn("relative px-3 py-1.5", p.shake && "animate-shake")}
      >
        <div className="grid items-center gap-2" style={{ gridTemplateColumns: `2.25rem minmax(0,1.3fr) repeat(${fields.length}, minmax(0,1fr)) ${p.showCheck === false ? "" : "2.5rem"}` }}>
          <button onClick={p.onTypeMenu} className={cn("h-9 rounded-lg text-[15px] font-bold", meta.className, set.completed ? "" : "bg-surface-2")} aria-label={`Set ${label} options`} data-testid="set-type">
            {label}
          </button>
          <button onClick={p.onFillPrevious} className="truncate text-center text-[13px] text-muted tabular" aria-label="Use previous values">
            {p.prs?.length ? <span className="inline-flex items-center gap-1 font-semibold text-warning"><Trophy className="h-3.5 w-3.5" />PR</span> : formatPrevious(p.previous, type, wu, du)}
          </button>
          {fields.map((f) => (
            <NumberCell key={f} field={f} value={set[f]} placeholder={placeholder(f)} wu={wu} du={du} completed={set.completed}
              onCommit={(v) => p.onUpdate({ [f]: v } as Partial<DraftSet>)} testId={`input-${f}`} />
          ))}
          {p.showCheck !== false && (
            <button
              onClick={p.onToggle}
              aria-label={set.completed ? "Mark set incomplete" : "Complete set"}
              aria-pressed={set.completed}
              data-testid="complete-set"
              className={cn("grid h-9 w-10 place-items-center rounded-lg transition-colors", set.completed ? "bg-success text-white" : "bg-surface-2 text-muted")}
            >
              <Check className="h-5 w-5" strokeWidth={3} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
