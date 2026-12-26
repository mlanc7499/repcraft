/**
 * Rest-timer notifications. While a rest timer runs and you leave the app (lock the phone, switch
 * apps), the sync server is asked to send a push notification when the rest ends. Coming back
 * cancels it, so you're never notified while looking at the timer. The server only ever sees the
 * browser's anonymous push address, the end time and the message; no account is needed.
 *
 * iPhone: web push only works in the Home Screen app (iOS 16.4+), not in Safari tabs.
 */
import { SYNC_URL } from "./sync";
import { useRestTimer } from "@/store/timer";
import { useSettings } from "@/store/settings";

const SUB_KEY = "repcraft-push-subscription";

export type NotifySupport = "ok" | "needs-home-screen" | "unsupported";

export function notifySupport(): NotifySupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const hasApi = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ios && !standalone) return "needs-home-screen";
  return hasApi ? "ok" : "unsupported";
}

function savedSubscription(): PushSubscriptionJSON | null {
  try { return JSON.parse(localStorage.getItem(SUB_KEY) || "null"); } catch { return null; }
}

function keyBytes(b64url: string) {
  const s = atob(b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

/** Asks permission and subscribes. Must be called from a tap. Throws a readable message on failure. */
export async function enableRestNotifications(): Promise<void> {
  const support = notifySupport();
  if (support === "needs-home-screen") throw new Error("Add Repcraft to your Home Screen and open it from there to turn on notifications.");
  if (support !== "ok") throw new Error("This browser doesn't support notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them for Repcraft in your phone's Settings → Notifications.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(`${SYNC_URL}/v1/push/key`).catch(() => null);
    if (!r?.ok) throw new Error("Couldn't reach the server. Check your connection and try again.");
    const { publicKey } = (await r.json()) as { publicKey: string };
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  localStorage.setItem(SUB_KEY, JSON.stringify(sub.toJSON()));
  useSettings.getState().set({ restNotifications: true });
}

export async function disableRestNotifications() {
  useSettings.getState().set({ restNotifications: false });
  const sub = savedSubscription();
  if (sub?.endpoint) await cancel(sub.endpoint);
}

function post(path: string, body: unknown) {
  // keepalive lets the request finish while the phone suspends the page.
  return fetch(SYNC_URL + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
const cancel = (endpoint: string) => post("/v1/push/cancel", { endpoint });

/*
 * When the notification is booked: as soon as a rest starts (the phone is in your hand and online,
 * so the request gets through), and again on leaving the app in case the time changed. While you're
 * looking at the app it's cancelled just before the rest ends, so you're never pinged on top of the
 * in-app timer; leaving the app again books it again.
 */
let booked: number | null = null;
let guard: ReturnType<typeof setTimeout> | null = null;
const visible = () => document.visibilityState === "visible";
const subIfOn = () => (useSettings.getState().restNotifications ? savedSubscription() : null);

function book(endsAt: number, label: string) {
  const sub = subIfOn();
  if (!sub?.endpoint || endsAt - Date.now() < 1500) return;
  booked = endsAt;
  void post("/v1/push/schedule", { subscription: sub, at: endsAt, title: "Rest is over", body: label ? `${label}: time for your next set.` : "Time for your next set." });
}
function unbook() {
  const sub = savedSubscription();
  if (guard) { clearTimeout(guard); guard = null; }
  if (booked === null || !sub?.endpoint) { booked = null; return; }
  booked = null;
  void cancel(sub.endpoint);
}
/** While the app is on screen, drop the notification ~2 s before the rest ends. */
function armGuard(endsAt: number) {
  if (guard) clearTimeout(guard);
  guard = setTimeout(() => { guard = null; if (visible() && booked !== null) unbook(); }, Math.max(0, endsAt - Date.now() - 2500));
}

function onTimer(endsAt: number | null, label: string) {
  if (!subIfOn()) return;
  if (!endsAt) { unbook(); return; }
  if (booked !== endsAt) book(endsAt, label);
  if (visible()) armGuard(endsAt);
}

function onVisibility() {
  if (!subIfOn()) return;
  const { endsAt, label } = useRestTimer.getState();
  if (document.visibilityState === "hidden") {
    if (guard) { clearTimeout(guard); guard = null; }
    if (endsAt && booked !== endsAt) book(endsAt, label);
  } else if (booked !== null) {
    unbook();
  }
}

/** After turning notifications on mid-rest: book the rest that's already running. */
export function bookCurrentRest() {
  const { endsAt, label } = useRestTimer.getState();
  booked = null;
  onTimer(endsAt, label);
}

let started = false;
export function startRestNotifications() {
  if (started || typeof document === "undefined") return;
  started = true;
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", () => { if (document.visibilityState !== "hidden") return; onVisibility(); });
  useRestTimer.subscribe((s, prev) => { if (s.endsAt !== prev.endsAt) onTimer(s.endsAt, s.label); });
}
