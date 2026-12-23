"use client";
/**
 * An original, simplified front and back figure. Each muscle is a plain shape shaded by how many
 * working sets it got: darker = more sets. The list beside it gives the exact numbers.
 */
import * as React from "react";

type Shape = { m: string; d: string };
const E = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${rx * 2},0a${rx},${ry} 0 1,0 ${-rx * 2},0`;
const R = (x: number, y: number, w: number, h: number, r = 3) =>
  `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`;
const pair = (m: string, f: (x: number) => string, xl: number, xr: number): Shape[] => [{ m, d: f(xl) }, { m, d: f(xr) }];

// Base silhouette shared by both views (viewBox 0 0 100 200).
const BODY = [
  E(50, 14, 9, 10.5), R(45, 23, 10, 7, 2), R(32, 29, 36, 58, 10), R(36, 82, 28, 18, 6),
  R(19, 33, 12, 34, 6), R(69, 33, 12, 34, 6), R(16, 64, 11, 32, 5), R(73, 64, 11, 32, 5),
  R(36, 96, 13, 50, 6), R(51, 96, 13, 50, 6), R(37, 142, 11, 44, 5), R(52, 142, 11, 44, 5),
];

const FRONT: Shape[] = [
  { m: "Neck", d: R(46, 24, 8, 6, 2) },
  ...pair("Shoulders", (x) => E(x, 37, 7.5, 6.5), 30, 70),
  ...pair("Chest", (x) => R(x, 36, 15, 13, 5), 35, 50),
  ...pair("Biceps", (x) => E(x, 53, 5, 10), 25.5, 74.5),
  ...pair("Forearms", (x) => E(x, 78, 4.5, 12), 21.5, 78.5),
  { m: "Abdominals", d: R(42, 51, 16, 31, 5) },
  ...pair("Abductors", (x) => E(x, 98, 3.5, 6), 38.5, 61.5),
  ...pair("Quadriceps", (x) => E(x, 116, 6.5, 18), 43, 57),
  ...pair("Adductors", (x) => E(x, 104, 2.2, 8), 47.6, 52.4),
  ...pair("Calves", (x) => E(x, 157, 4.5, 13), 42.5, 57.5),
];

const BACK: Shape[] = [
  { m: "Traps", d: "M50,24 L62,33 L50,46 L38,33 Z" },
  ...pair("Shoulders", (x) => E(x, 37, 7.5, 6.5), 30, 70),
  { m: "Upper Back", d: R(38, 37, 24, 12, 4) },
  ...pair("Lats", (x) => R(x, 49, 10, 21, 5), 35, 55),
  ...pair("Triceps", (x) => E(x, 53, 5, 10), 25.5, 74.5),
  ...pair("Forearms", (x) => E(x, 78, 4.5, 12), 21.5, 78.5),
  { m: "Lower Back", d: R(44, 70, 12, 12, 4) },
  ...pair("Glutes", (x) => E(x, 92, 7, 8), 43.5, 56.5),
  ...pair("Hamstrings", (x) => E(x, 118, 6, 16), 43, 57),
  ...pair("Calves", (x) => E(x, 154, 5, 13), 42.5, 57.5),
];

function Figure({ shapes, sets, max, label, testId }: { shapes: Shape[]; sets: Map<string, number>; max: number; label: string; testId: string }) {
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 100 190" className="h-64 w-auto" role="img" aria-label={label} data-testid={testId}>
        {BODY.map((d, i) => <path key={i} d={d} fill="var(--surface-3)" />)}
        {shapes.map((s, i) => {
          const n = sets.get(s.m) ?? 0;
          return (
            <path key={i} d={s.d} fill={n ? "var(--accent)" : "var(--surface-2)"} fillOpacity={n ? 0.3 + 0.7 * Math.min(1, n / max) : 1}
              stroke="var(--surface)" strokeWidth={0.8} data-muscle={s.m} data-sets={n}>
              <title>{`${s.m}: ${n ? `${+n.toFixed(1)} sets` : "not trained"}`}</title>
            </path>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

export function BodyMap({ muscles }: { muscles: { muscle: string; sets: number }[] }) {
  const sets = new Map(muscles.map((m) => [m.muscle, m.sets]));
  const max = Math.max(1, ...muscles.map((m) => m.sets));
  return (
    <div>
      <div className="flex justify-center gap-4">
        <Figure shapes={FRONT} sets={sets} max={max} label="Front" testId="body-front" />
        <Figure shapes={BACK} sets={sets} max={max} label="Back" testId="body-back" />
      </div>
      <div className="mt-2 flex items-center justify-center gap-2 text-[11px] text-muted" aria-hidden>
        <span>Fewer sets</span>
        <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--accent) 30%, transparent), var(--accent))" }} />
        <span>More sets</span>
      </div>
    </div>
  );
}
