/**
 * The app's looks (themes). Each sets the colour tokens used across the app, a body and a heading
 * font and a corner radius. "Original" keeps the first design and follows the light/dark setting.
 * All colour pairs were checked for readable contrast (text 4.5:1 or better).
 */
export type FontKey = "system" | "inter" | "space" | "oswald" | "fraunces" | "nunito" | "mono" | "playfair" | "dmsans" | "poppins" | "montserrat" | "cormorant" | "jost" | "archivo";

export type Palette = Record<"background" | "surface" | "surface-2" | "surface-3" | "border" | "foreground" | "muted" | "accent" | "accent-soft" | "accent-foreground" | "success" | "success-soft" | "warning" | "danger" | "drop" | "nav", string>;

export interface Look {
  id: string;
  name: string;
  tag: string;
  /** null: follows the Light/Dark/Auto setting (Original only). */
  dark: boolean | null;
  font: FontKey;
  heading: FontKey;
  radius: number;
  upper: boolean;
  outline: boolean;
  colors: Palette;
  /** Font for numbers (weights, reps, times). Defaults to the body font. */
  numeric?: FontKey;
  /** Heading width, for fonts with a width axis (100 = normal). */
  headingWidth?: number;
  /** Cinematic grade on exercise photos and covers: darker, cooler shadows, less colour, film grain. */
  photoGrade?: boolean;
  /** Light variant, for a look that follows the light/dark setting. */
  colorsLight?: Palette;
}

