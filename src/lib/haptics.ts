/**
 * Haptic feedback where supported.
 * - Android/Chrome: Vibration API.
 * - iOS Safari 17.4+: toggling a native <input type="checkbox" switch> produces a system haptic tick.
 *   (The Vibration API is not available on iOS.)
 */
let iosSwitch: HTMLLabelElement | null = null;
let enabled = true;
export function setHapticsEnabled(v: boolean) { enabled = v; }

export function haptic(pattern: number | number[] = 10) {
  if (!enabled || typeof window === "undefined") return;
  try {
    if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
      return;
    }
    if (!iosSwitch) {
      const label = document.createElement("label");
      label.ariaHidden = "true";
      label.style.display = "none";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("switch", "");
      label.appendChild(input);
      document.body.appendChild(label);
      iosSwitch = label;
    }
    iosSwitch.click();
  } catch {
    /* no haptics available */
  }
}

let ctx: AudioContext | null = null;
/** Must be called from a user gesture once so that later timer sounds can play on iOS. */
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch { /* ignore */ }
}
export function beep(times = 3) {
  try {
    unlockAudio();
    if (!ctx) return;
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = i === times - 1 ? 1320 : 880;
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    }
  } catch { /* ignore */ }
}
