"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Toaster, toast } from "sonner";
import { ChartNoAxesColumn, Dumbbell, House, UserRound, ChevronUp } from "lucide-react";
import { useStore } from "zustand";
import { ensureSeeded } from "@/lib/repo";
import { maybeAutoBackup } from "@/lib/backup";
import { useSettings } from "@/store/settings";
import { applyAppearance, computeAppearance } from "@/lib/appearance";
import { getLook } from "@/lib/looks";
import { Onboarding } from "@/components/onboarding";
import { db } from "@/lib/db";
import { startSync } from "@/lib/sync";
import { startRestNotifications } from "@/lib/notify";
import { activeWorkoutStore } from "@/store/workout";
import { remainingSeconds, useRestTimer } from "@/store/timer";
import { beep, haptic, setHapticsEnabled, unlockAudio } from "@/lib/haptics";
import { formatClock } from "@/lib/units";
import { useHydrated, useNow } from "@/lib/hooks";
import { ConfirmProvider } from "@/components/ui/dialog";
import { cn, BASE_PATH } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" || p.startsWith("/workouts") },
  { href: "/workout", label: "Workout", icon: Dumbbell, match: (p: string) => p.startsWith("/workout") && !p.startsWith("/workouts") || p.startsWith("/routine") || p.startsWith("/programs") || p.startsWith("/exercise") },
  { href: "/progress", label: "Progress", icon: ChartNoAxesColumn, match: (p: string) => p.startsWith("/progress") },
  { href: "/profile", label: "Profile", icon: UserRound, match: (p: string) => p.startsWith("/profile") || p.startsWith("/settings") || p.startsWith("/social") },
];

/** Routes that take over the full screen (no tab bar). */
const FULLSCREEN = ["/workout/active", "/workouts/edit", "/routine/edit"];

function strip(p: string) {
  let s = BASE_PATH && p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length) || "/" : p;
  if (s.length > 1 && s.endsWith("/")) s = s.slice(0, -1);
  return s;
}

function useAppearance() {
  const s = useSettings();
  const { look, theme, accent, font, headingFont, radius, upperHeadings, outlineCards } = s;
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyAppearance(computeAppearance({ look, theme, accent, font, headingFont, radius, upperHeadings, outlineCards }, mq.matches));
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [look, theme, accent, font, headingFont, radius, upperHeadings, outlineCards]);
}