export const FONTS: { key: FontKey; name: string; css: string }[] = [
  { key: "system", name: "System (SF Pro)", css: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  { key: "inter", name: "Inter", css: "var(--f-inter), system-ui, sans-serif" },
  { key: "space", name: "Space Grotesk", css: "var(--f-space), system-ui, sans-serif" },
  { key: "dmsans", name: "DM Sans", css: "var(--f-dmsans), system-ui, sans-serif" },
  { key: "poppins", name: "Poppins", css: "var(--f-poppins), system-ui, sans-serif" },
  { key: "montserrat", name: "Montserrat", css: "var(--f-montserrat), system-ui, sans-serif" },
  { key: "nunito", name: "Nunito", css: "var(--f-nunito), system-ui, sans-serif" },
  { key: "jost", name: "Jost", css: "var(--f-jost), system-ui, sans-serif" },
  { key: "archivo", name: "Archivo Expanded", css: "var(--f-archivo), system-ui, sans-serif" },
  { key: "oswald", name: "Oswald", css: "var(--f-oswald), Impact, sans-serif" },
  { key: "mono", name: "JetBrains Mono", css: "var(--f-mono), ui-monospace, monospace" },
  { key: "fraunces", name: "Fraunces", css: "var(--f-fraunces), Georgia, serif" },
  { key: "playfair", name: "Playfair Display", css: "var(--f-playfair), Georgia, serif" },
  { key: "cormorant", name: "Cormorant Garamond", css: "var(--f-cormorant), Georgia, serif" },
];

const ORIGINAL_DARK: Palette = { background: "#000000", surface: "#151518", "surface-2": "#1f1f23", "surface-3": "#2a2a30", border: "#26262b", foreground: "#f5f5f7", muted: "#8e8e98", accent: "#4d7cff", "accent-soft": "#4d7cff26", "accent-foreground": "#ffffff", success: "#30c46c", "success-soft": "#30c46c24", warning: "#f5b524", danger: "#ff5c5c", drop: "#b07cf0", nav: "#0e0e10eb" };
const ORIGINAL_LIGHT: Palette = { background: "#f2f2f7", surface: "#ffffff", "surface-2": "#f2f2f7", "surface-3": "#e5e5ea", border: "#e3e3e8", foreground: "#0b0b0f", muted: "#6b6b76", accent: "#3366ff", "accent-soft": "#3366ff1f", "accent-foreground": "#ffffff", success: "#22a559", "success-soft": "#22a5591f", warning: "#e8a300", danger: "#e5484d", drop: "#8e4ec6", nav: "#ffffffeb" };

export const LOOKS: Look[] = [
  { id: "original", name: "Original", tag: "The first Repcraft design. Follows light or dark mode", dark: null, font: "system", heading: "system", radius: 16, upper: false, outline: false, colors: ORIGINAL_DARK, colorsLight: ORIGINAL_LIGHT },
  {id: "volt", name: "Volt", tag: "For the hardcore bodybuilder chasing the pump", dark: true, font: "space", heading: "space", radius: 12, upper: false, outline: false, colors: {"background": "#050505", "surface": "#121212", "surface-2": "#1c1c1c", "surface-3": "#272727", "border": "#262626", "foreground": "#f4f4f0", "muted": "#8f8f88", "accent": "#c4f82a", "accent-soft": "#c4f82a24", "accent-foreground": "#0a0a0a", "success": "#2ed3a0", "success-soft": "#2ed3a024", "warning": "#ffb627", "danger": "#ff5470", "drop": "#b38cff", "nav": "#0a0a0aeb"}},
  {id: "iron", name: "Iron", tag: "For the powerlifter who lives for heavy singles", dark: true, font: "inter", heading: "oswald", radius: 14, upper: true, outline: false, colors: {"background": "#0f0c0a", "surface": "#1b1613", "surface-2": "#261f1b", "surface-3": "#332a24", "border": "#2e2621", "foreground": "#f7efe8", "muted": "#a3948a", "accent": "#ff6a2b", "accent-soft": "#ff6a2b26", "accent-foreground": "#1a0d05", "success": "#3cc47a", "success-soft": "#3cc47a24", "warning": "#ffc14d", "danger": "#ff4d6d", "drop": "#c08cff", "nav": "#120e0ceb"}},
  {id: "zen", name: "Zen", tag: "For the calm lifter training for health and headspace", dark: true, font: "inter", heading: "inter", radius: 22, upper: false, outline: false, colors: {"background": "#06121f", "surface": "#0d1e30", "surface-2": "#14283e", "surface-3": "#1c344d", "border": "#1b3149", "foreground": "#e8f1fa", "muted": "#8aa2ba", "accent": "#2dd4bf", "accent-soft": "#2dd4bf24", "accent-foreground": "#04201c", "success": "#4ade80", "success-soft": "#4ade8022", "warning": "#fbbf24", "danger": "#fb7185", "drop": "#a78bfa", "nav": "#081627eb"}},
  {id: "classic", name: "Classic", tag: "For the old-school logbook traditionalist", dark: false, font: "inter", heading: "fraunces", radius: 8, upper: false, outline: true, colors: {"background": "#f4efe6", "surface": "#fbf8f2", "surface-2": "#efe8dc", "surface-3": "#e4dccd", "border": "#d9cfbe", "foreground": "#1d1a16", "muted": "#6f675c", "accent": "#2f6b4f", "accent-soft": "#2f6b4f1f", "accent-foreground": "#ffffff", "success": "#24734a", "success-soft": "#24734a1c", "warning": "#b7791f", "danger": "#b9382f", "drop": "#7b4fb0", "nav": "#fbf8f2f0"}},
  {id: "glow", name: "Glow", tag: "For the social, fun-first gym-goer", dark: false, font: "nunito", heading: "nunito", radius: 26, upper: false, outline: false, colors: {"background": "#fbf2f7", "surface": "#ffffff", "surface-2": "#f6e8f1", "surface-3": "#efdcea", "border": "#f0dcea", "foreground": "#2a1730", "muted": "#7a6382", "accent": "#c026a3", "accent-soft": "#c026a31c", "accent-foreground": "#ffffff", "success": "#0d7f51", "success-soft": "#0d7f511c", "warning": "#d98a00", "danger": "#e0355b", "drop": "#7c4ddb", "nav": "#ffffffeb"}},
  {id: "lab", name: "Lab", tag: "For the science-based lifter who tracks every number", dark: true, font: "mono", heading: "mono", radius: 4, upper: false, outline: true, colors: {"background": "#000000", "surface": "#0b0b0b", "surface-2": "#151515", "surface-3": "#202020", "border": "#2a2a2a", "foreground": "#e9e6df", "muted": "#8b877e", "accent": "#ffb000", "accent-soft": "#ffb00022", "accent-foreground": "#000000", "success": "#5bd75b", "success-soft": "#5bd75b20", "warning": "#ffd75e", "danger": "#ff5f56", "drop": "#c792ea", "nav": "#000000f0"}},
  {id: "lilac", name: "Lilac", tag: "For the reformer-and-matcha girl", dark: false, font: "dmsans", heading: "playfair", radius: 24, upper: false, outline: false, colors: {"background": "#f6f1f8", "surface": "#fffcff", "surface-2": "#efe6f3", "surface-3": "#e4d8ea", "border": "#e6dbec", "foreground": "#2b2233", "muted": "#76687f", "accent": "#7a52b8", "accent-soft": "#7a52b81c", "accent-foreground": "#ffffff", "success": "#2f7d5b", "success-soft": "#2f7d5b1c", "warning": "#b27512", "danger": "#c23b5a", "drop": "#5a5fd0", "nav": "#fffcffeb"}},
  {id: "sunset", name: "Sunset", tag: "For the cardio queen who never skips her incline walk", dark: false, font: "poppins", heading: "poppins", radius: 20, upper: false, outline: false, colors: {"background": "#fff3ec", "surface": "#ffffff", "surface-2": "#ffe8dc", "surface-3": "#fbd9c8", "border": "#f6dccd", "foreground": "#33201a", "muted": "#7d6156", "accent": "#c73e24", "accent-soft": "#c73e241c", "accent-foreground": "#ffffff", "success": "#21805a", "success-soft": "#21805a1c", "warning": "#b8720c", "danger": "#c42f45", "drop": "#8a4cc9", "nav": "#ffffffeb"}},
  {id: "baddie", name: "Baddie", tag: "For the girl who lifts heavy and looks good doing it", dark: true, font: "montserrat", heading: "montserrat", radius: 14, upper: true, outline: false, colors: {"background": "#08060a", "surface": "#151117", "surface-2": "#201a23", "surface-3": "#2b232f", "border": "#2a222d", "foreground": "#fbf2f7", "muted": "#a8949f", "accent": "#ff3fa4", "accent-soft": "#ff3fa426", "accent-foreground": "#1a0410", "success": "#3dd68c", "success-soft": "#3dd68c22", "warning": "#ffc24d", "danger": "#ff5b6e", "drop": "#b98cff", "nav": "#0d0a0feb"}},
  {id: "latte", name: "Latte", tag: "For the that-girl 7am workout", dark: false, font: "jost", heading: "cormorant", radius: 18, upper: false, outline: false, colors: {"background": "#f4efe9", "surface": "#fffcf8", "surface-2": "#ede5db", "surface-3": "#e2d7ca", "border": "#e3d9cc", "foreground": "#2a231d", "muted": "#73685d", "accent": "#7d5d45", "accent-soft": "#7d5d451c", "accent-foreground": "#ffffff", "success": "#3d7a56", "success-soft": "#3d7a561c", "warning": "#a86f16", "danger": "#b23f37", "drop": "#7056a8", "nav": "#fffcf8f0"}},
  {id: "onyx", name: "Onyx", tag: "For the lifter who trains in the dark and lets the work speak", dark: true, font: "inter", heading: "archivo", numeric: "mono", headingWidth: 125, photoGrade: true, radius: 6, upper: true, outline: true, colors: {"background": "#06080b", "surface": "#0e1216", "surface-2": "#151a20", "surface-3": "#1e252d", "border": "#1d242c", "foreground": "#ece5d8", "muted": "#8e959d", "accent": "#e6dac3", "accent-soft": "#e6dac31c", "accent-foreground": "#0b0d10", "success": "#7cc69a", "success-soft": "#7cc69a1f", "warning": "#d9a560", "danger": "#e5735f", "drop": "#a99ad8", "nav": "#06080bf0"}},
];

export const ACCENTS = ["#4d7cff", "#2dd4bf", "#30c46c", "#c4f82a", "#ffb000", "#ff6a2b", "#ff3fa4", "#c026a3", "#7a52b8", "#e5484d", "#7d5d45", "#111111"];

export function getLook(id: string | null | undefined): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[0];
}
