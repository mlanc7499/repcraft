"use client";
import * as React from "react";
import { ArrowRight, Check, Download, EllipsisVertical, Plus, Share, SquarePlus, Smartphone } from "lucide-react";
import { Logo } from "@/components/logo";
import { LookGrid } from "@/components/look-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { useSettings } from "@/store/settings";
import { getProfile, setProfile } from "@/lib/repo";
import { cn } from "@/lib/utils";
import { AccountSheet } from "@/components/account-sheet";
import { BodyDetailsForm } from "@/components/body-details-form";
import { saveBodyDetails } from "@/lib/repo";

type Platform = "ios-safari" | "ios-other" | "android" | "desktop";

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|GSA|Instagram|FBAN|FBAV/.test(ua) ? "ios-other" : "ios-safari";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-surface p-3.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-bold text-accent-foreground">{n}</span>
      <div className="pt-0.5 text-[15px] leading-snug">{children}</div>
    </li>
  );
}
const Key = ({ children }: { children: React.ReactNode }) => <span className="mx-0.5 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-1.5 py-0.5 align-middle text-[13px] font-semibold">{children}</span>;

function InstallSteps({ platform, prompt, onInstalled }: { platform: Platform; prompt: InstallPromptEvent | null; onInstalled: () => void }) {
  if (platform === "ios-other") {
    return (
      <ol className="space-y-2.5">
        <Step n={1}>On iPhone, only <b>Safari</b> can add web apps to your Home Screen. Tap <Key>Copy link</Key> below, then open Safari and paste it.</Step>
        <Step n={2}>In Safari, tap <Key><Share className="h-3.5 w-3.5" /> Share</Key> and choose <Key><SquarePlus className="h-3.5 w-3.5" /> Add to Home Screen</Key>.</Step>
      </ol>
    );
  }
  if (platform === "ios-safari") {
    return (
      <ol className="space-y-2.5">
        <Step n={1}>Tap <Key><Share className="h-3.5 w-3.5" /> Share</Key> in Safari&apos;s toolbar. It&apos;s at the bottom of the screen, or the top on iPad. If you only see <Key>•••</Key>, tap that first.</Step>
        <Step n={2}>Scroll down and tap <Key><SquarePlus className="h-3.5 w-3.5" /> Add to Home Screen</Key>.</Step>
        <Step n={3}>Make sure <b>Open as Web App</b> is on, then tap <Key>Add</Key>.</Step>
        <Step n={4}>Open <b>Repcraft</b> from your Home Screen. It runs full screen and works offline.</Step>
      </ol>
    );
  }
  if (platform === "android") {
    return (
      <div className="space-y-3">
        {prompt && (
          <Button className="w-full" size="lg" data-testid="install-now" onClick={async () => { await prompt.prompt(); const c = await prompt.userChoice; if (c.outcome === "accepted") onInstalled(); }}>
            <Download className="h-4 w-4" /> Install Repcraft
          </Button>
        )}
        <ol className="space-y-2.5">
          <Step n={1}>{prompt ? "Or tap" : "Tap"} <Key><EllipsisVertical className="h-3.5 w-3.5" /></Key> in the top-right corner of Chrome.</Step>
          <Step n={2}>Tap <Key><Plus className="h-3.5 w-3.5" /> Add to Home screen</Key> or <Key>Install app</Key>, then <Key>Install</Key>.</Step>
          <Step n={3}>Open <b>Repcraft</b> from your Home Screen or app drawer.</Step>
        </ol>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {prompt && <Button className="w-full" size="lg" onClick={() => prompt.prompt()}><Download className="h-4 w-4" /> Install Repcraft</Button>}
      <ol className="space-y-2.5">
        <Step n={1}>Repcraft is made for your phone. Open <b>this page&apos;s address</b> on your phone to add it to your Home Screen.</Step>
        <Step n={2}>On a computer, Chrome and Edge can install it too: click the install icon at the right end of the address bar.</Step>
      </ol>
    </div>
  );
}

const STEPS = ["welcome", "install", "profile", "body", "look"] as const;
type StepId = (typeof STEPS)[number];

export function Onboarding() {
  const s = useSettings();
  const [standalone] = React.useState(isStandalone);
  const [platform, setPlatform] = React.useState<Platform>("desktop");
  const [prompt, setPrompt] = React.useState<InstallPromptEvent | null>(null);
  const [step, setStep] = React.useState<StepId>("welcome");
  const [name, setName] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  const [signingIn, setSigningIn] = React.useState(false);

  React.useEffect(() => {
    setPlatform(detectPlatform());
    // US, Liberia and Myanmar use imperial units; start there if this device's region is one of them.
    const region = (navigator.language.split("-")[1] || "").toUpperCase();
    if (["US", "LR", "MM"].includes(region)) useSettings.getState().set({ weightUnit: "lbs", distanceUnit: "mi", lengthUnit: "in" });
    getProfile().then((p) => p.name && p.name !== "Athlete" && setName(p.name)).catch(() => {});
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPromptEvent); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const steps = STEPS.filter((x) => !(standalone && x === "install"));
  const idx = steps.indexOf(step);
  const next = () => setStep(steps[Math.min(idx + 1, steps.length - 1)]);
  const finish = async () => {
    const p = await getProfile();
    await setProfile({ ...p, name: name.trim() || p.name || "Athlete" });
    s.set({ onboarded: true });
    window.scrollTo(0, 0);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-[calc(env(safe-area-inset-top)+20px)]" data-testid="onboarding">
      {step !== "welcome" && (
        <div className="mb-6 flex gap-1.5" aria-hidden>
          {steps.slice(1).map((x, i) => <span key={x} className={cn("h-1 flex-1 rounded-full", i < idx ? "bg-accent" : "bg-surface-3")} />)}
        </div>
      )}

      {step === "welcome" && (
        <div className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Logo size={112} className="drop-shadow-xl" />
            <h1 className="mt-6 text-[40px] font-extrabold leading-none tracking-tight">Repcraft</h1>
            <p className="mt-3 max-w-[18rem] text-[17px] text-muted">The free workout tracker. Log every set, follow your routines, watch yourself get stronger.</p>
            <ul className="mt-8 w-full space-y-2.5 text-left">
              {[
                ["100% free", "No subscriptions, no paywalls, no ads."],
                ["No account needed", "Your workouts stay on your phone. Nobody else can see them."],
                ["Works offline", "Log at the gym even with no signal."],
              ].map(([t, d]) => (
                <li key={t} className="flex items-start gap-3 rounded-2xl bg-surface p-3.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success-soft text-success"><Check className="h-4 w-4" strokeWidth={3} /></span>
                  <div><div className="text-[15px] font-semibold">{t}</div><div className="text-[13px] text-muted">{d}</div></div>
                </li>
              ))}
            </ul>
          </div>
          <Button size="lg" className="mt-8 w-full" onClick={next} data-testid="onboarding-start">Get started <ArrowRight className="h-4 w-4" /></Button>
          <button className="mt-4 text-[15px] font-semibold text-accent" onClick={() => setSigningIn(true)} data-testid="onboarding-sign-in">Already have an account? Sign in</button>
          <AccountSheet open={signingIn} mode="signin" onOpenChange={setSigningIn} onSignedIn={() => {
            // Your account brings back your workouts, profile, units and look.
            s.set({ onboarded: true });
          }} />
        </div>
      )}

      {step === "install" && (
        <div className="flex flex-1 flex-col">
          <div className="flex-1">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent"><Smartphone className="h-6 w-6" /></span>
            <h2 className="mt-4 text-[28px] font-bold leading-tight">Add it to your Home Screen</h2>
            <p className="mb-5 mt-1.5 text-[15px] text-muted">It opens like a normal app: full screen, with its own icon, and it works offline. It takes 10 seconds.</p>
            <InstallSteps platform={platform} prompt={prompt} onInstalled={next} />
            {platform === "ios-other" && (
              <Button variant="secondary" className="mt-3 w-full" onClick={async () => { await navigator.clipboard?.writeText(location.href).catch(() => {}); setCopied(true); }}>
                {copied ? <><Check className="h-4 w-4" /> Copied, now open Safari</> : "Copy link"}
              </Button>
            )}
            <p className="mt-4 text-[12px] text-muted">Your data lives in the browser you use. If you start in the browser and add Repcraft to your Home Screen later, your workouts won&apos;t carry over on iPhone. Use Settings → Export backup to move them.</p>
          </div>
          <Button size="lg" className="mt-6 w-full" onClick={next} data-testid="onboarding-skip-install">{platform === "desktop" ? "Continue" : "Continue in the browser for now"}</Button>
        </div>
      )}

      {step === "profile" && (
        <div className="flex flex-1 flex-col">
          <div className="flex-1 space-y-6">
            <div>
              <h2 className="text-[28px] font-bold leading-tight">Make it yours</h2>
              <p className="mt-1.5 text-[15px] text-muted">This stays on this device. You can change it any time in Settings.</p>
            </div>
            <div>
              <label htmlFor="ob-name" className="mb-1.5 block text-[13px] font-semibold text-muted">Your name</label>
              <Input id="ob-name" autoComplete="given-name" placeholder="What should we call you?" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between"><span className="text-[15px]">Weight</span><Segmented className="w-40" value={s.weightUnit} onChange={(v) => s.set({ weightUnit: v })} options={[{ value: "lbs", label: "lbs" }, { value: "kg", label: "kg" }]} /></div>
              <div className="flex items-center justify-between"><span className="text-[15px]">Distance</span><Segmented className="w-40" value={s.distanceUnit} onChange={(v) => s.set({ distanceUnit: v })} options={[{ value: "mi", label: "miles" }, { value: "km", label: "km" }]} /></div>
              <div className="flex items-center justify-between"><span className="text-[15px]">Body</span><Segmented className="w-40" value={s.lengthUnit} onChange={(v) => s.set({ lengthUnit: v })} options={[{ value: "in", label: "in" }, { value: "cm", label: "cm" }]} /></div>
            </div>
          </div>
          <Button size="lg" className="mt-6 w-full" onClick={next} data-testid="onboarding-profile-next">Continue <ArrowRight className="h-4 w-4" /></Button>
        </div>
      )}

      {step === "body" && (
        <div className="flex flex-1 flex-col">
          <div className="mb-5">
            <h2 className="text-[28px] font-bold leading-tight">About you</h2>
            <p className="mt-1.5 text-[15px] text-muted">Used for calorie estimates and your body weight chart. All optional, and you can change it any time in Profile.</p>
          </div>
          <BodyDetailsForm initial={{}} saveLabel="Continue" onSave={async (b) => { await saveBodyDetails(b); next(); }}
            secondary={<button className="w-full py-2 text-[15px] font-semibold text-accent" onClick={next} data-testid="body-skip">Skip for now</button>} />
        </div>
      )}

      {step === "look" && (
        <div className="flex flex-1 flex-col">
          <div className="flex-1">
            <h2 className="text-[28px] font-bold leading-tight">Pick your look</h2>
            <p className="mb-4 mt-1.5 text-[15px] text-muted">The app changes as you tap. You can fine-tune colors and fonts later in Settings.</p>
            <LookGrid value={s.look} onChange={(id) => s.set({ look: id })} />
          </div>
          <div className="sticky bottom-0 -mx-5 mt-4 bg-gradient-to-t from-background via-background to-transparent px-5 pb-1 pt-6">
            <Button size="lg" className="w-full" onClick={finish} data-testid="onboarding-finish">Let&apos;s lift <ArrowRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
