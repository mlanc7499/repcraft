"use client";
import { Check } from "lucide-react";
import { FONTS, LOOKS, type Look } from "@/lib/looks";
import { cn } from "@/lib/utils";

const fontCss = (k: string) => FONTS.find((f) => f.key === k)?.css;

/** A small, self-contained preview of a look, drawn in its own colours, fonts and corners. */
export function LookPreview({ look, systemDark = true }: { look: Look; systemDark?: boolean }) {
  const c = look.dark === null && !systemDark && look.colorsLight ? look.colorsLight : look.colors;
  const r = look.radius;
  return (
    <div className="p-2.5" style={{ background: c.background, fontFamily: fontCss(look.font), color: c.foreground }}>
      <div className="text-[15px] font-bold leading-tight" style={{ fontFamily: fontCss(look.heading), textTransform: look.upper ? "uppercase" : undefined }}>{look.name}</div>
      <div className="mt-2 p-2" style={{ background: c.surface, borderRadius: r * 0.75, boxShadow: look.outline ? `inset 0 0 0 1px ${c.border}` : undefined }}>
        <div className="flex h-8 items-end gap-1">
          {[40, 65, 50, 85, 70].map((h, i) => <div key={i} className="flex-1" style={{ height: `${h}%`, background: i === 3 ? c.accent : c["surface-3"], borderRadius: Math.min(4, r / 3) }} />)}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px]" style={{ color: c.muted }}>
          <span>12 sets</span>
          <span className="px-2 py-0.5 font-semibold" style={{ background: c.accent, color: c["accent-foreground"], borderRadius: r * 0.5 }}>Start</span>
        </div>
      </div>
    </div>
  );
}

export function LookGrid({ value, onChange, systemDark }: { value: string; onChange: (id: string) => void; systemDark?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Look">
      {LOOKS.map((l) => (
        <button
          key={l.id}
          role="radio"
          aria-checked={value === l.id}
          data-testid={`look-${l.id}`}
          onClick={() => onChange(l.id)}
          className={cn("relative overflow-hidden rounded-2xl text-left ring-2 transition", value === l.id ? "ring-accent" : "ring-transparent")}
        >
          <LookPreview look={l} systemDark={systemDark} />
          <div className="bg-surface px-2.5 py-1.5 text-[11px] leading-snug text-muted">{l.tag}</div>
          {value === l.id && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-accent text-accent-foreground"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
        </button>
      ))}
    </div>
  );
}
