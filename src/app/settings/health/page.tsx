"use client";
import * as React from "react";
import { Check, Copy, HeartPulse } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Card, SectionTitle } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/store/settings";
import { HEALTH_SHORTCUT_NAME, isIOS } from "@/lib/health";

const STEPS: React.ReactNode[] = [
  <>Open the <b>Shortcuts</b> app and tap <b>+</b> to make a new shortcut.</>,
  <>Tap the name at the top and call it exactly <b>{HEALTH_SHORTCUT_NAME}</b>.</>,
  <>Tap <b>Search Actions</b>, find <b>Get Numbers from Input</b> and add it. Make sure it says “Get numbers from <b>Shortcut Input</b>”.</>,
  <>Search for <b>Log Workout</b> (under Health) and add it below.</>,
  <>In Log Workout, set the type to <b>Traditional Strength Training</b>.</>,
  <>Tap the <b>duration</b>, choose <b>Select Variable</b>, tap <b>Numbers</b>, and set the unit to <b>minutes</b>.</>,
  <>If it asks for calories, enter <b>0</b>. Repcraft doesn’t estimate calories, because any number it gave would be a guess.</>,
  <>Tap <b>Done</b>. The first time it runs, allow Shortcuts to write workouts to Health.</>,
];

export default function HealthPage() {
  const s = useSettings();
  const [copied, setCopied] = React.useState(false);
  const [ios, setIos] = React.useState(true);
  React.useEffect(() => setIos(isIOS()), []);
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
          <p className="mt-3 text-[12px] text-muted">Action names can differ slightly between iOS versions.</p>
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
          <p>• Only the workout’s length goes to Health: no exercises, sets or weights.</p>
          <p>• Past workouts can be sent from their ••• menu.</p>
        </Card>
      </PageBody>
    </>
  );
}
