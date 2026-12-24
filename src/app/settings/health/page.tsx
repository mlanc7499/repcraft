"use client";
import * as React from "react";
import { AlertTriangle, Check, Copy, HeartPulse, Play } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Card, SectionTitle } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/store/settings";
import { HEALTH_SHORTCUT_NAME, healthFix, isIOS, sendHealthTest } from "@/lib/health";

const STEPS: React.ReactNode[] = [
  <>Open the <b>Shortcuts</b> app and tap <b>+</b> to make a new shortcut.</>,
  <>Tap the name at the top and call it exactly <b>{HEALTH_SHORTCUT_NAME}</b>.</>,
  <>Tap <b>Search Actions</b>, find <b>Get Dictionary from Input</b> and add it. It should say “Get dictionary from <b>Shortcut Input</b>”.</>,
  <>Add <b>Get Dictionary Value</b>. Set it to get <b>Value</b> for key <b>minutes</b> in <b>Dictionary</b>.</>,
  <>Add another <b>Get Dictionary Value</b> for key <b>calories</b>. <b>Watch out:</b> Shortcuts fills its last blue word with “Dictionary Value” (the minutes). Tap that word → <b>Select Variable</b> → tap the <b>Get dictionary from Shortcut Input</b> step, so it ends in <b>Dictionary</b> like the step above.</>,
  <>Add <b>Log Workout</b> (under Health), set the type to <b>Traditional Strength Training</b>, then tap the <b>›</b> arrow to show its options.</>,
  <>Tap <b>Duration</b> → <b>Select Variable</b> → tap the <b>minutes</b> step. Set the unit to <b>minutes</b>.</>,
  <>Tap the calories (energy) field → <b>Select Variable</b> → tap the <b>calories</b> step.</>,
  <>Tap <b>Done</b>, then come back here and tap <b>Send a test workout</b> below. Don’t test with the ▶ button in Shortcuts: that runs it with nothing to log, so it always fails. Allow Shortcuts to write to Health when it asks.</>,
];

export default function HealthPage() {
  const s = useSettings();
  const [copied, setCopied] = React.useState(false);
  const [ios, setIos] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    setIos(isIOS());
    // Shortcuts opens this page with ?shortcut=error&errorMessage=... when the shortcut fails.
    const q = new URLSearchParams(window.location.search);
    if (q.get("shortcut") === "error") setError(q.get("errorMessage") || "No details given");
  }, []);
  const fix = error ? healthFix(error) : null;
  return (
    <>
      <PageHeader title="Apple Health" back />
      <PageBody>
        <Card className="p-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-danger/15 text-danger"><HeartPulse className="h-5 w-5" /></span>
            <p className="text-[14px] text-muted">
              Web apps can’t write to Apple Health directly, so Repcraft hands each workout to a small shortcut you set up once.
              It logs a <b className="text-foreground">Traditional Strength Training</b> workout with your workout’s length, and it shows up in Health and Fitness.
            </p>
          </div>
          {!ios && <p className="mt-3 rounded-xl bg-warning/10 px-3 py-2 text-[13px] text-warning">This only works on an iPhone or iPad.</p>}
        </Card>

        {error && fix && (
          <Card className="mt-3 border border-danger/40 p-4" data-testid="health-error">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <div className="min-w-0">
                <div className="text-[15px] font-semibold" data-testid="health-error-title">{fix.title}</div>
                <p className="mt-1 text-[14px] leading-snug">{fix.fix}</p>
                <p className="mt-2 break-words rounded-lg bg-surface-2 px-2.5 py-1.5 text-[12px] text-muted">Shortcuts said: “{error}”</p>
              </div>
            </div>
          </Card>
        )}

        <SectionTitle>1. Make the shortcut (once)</SectionTitle>
        <Card className="p-4">
          <ol className="space-y-3">
            {STEPS.map((step, i) => (
              <li key={i} className="flex gap-3 text-[14px] leading-snug">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-bold text-accent">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Button variant="secondary" className="mt-4 w-full" onClick={async () => { await navigator.clipboard?.writeText(HEALTH_SHORTCUT_NAME).catch(() => {}); setCopied(true); }}>
            {copied ? <><Check className="h-4 w-4" /> Name copied</> : <><Copy className="h-4 w-4" /> Copy the shortcut name</>}
          </Button>
          <Button className="mt-2 w-full" onClick={sendHealthTest} data-testid="health-test"><Play className="h-4 w-4 fill-current" /> Send a test workout</Button>
          <p className="mt-2 text-[12px] text-muted">The test logs a 1-minute strength workout to Health, which you can delete there. If the shortcut fails, Shortcuts brings you back to this page with what went wrong. That page may open in Safari instead of the Repcraft app.</p>
          <p className="mt-2 text-[12px] text-muted">Action names can differ slightly between iOS versions.</p>
        </Card>

        <SectionTitle>2. Turn it on</SectionTitle>
        <Card>
          <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0"><div className="text-[15px]">Send workouts to Apple Health</div><div className="text-[12px] text-muted">Adds a “Send to Apple Health” button when you finish a workout</div></div>
            <Switch checked={s.healthShortcut} onCheckedChange={(v) => s.set({ healthShortcut: v })} data-testid="health-toggle" />
          </div>
        </Card>

        <SectionTitle>Good to know</SectionTitle>
        <Card className="space-y-2 p-4 text-[13px] text-muted">
          <p>• Shortcuts opens for a moment each time. Swipe back to Repcraft when it’s done.</p>
          <p>• The length is exact, but Health may show the time you tapped the button rather than when you trained.</p>
          <p>• Only the workout’s length and estimated calories go to Health: no exercises, sets or weights. Calories are left out if you haven’t added your body weight in Profile.</p>
          <p>• Past workouts can be sent from their ••• menu.</p>
        </Card>
      </PageBody>
    </>
  );
}
