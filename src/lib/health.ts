/**
 * Apple Health via Apple Shortcuts. A web app can't write to Apple Health, but it can run a
 * shortcut, and Shortcuts' "Log Workout" action can. The user builds a 3-action shortcut once
 * (Settings → Apple Health explains how); Repcraft then runs it with the workout's minutes.
 */
import type { Workout } from "./types";
import { workoutDurationSec } from "./analytics";
import { BASE_PATH } from "./utils";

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

/**
 * The shortcut gets a small JSON dictionary: {"minutes":52,"calories":310}. Calories are left out
 * when unknown, so Health gets no zero-calorie sample. With `errorUrl`, the x-callback form is used:
 * if the shortcut fails, Shortcuts opens that page with `errorMessage=<what went wrong>`.
 */
export function healthShortcutUrl(minutes: number, calories: number | null, errorUrl?: string) {
  const data: Record<string, number> = { minutes };
  if (calories && calories > 0) data.calories = Math.round(calories);
  const q = `name=${encodeURIComponent(HEALTH_SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(JSON.stringify(data))}`;
  if (!errorUrl) return `shortcuts://run-shortcut?${q}`;
  return `shortcuts://x-callback-url/run-shortcut?${q}&x-error=${encodeURIComponent(errorUrl)}`;
}

/** Where Shortcuts sends you when the shortcut fails: the Apple Health settings page, with the error. */
export function healthErrorUrl() {
  return `${window.location.origin}${BASE_PATH}/settings/health/?shortcut=error`;
}

/** A plain-language fix for the error Shortcuts reports. */
export function healthFix(message: string): { title: string; fix: string } {
  const m = message.toLowerCase();
  if (/(couldn.t|could not|cannot|can.t) (be )?found|no shortcut|not find|doesn.t exist/.test(m))
    return { title: "Shortcuts can't find the shortcut", fix: `Its name must be exactly “${HEALTH_SHORTCUT_NAME}”: same capitals, no extra space at the end. Rename it in Shortcuts (press and hold it → Rename), or tap “Copy the shortcut name” below and paste it.` };
  if (/health|authori[sz]|permission|not allowed|access|denied/.test(m))
    return { title: "Shortcuts isn't allowed to write to Health", fix: "Open the iPhone Settings app → Health → Data Access & Devices → Shortcuts, and turn on Workouts and Active Energy. Then try again." };
  if (/number to dictionary/.test(m))
    return { title: "The calories step is reading the minutes", fix: "Open the shortcut. On “Get Value for calories in …”, tap the last blue word (it says “Dictionary Value”), tap Select Variable, then tap the “Get dictionary from Shortcut Input” step. It should now end in “Dictionary”, the same as the minutes step." };
  if (/dictionary|convert|coerce|json|number|duration|quantity|energy|type/.test(m))
    return { title: "A step is reading the wrong thing", fix: "Usually one of the Get Dictionary Value steps isn't reading from the Dictionary. Open the shortcut and check each one ends in the blue word “Dictionary”, then check Log Workout's Duration is the “minutes” value and the energy field is the “calories” value." };
  if (/future|date|time/.test(m))
    return { title: "Health didn't like the workout's time", fix: "In Log Workout, show more options and leave Start Date empty or set to Current Date. Make sure your iPhone's date and time are set automatically." };
  return { title: "The shortcut stopped with an error", fix: "Rebuild it from the steps below. If it still fails, send a screenshot of this message and of the shortcut's steps." };
}

function sentIds(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(SENT_KEY) || "{}"); } catch { return {}; }
}
export function healthSentAt(workoutId: string): number | null {
  return sentIds()[workoutId] ?? null;
}

/** Opens Shortcuts with a 1-minute test workout, to check the setup. */
export function sendHealthTest() {
  openUrl(healthShortcutUrl(1, null, healthErrorUrl()));
}

function openUrl(url: string) {
  // Tests replace this to see the link without leaving the page.
  const open = (window as unknown as { __repcraftOpenUrl?: (u: string) => void }).__repcraftOpenUrl;
  if (open) open(url); else window.location.href = url;
}

/** Opens Shortcuts to log the workout. Call from a tap. */
export function sendToHealth(w: Workout, calories: number | null) {
  const ids = sentIds();
  ids[w.id] = Date.now();
  localStorage.setItem(SENT_KEY, JSON.stringify(ids));
  openUrl(healthShortcutUrl(workoutMinutes(w), calories, healthErrorUrl()));
}
