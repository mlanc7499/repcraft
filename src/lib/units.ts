export type WeightUnit = "kg" | "lbs";
export type DistanceUnit = "km" | "mi";
export type LengthUnit = "cm" | "in";

export const LBS_PER_KG = 2.2046226218;
export const M_PER_MI = 1609.344;
export const CM_PER_IN = 2.54;

export const round = (n: number, dp = 1) => {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
};

/** kg -> display unit (number) */
export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  return unit === "kg" ? round(kg, 2) : round(kg * LBS_PER_KG, 1);
}
/** display unit -> kg */
export function fromDisplayWeight(v: number, unit: WeightUnit): number {
  return unit === "kg" ? v : v / LBS_PER_KG;
}
export function formatWeight(kg: number | null | undefined, unit: WeightUnit, withUnit = true): string {
  if (kg == null || Number.isNaN(kg)) return "-";
  const v = toDisplayWeight(kg, unit);
  const s = Number.isInteger(v) ? String(v) : String(round(v, unit === "kg" ? 2 : 1));
  return withUnit ? `${s} ${unit}` : s;
}

/** Large values such as volume: 12,345 kg */
export function formatVolume(kg: number, unit: WeightUnit): string {
  const v = Math.round(toDisplayWeight(kg, unit));
  return `${v.toLocaleString("en-US")} ${unit}`;
}

export function toDisplayDistance(m: number, unit: DistanceUnit): number {
  return unit === "km" ? round(m / 1000, 2) : round(m / M_PER_MI, 2);
}
export function fromDisplayDistance(v: number, unit: DistanceUnit): number {
  return unit === "km" ? v * 1000 : v * M_PER_MI;
}
export function formatDistance(m: number | null | undefined, unit: DistanceUnit): string {
  if (m == null) return "-";
  return `${toDisplayDistance(m, unit)} ${unit}`;
}

export function toDisplayLength(cm: number, unit: LengthUnit) {
  return unit === "cm" ? round(cm, 1) : round(cm / CM_PER_IN, 1);
}
export function fromDisplayLength(v: number, unit: LengthUnit) {
  return unit === "cm" ? v : v * CM_PER_IN;
}

/** 3725 -> "1h 2m", 95 -> "1m 35s" */
export function formatDuration(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return s && m < 10 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

/** 95 -> "1:35", 3725 -> "1:02:05" */
export function formatClock(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Parse "1:30", "90", "1:02:03" into seconds. */
export function parseClock(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const parts = t.split(":").map((p) => Number(p));
  if (parts.some((p) => Number.isNaN(p) || p < 0)) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}
