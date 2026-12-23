"use client";
import * as React from "react";
import { Check, RotateCcw } from "lucide-react";
import { PageBody, PageHeader } from "@/components/page";
import { Card, Segmented, SectionTitle } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { LookGrid } from "@/components/look-picker";
import { useSettings, type Theme } from "@/store/settings";
import { ACCENTS, FONTS, getLook } from "@/lib/looks";
import { accentWorks, resolvePalette } from "@/lib/appearance";
import { cn } from "@/lib/utils";

const CORNERS = [{ label: "Sharp", value: 4 }, { label: "Soft", value: 12 }, { label: "Round", value: 18 }, { label: "Bubbly", value: 26 }];

function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-2.5">
      <div><div className="text-[15px]">{label}</div>{sub && <div className="text-[12px] text-muted">{sub}</div>}</div>
      {children}
    </div>
  );
}

export default function AppearancePage() {
  const s = useSettings();
  const look = getLook(s.look);
  const [systemDark, setSystemDark] = React.useState(true);
  React.useEffect(() => setSystemDark(window.matchMedia("(prefers-color-scheme: dark)").matches), []);
  const { palette: base } = resolvePalette({ ...s, accent: null }, systemDark);
  const tuned = s.accent || s.font || s.headingFont || s.radius != null || s.upperHeadings != null || s.outlineCards != null;
  const resetTuning = () => s.set({ accent: null, font: null, headingFont: null, radius: null, upperHeadings: null, outlineCards: null });
  const radius = s.radius ?? look.radius;

  return (
    <>
      <PageHeader title="Customize" back />
      <PageBody>
        <SectionTitle className="mt-2">Look</SectionTitle>
        <LookGrid value={s.look} onChange={(id) => s.set({ look: id })} systemDark={systemDark} />

        {look.dark === null && (
          <Card className="mt-3">
            <Row label="Mode"><Segmented className="w-52" value={s.theme} onChange={(v: Theme) => s.set({ theme: v })} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "Auto" }]} /></Row>
          </Card>
        )}

        <SectionTitle action={tuned ? <button onClick={resetTuning} className="flex items-center gap-1 text-[13px] font-semibold text-accent" data-testid="reset-tuning"><RotateCcw className="h-3.5 w-3.5" /> Use {look.name} defaults</button> : undefined}>Fine-tune</SectionTitle>
        <Card className="divide-y divide-border">
          <div className="px-4 py-3">
            <div className="mb-2 text-[15px]">Accent color</div>
            <div className="flex flex-wrap gap-2.5">
              <button aria-label={`${look.name} default`} onClick={() => s.set({ accent: null })} className={cn("grid h-9 w-9 place-items-center rounded-full ring-2 ring-offset-2 ring-offset-surface", !s.accent ? "ring-foreground" : "ring-transparent")} style={{ background: base.accent }}>
                {!s.accent && <Check className="h-4 w-4" style={{ color: base["accent-foreground"] }} strokeWidth={3} />}
              </button>
              {ACCENTS.filter((a) => a.toLowerCase() !== base.accent.toLowerCase()).map((a) => {
                const ok = accentWorks(a, base);
                return (
                  <button key={a} aria-label={`Accent ${a}`} disabled={!ok} onClick={() => s.set({ accent: a })} data-testid={`accent-${a.slice(1)}`}
                    className={cn("h-9 w-9 rounded-full ring-2 ring-offset-2 ring-offset-surface disabled:opacity-20", s.accent === a ? "ring-foreground" : "ring-transparent")} style={{ background: a }} />
                );
              })}
            </div>
            <p className="mt-2 text-[12px] text-muted">Faded colors are too hard to read on this look.</p>
          </div>
          <Row label="Font">
            <select aria-label="Font" className="h-9 max-w-[11rem] rounded-xl bg-surface-2 px-3 text-[14px]" value={s.font ?? look.font} onChange={(e) => s.set({ font: e.target.value as never })}>
              {FONTS.map((f) => <option key={f.key} value={f.key}>{f.name}{f.key === look.font ? " (look default)" : ""}</option>)}
            </select>
          </Row>
          <Row label="Heading font">
            <select aria-label="Heading font" className="h-9 max-w-[11rem] rounded-xl bg-surface-2 px-3 text-[14px]" value={s.headingFont ?? look.heading} onChange={(e) => s.set({ headingFont: e.target.value as never })}>
              {FONTS.map((f) => <option key={f.key} value={f.key}>{f.name}{f.key === look.heading ? " (look default)" : ""}</option>)}
            </select>
          </Row>
          <div className="px-4 py-3">
            <div className="mb-2 text-[15px]">Corners</div>
            <div className="grid grid-cols-4 gap-2">
              {CORNERS.map((c) => (
                <button key={c.value} onClick={() => s.set({ radius: c.value })} className={cn("flex flex-col items-center gap-1.5 border-2 bg-surface-2 py-2.5 text-[12px]", radius === c.value ? "border-accent" : "border-transparent")} style={{ borderRadius: c.value }} data-testid={`corners-${c.label.toLowerCase()}`}>
                  <span className="h-6 w-8 border-2 border-foreground/60" style={{ borderRadius: c.value / 2.2 }} />{c.label}
                </button>
              ))}
            </div>
          </div>
          <Row label="All-caps headings"><Switch checked={s.upperHeadings ?? look.upper} onCheckedChange={(v) => s.set({ upperHeadings: v })} /></Row>
          <Row label="Outlined cards" sub="A thin border around every card"><Switch checked={s.outlineCards ?? look.outline} onCheckedChange={(v) => s.set({ outlineCards: v })} /></Row>
        </Card>
        <p className="px-2 pt-3 text-center text-[12px] text-muted">Changes apply instantly and are saved on this device.</p>
      </PageBody>
    </>
  );
}
