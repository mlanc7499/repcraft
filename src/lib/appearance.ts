/**
 * Turns the appearance settings (look + fine-tuning) into CSS variables on <html>.
 * The result is also cached in localStorage so the inline script in the layout can apply it
 * before first paint, without a flash of the wrong theme.
 */
import { FONTS, getLook, type FontKey, type Palette } from "./looks";

export const APPEARANCE_CACHE_KEY = "repcraft-appearance";

export interface AppearanceSettings {
  look: string;
  theme: "dark" | "light" | "system";
  accent: string | null;
  font: FontKey | null;
  headingFont: FontKey | null;
  radius: number | null;
  upperHeadings: boolean | null;
  outlineCards: boolean | null;
}

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const x = lum(a.slice(0, 7)), y = lum(b.slice(0, 7));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Whether an accent colour is readable as text and as a button on the look's cards. */
export function accentWorks(accent: string, palette: Palette) {
  return contrast(accent, palette.surface) >= 3;
}

export function resolvePalette(s: AppearanceSettings, systemDark: boolean): { palette: Palette; dark: boolean } {
  const look = getLook(s.look);
  const dark = look.dark ?? (s.theme === "dark" || (s.theme === "system" && systemDark));
  const base = look.dark === null && !dark && look.colorsLight ? look.colorsLight : look.colors;
  const palette = { ...base };
  if (s.accent && accentWorks(s.accent, base)) {
    palette.accent = s.accent;
    palette["accent-soft"] = s.accent + (dark ? "26" : "1f");
    palette["accent-foreground"] = contrast("#ffffff", s.accent) >= contrast("#0a0a0a", s.accent) ? "#ffffff" : "#0a0a0a";
  }
  return { palette, dark };
}

export function computeAppearance(s: AppearanceSettings, systemDark: boolean) {
  const look = getLook(s.look);
  const { palette, dark } = resolvePalette(s, systemDark);
  const font = FONTS.find((f) => f.key === (s.font ?? look.font)) ?? FONTS[0];
  const heading = FONTS.find((f) => f.key === (s.headingFont ?? look.heading)) ?? font;
  const r = s.radius ?? look.radius;
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(palette)) vars[`--${k}`] = v;
  vars["--font-body"] = font.css;
  vars["--font-heading"] = heading.css;
  vars["--radius-lg"] = `${Math.round(r * 0.5)}px`;
  vars["--radius-xl"] = `${Math.round(r * 0.75)}px`;
  vars["--radius-2xl"] = `${r}px`;
  vars["--radius-3xl"] = `${Math.round(r * 1.5)}px`;
  const upper = s.upperHeadings ?? look.upper;
  vars["--heading-case"] = upper ? "uppercase" : "none";
  vars["--heading-spacing"] = upper ? (look.headingWidth && look.headingWidth > 100 ? "-0.01em" : "0.02em") : "normal";
  vars["--heading-width"] = s.headingFont && s.headingFont !== look.heading ? "100%" : `${look.headingWidth ?? 100}%`;
  const numeric = look.numeric && !s.font ? FONTS.find((f) => f.key === look.numeric) : null;
  vars["--font-numeric"] = numeric ? numeric.css : "inherit";
  return { vars, dark, outline: s.outlineCards ?? look.outline, grade: !!look.photoGrade, themeColor: palette.background };
}

export type ComputedAppearance = ReturnType<typeof computeAppearance>;

export function applyAppearance(a: ComputedAppearance) {
  const el = document.documentElement;
  for (const [k, v] of Object.entries(a.vars)) el.style.setProperty(k, v);
  el.classList.toggle("dark", a.dark);
  el.style.colorScheme = a.dark ? "dark" : "light";
  if (a.outline) el.setAttribute("data-outline", ""); else el.removeAttribute("data-outline");
  if (a.grade) el.setAttribute("data-grade", ""); else el.removeAttribute("data-grade");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", a.themeColor);
  try { localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(a)); } catch { /* storage full or blocked */ }
}

/** Inline, dependency-free version of applyAppearance for the pre-paint script. */
export const PREPAINT_SCRIPT = `try{var a=JSON.parse(localStorage.getItem('${APPEARANCE_CACHE_KEY}')||'null');var e=document.documentElement;if(a){for(var k in a.vars)e.style.setProperty(k,a.vars[k]);e.classList.toggle('dark',!!a.dark);e.style.colorScheme=a.dark?'dark':'light';if(a.outline)e.setAttribute('data-outline','');if(a.grade)e.setAttribute('data-grade','');var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',a.themeColor)}else{var s=JSON.parse(localStorage.getItem('repcraft-settings')||'{}').state||{};var t=s.theme||'dark';e.classList.toggle('dark',t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))}}catch(x){document.documentElement.classList.add('dark')}`;
