"use client";
import * as React from "react";
import { toast } from "sonner";
import { Bell, Timer } from "lucide-react";
import { useSettings } from "@/store/settings";
import { bookCurrentRest, enableRestNotifications, notifySupport } from "@/lib/notify";
import { useNow } from "@/lib/hooks";
import { remainingSeconds, useRestTimer } from "@/store/timer";
import { formatClock } from "@/lib/units";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** Rest countdown with -15 / +15 / Skip. Rendered at the bottom of the workout logger. */
export function RestTimerBar({ className }: { className?: string }) {
  const { endsAt, total, adjust, skip } = useRestTimer();
  const now = useNow(250, !!endsAt);
  const notifyOn = useSettings((s) => s.restNotifications);
  const [canAsk, setCanAsk] = React.useState(false);
  React.useEffect(() => { setCanAsk(notifySupport() === "ok" && localStorage.getItem("repcraft-notify-asked") !== "1"); }, []);
  const askNotify = async () => {
    localStorage.setItem("repcraft-notify-asked", "1");
    setCanAsk(false);
    try { await enableRestNotifications(); bookCurrentRest(); toast.success("You'll get a notification when rest ends, even with the phone locked."); }
    catch (e) { toast.error((e as Error).message); }
  };
  const rem = remainingSeconds(endsAt, now);
  if (!endsAt || rem <= 0) return null;
  const pct = total > 0 ? Math.min(100, ((total - rem) / total) * 100) : 0;
  return (
    <div className={cn("fixed inset-x-0 bottom-0 z-40 pb-safe", className)} data-testid="rest-timer">
      <div className="mx-auto max-w-lg px-2 pb-2">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
          <div className="h-1 bg-surface-3"><div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} /></div>
          <div className="flex items-center gap-2 px-3 py-2.5">
            <Timer className="h-5 w-5 text-accent" />
            <div className="min-w-16 text-[22px] font-bold tabular" aria-live="polite" data-testid="rest-remaining">{formatClock(rem)}</div>
            <div className="flex-1" />
            {!notifyOn && canAsk && (
              <button aria-label="Notify me when rest ends" className="grid h-10 w-10 place-items-center rounded-xl bg-surface-2 text-accent" onClick={askNotify} data-testid="rest-notify-ask"><Bell className="h-4 w-4" /></button>
            )}
            <button className="h-10 rounded-xl bg-surface-2 px-3 text-sm font-semibold" onClick={() => { haptic(); adjust(-15); }}>-15</button>
            <button className="h-10 rounded-xl bg-surface-2 px-3 text-sm font-semibold" onClick={() => { haptic(); adjust(15); }}>+15</button>
            <button className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-white" onClick={() => { haptic(); skip(); }}>Skip</button>
          </div>
        </div>
      </div>
    </div>
  );
}
