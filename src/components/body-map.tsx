"use client";
/**
 * Front and back muscle figure, shaded by how many working sets each muscle got: brighter = more.
 * The figure artwork is react-muscle-highlighter's (MIT, see src/data/body-figure.ts). It follows
 * the sex in your body details unless chosen in Settings. Lats and upper back share one shape in
 * this drawing, and abductors have none; the muscle list beside it has the exact numbers.
 */
import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FIGURES, type FigureSlug, type FigureView } from "@/data/body-figure";
import { getProfile } from "@/lib/repo";
import { useSettings } from "@/store/settings";

/** Which of the app's muscles each shape of the figure shows. */
const SLUG_MUSCLES: Partial<Record<FigureSlug, string[]>> = {
  chest: ["Chest"], deltoids: ["Shoulders"], biceps: ["Biceps"], triceps: ["Triceps"], forearm: ["Forearms"],
  abs: ["Abdominals"], obliques: ["Abdominals"], quadriceps: ["Quadriceps"], adductors: ["Adductors"],
  calves: ["Calves"], trapezius: ["Traps"], neck: ["Neck"], "upper-back": ["Upper Back", "Lats"],
  "lower-back": ["Lower Back"], gluteal: ["Glutes"], hamstring: ["Hamstrings"],
};
export const FIGURE_MUSCLES = new Set(Object.values(SLUG_MUSCLES).flat());

function Figure({ view, sets, max, label, testId }: { view: FigureView; sets: Map<string, number>; max: number; label: string; testId: string }) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col items-center">
      <svg viewBox={view.viewBox} className="h-72 w-full max-w-[160px]" role="img" aria-label={label} data-testid={testId}>
        {view.parts.map((p, i) => {
          const muscles = SLUG_MUSCLES[p.slug];
          if (!muscles) return <g key={i} fill="var(--body-skin)">{p.d.map((d, j) => <path key={j} d={d} />)}</g>;
          // A shape for two muscles (lats + upper back) shows the more-trained one.
          const n = Math.max(0, ...muscles.map((m) => sets.get(m) ?? 0));
          const title = muscles.map((m) => `${m}: ${sets.get(m) ? `${+(sets.get(m)!).toFixed(1)} sets` : "not trained"}`).join("\n");
          return (
            <g key={i} fill={n ? "var(--accent)" : "var(--body-muscle)"} fillOpacity={n ? 0.22 + 0.78 * Math.min(1, n / max) : 1}
              data-muscle={muscles[0]} data-sets={+n.toFixed(1)}>
              <title>{title}</title>
              {p.d.map((d, j) => <path key={j} d={d} />)}
            </g>
          );
        })}
        <path d={view.outline} fill="none" stroke="var(--body-line)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

export function BodyMap({ muscles }: { muscles: { muscle: string; sets: number }[] }) {
  const choice = useSettings((s) => s.bodyFigure);
  const profile = useLiveQuery(() => getProfile(), []);
  const g = choice !== "auto" ? choice : profile?.sex === "female" ? "female" : "male";
  const sets = new Map(muscles.map((m) => [m.muscle, m.sets]));
  const max = Math.max(1, ...muscles.map((m) => m.sets));
  return (
    <div style={{ ["--body-skin" as string]: "color-mix(in srgb, var(--muted) 38%, var(--surface-2))", ["--body-muscle" as string]: "var(--surface-3)", ["--body-line" as string]: "var(--background)" }}>
      <div className="flex justify-center gap-2" data-figure={g}>
        <Figure view={FIGURES[g].front} sets={sets} max={max} label="Front" testId="body-front" />
        <Figure view={FIGURES[g].back} sets={sets} max={max} label="Back" testId="body-back" />
      </div>
      <div className="mt-2 flex items-center justify-center gap-2 text-[11px] text-muted" aria-hidden>
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--surface-3)" }} /> <span>None</span>
        <span className="ml-2">Fewer</span>
        <span className="h-2 w-20 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--accent) 22%, transparent), var(--accent))" }} />
        <span>More sets</span>
      </div>
      <p className="mt-1 text-center text-[10px] text-muted/70">Figure: react-muscle-highlighter (MIT)</p>
    </div>
  );
}