function BottomNav({ path }: { path: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-nav pb-safe backdrop-blur-xl" aria-label="Main">
      <div className="mx-auto grid h-[56px] max-w-lg grid-cols-4">
        {TABS.map((t) => {
          const active = t.match(path);
          const Icon = t.icon;
          return (
            <Link
              key={t.href}
              href={t.href}
              onClick={() => haptic(5)}
              className={cn("flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium", active ? "text-accent" : "text-muted")}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="h-[24px] w-[24px]" strokeWidth={active ? 2.4 : 1.9} />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Floating bar shown on every tab while a workout is in progress. */
function ActiveWorkoutBar({ withNav }: { withNav: boolean }) {
  const draft = useStore(activeWorkoutStore, (s) => s.draft);
  const now = useNow(1000, !!draft);
  const endsAt = useRestTimer((s) => s.endsAt);
  const router = useRouter();
  if (!draft) return null;
  const rest = remainingSeconds(endsAt, now);
  return (
    <button
      onClick={() => router.push("/workout/active")}
      data-testid="active-workout-bar"
      className={cn(
        "fixed inset-x-0 z-40 mx-auto flex w-[calc(100%-1rem)] max-w-[30rem] items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-2.5 text-left shadow-lg",
        withNav ? "bottom-[calc(64px+env(safe-area-inset-bottom))]" : "bottom-[calc(12px+env(safe-area-inset-bottom))]",
      )}
    >
      <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" /></span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold">{draft.name}</div>
        <div className="text-[12px] text-muted tabular">
          {formatClock((now - draft.startedAt) / 1000)}
          {rest > 0 && <span className="ml-2 text-accent">Rest {formatClock(rest)}</span>}
        </div>
      </div>
      <span className="flex items-center gap-1 text-[13px] font-semibold text-accent">Resume <ChevronUp className="h-4 w-4" /></span>
    </button>
  );
}

/** Fires sound/vibration exactly once when the rest timer reaches zero (from any screen). */
function RestTimerWatcher() {
  const endsAt = useRestTimer((s) => s.endsAt);
  const { timerSound, vibration } = useSettings();
  React.useEffect(() => {
    if (!endsAt) return;
    const ms = endsAt - Date.now();
    const fire = () => {
      if (useRestTimer.getState().endsAt !== endsAt) return;
      useRestTimer.getState().skip();
      if (vibration) haptic([200, 100, 200]);
      if (timerSound) beep(3);
      if (document.visibilityState === "visible") toast("Rest complete – time for your next set", { duration: 2500 });
    };
    if (ms <= 0) {
      // Timer ended while the app was closed/backgrounded: clear silently.
      useRestTimer.getState().skip();
      return;
    }
    const t = setTimeout(fire, ms);
    return () => clearTimeout(t);
  }, [endsAt, timerSound, vibration]);
  return null;
}

/**
 * Registers the service worker and offers a refresh when a new version has been installed.
 * The worker activates new versions right away; the page still runs the old code until reloaded.
 */
function watchForUpdates() {
  const sw = navigator.serviceWorker;
  const hadController = !!sw.controller; // false on the very first visit: nothing to update from
  let shown = false;
  sw.addEventListener("controllerchange", () => {
    if (!hadController || shown) return;
    shown = true;
    toast("A new version of Repcraft is ready", {
      id: "app-update",
      duration: Infinity,
      action: { label: "Refresh", onClick: () => location.reload() },
    });
  });
  sw.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
    .then((reg) => {
      // Phones rarely check for updates on their own while the app stays open in the background.
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    })
    .catch((e) => console.warn("SW registration failed", e));
}

function useAppInit(setReady: (v: boolean) => void) {
  const autoBackup = useSettings((s) => s.autoBackup);
  const vibration = useSettings((s) => s.vibration);
  React.useEffect(() => setHapticsEnabled(vibration), [vibration]);
  React.useEffect(() => {
    let cancelled = false;
    ensureSeeded()
      .then(async () => {
        // People who used Repcraft before the welcome screen existed already set it up: skip it.
        if (!useSettings.getState().onboarded && (await db.workouts.count()) > 0) useSettings.getState().set({ onboarded: true });
      })
      .catch((e) => {
        console.error(e);
        toast.error("Could not open the local database. Private browsing mode may block storage.");
      })
      .finally(() => {
        if (cancelled) return;
        startSync();
        startRestNotifications();
        setReady(true);
      });
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      watchForUpdates();
    }
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => { cancelled = true; };
  }, [setReady]);
  React.useEffect(() => {
    if (!autoBackup) return;
    const t = setTimeout(() => maybeAutoBackup().catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, [autoBackup]);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const [ready, setReady] = React.useState(false);
  const pathname = strip(usePathname() || "/");
  useAppearance();
  useAppInit(setReady);
  const full = FULLSCREEN.some((p) => pathname.startsWith(p));
  const theme = useSettings((s) => s.theme);
  const onboarded = useSettings((s) => s.onboarded);
  const lookDark = getLook(useSettings((s) => s.look)).dark;
  const toastTheme = lookDark === null ? (theme === "system" ? "system" : theme) : lookDark ? "dark" : "light";

  if (!hydrated || !ready) {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <div className="h-12 w-12 animate-pulse rounded-2xl bg-accent/80" />
      </div>
    );
  }
  if (!onboarded) return <Onboarding />;
  return (
    <ConfirmProvider>
      <div className="min-h-dvh">{children}</div>
      {!full && <BottomNav path={pathname} />}
      {pathname !== "/workout/active" && <ActiveWorkoutBar withNav={!full} />}
      <RestTimerWatcher />
      <Toaster position="bottom-center" theme={toastTheme} closeButton={false} duration={2800} toastOptions={{ classNames: { toast: "!bg-surface !text-foreground !border-border !rounded-2xl !shadow-lg", description: "!text-muted", success: "[&_[data-title]]:!text-success", error: "[&_[data-title]]:!text-danger" } }} offset={{ bottom: "calc(env(safe-area-inset-bottom) + 140px)" }} mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 140px)" }} />
    </ConfirmProvider>
  );
}
