/**
 * Apple Health via Apple Shortcuts. A web app can't write to Apple Health, but it can run a
 * shortcut, and Shortcuts' "Log Workout" action can. The user builds a 3-action shortcut once
 * (Settings → Apple Health explains how); Repcraft then runs it with the workout's minutes.
 */
import type { Workout } from "./types";
import { workoutDurationSec } from "./analytics";

export const HEALTH_SHORTCUT_NAME = "Repcraft to Health";
const SENT_KEY = "repcraft-health-sent";

export function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Whole minutes (at least 1), the input the shortcut expects. */
export function workoutMinutes(w: Workout) {
  return Math.max(1, Math.round(workoutDurationSec(w) / 60));
}

/** The shortcut gets a small JSON dictionary: {"minutes":52,"calories":310}. Calories are 0 when unknown. */
export function healthShortcutUrl(minutes: number, calories: number | null) {
  const text = JSON.stringify({ minutes, calories: calories ?? 0 });
  return `shortcuts://run-shortcut?name=${encodeURIComponent(HEALTH_SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(text)}`;
}

function sentIds(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(SENT_KEY) || "{}"); } catch { return {}; }
}
export function healthSentAt(workoutId: string): number | null {
  return sentIds()[workoutId] ?? null;
}

/** Opens Shortcuts to log the workout. Call from a tap. */
export function sendToHealth(w: Workout, calories: number | null) {
  const ids = sentIds();
  ids[w.id] = Date.now();
  localStorage.setItem(SENT_KEY, JSON.stringify(ids));
  const url = healthShortcutUrl(workoutMinutes(w), calories);
  // Tests replace this to see the link without leaving the page.
  const open = (window as unknown as { __repcraftOpenUrl?: (u: string) => void }).__repcraftOpenUrl;
  if (open) open(url); else window.location.href = url;
}
