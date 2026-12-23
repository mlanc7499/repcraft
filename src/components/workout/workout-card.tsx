"use client";
import Link from "next/link";
import { Clock, Dumbbell, MapPin, Trophy } from "lucide-react";
import type { Exercise, Workout } from "@/lib/types";
import { workoutDurationSec, workoutVolume, type ExerciseLookup } from "@/lib/analytics";
import { formatDuration, formatVolume, type WeightUnit } from "@/lib/units";
import { fmtTime, relativeDay } from "@/lib/utils";
import { ExerciseThumb } from "@/components/exercise/exercise-thumb";

export function WorkoutCard({ w, lookup, map, unit, prs, compact }: {
  w: Workout; lookup: ExerciseLookup; map: Map<string, Exercise>; unit: WeightUnit; prs?: number; compact?: boolean;
}) {
  const shown = w.exercises.slice(0, compact ? 3 : 4);
  return (
    <Link href={`/workouts/view?id=${w.id}`} className="block rounded-2xl bg-surface p-4 active:opacity-80" data-testid="workout-card">
      <div className="flex items-baseline justify-between gap-2">
        <div className="truncate text-[17px] font-semibold">{w.name}</div>
        <div className="shrink-0 text-[12px] text-muted">{relativeDay(w.startedAt)} · {fmtTime(w.startedAt)}</div>
      </div>
      {w.location?.name && <div className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted" data-testid="card-location"><MapPin className="h-3.5 w-3.5 shrink-0" />{w.location.name}</div>}
      <div className="mt-2 flex gap-5 text-[13px]">
        <div><div className="text-muted">Time</div><div className="font-semibold tabular"><Clock className="mr-1 inline h-3 w-3" />{formatDuration(workoutDurationSec(w))}</div></div>
        <div><div className="text-muted">Volume</div><div className="font-semibold tabular"><Dumbbell className="mr-1 inline h-3 w-3" />{formatVolume(workoutVolume(w, lookup), unit)}</div></div>
        {!!prs && <div><div className="text-muted">Records</div><div className="font-semibold text-warning"><Trophy className="mr-1 inline h-3 w-3" />{prs} PR{prs > 1 ? "s" : ""}</div></div>}
      </div>
      {!compact && <div className="my-3 h-px bg-border" />}
      <div className={compact ? "mt-2 space-y-1" : "space-y-2"}>
        {shown.map((e) => (
          <div key={e.id} className="flex items-center gap-2.5 text-[14px]">
            {!compact && <ExerciseThumb ex={map.get(e.exerciseId)} size={28} />}
            <span className="truncate"><span className="text-muted">{e.sets.length} × </span>{map.get(e.exerciseId)?.name ?? "Unknown exercise"}</span>
          </div>
        ))}
        {w.exercises.length > shown.length && <div className="text-[13px] text-muted">+{w.exercises.length - shown.length} more exercise{w.exercises.length - shown.length > 1 ? "s" : ""}</div>}
      </div>
    </Link>
  );
}
