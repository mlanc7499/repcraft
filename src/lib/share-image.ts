import type { Exercise, Workout } from "./types";
import { completedSetCount, workoutDurationSec, workoutVolume, type ExerciseLookup } from "./analytics";
import { formatDuration, formatVolume, formatWeight, type WeightUnit } from "./units";

/** Renders a shareable workout summary (1080×1350 PNG) entirely on-device with Canvas. */
export async function renderWorkoutImage(w: Workout, map: Map<string, Exercise>, lookup: ExerciseLookup, unit: WeightUnit, prCount: number, dark = true): Promise<Blob> {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const bg = dark ? "#0b0b0e" : "#f4f4f8";
  const fg = dark ? "#f5f5f7" : "#0b0b0f";
  const muted = dark ? "#8e8e98" : "#6b6b76";
  const accent = "#4d7cff";
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, dark ? "#141b33" : "#dfe6ff");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const font = (size: number, weight = 600) => `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;

  // brand
  g.fillStyle = accent;
  g.beginPath(); g.roundRect(80, 80, 64, 64, 16); g.fill();
  g.fillStyle = "#fff"; g.font = font(40, 800); g.textAlign = "center"; g.fillText("R", 112, 126);
  g.textAlign = "left"; g.fillStyle = fg; g.font = font(34, 700); g.fillText("Repcraft", 164, 124);

  g.fillStyle = muted; g.font = font(32, 500);
  g.fillText(new Date(w.startedAt).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }), 80, 230);
  g.fillStyle = fg; g.font = font(76, 800);
  const title = w.name.length > 24 ? w.name.slice(0, 23) + "…" : w.name;
  g.fillText(title, 80, 320);

  const stats: [string, string][] = [
    ["Duration", formatDuration(workoutDurationSec(w))],
    ["Volume", formatVolume(workoutVolume(w, lookup), unit)],
    ["Sets", String(completedSetCount(w))],
  ];
  if (prCount) stats.push(["Records", `${prCount} PR${prCount > 1 ? "s" : ""}`]);
  const colW = (W - 160) / stats.length;
  stats.forEach(([k, v], i) => {
    const x = 80 + i * colW;
    g.fillStyle = muted; g.font = font(30, 500); g.fillText(k, x, 420);
    g.fillStyle = i === 3 ? "#f5b524" : fg; g.font = font(46, 700); g.fillText(v, x, 478);
  });

  g.fillStyle = dark ? "#ffffff14" : "#00000012";
  g.fillRect(80, 530, W - 160, 2);

  let y = 610;
  const maxRows = 9;
  for (const e of w.exercises.slice(0, maxRows)) {
    const ex = map.get(e.exerciseId);
    const best = e.sets.filter((s) => s.type !== "warmup").reduce((b, s) => ((s.weight ?? 0) * (s.reps ?? 0) > (b.weight ?? 0) * (b.reps ?? 0) ? s : b), e.sets[0]);
    g.fillStyle = fg; g.font = font(36, 600);
    const name = (ex?.name ?? "Exercise");
    g.fillText(`${e.sets.length} × ${name.length > 30 ? name.slice(0, 29) + "…" : name}`, 80, y);
    if (best?.weight && best.reps) {
      g.fillStyle = muted; g.font = font(30, 500); g.textAlign = "right";
      g.fillText(`${formatWeight(best.weight, unit)} × ${best.reps}`, W - 80, y);
      g.textAlign = "left";
    }
    y += 70;
  }
  if (w.exercises.length > maxRows) { g.fillStyle = muted; g.font = font(30, 500); g.fillText(`+${w.exercises.length - maxRows} more`, 80, y); }

  g.fillStyle = muted; g.font = font(26, 500); g.textAlign = "center";
  g.fillText("Tracked with Repcraft · free & offline", W / 2, H - 70);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

/** Uses the native share sheet when available, otherwise downloads the image. */
export async function shareImage(blob: Blob, filename: string, title: string) {
  const file = new File([blob], filename, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
