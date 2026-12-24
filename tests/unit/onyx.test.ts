import { describe, expect, it } from "vitest";
import { getLook, LOOKS } from "@/lib/looks";
import { computeAppearance, contrast } from "@/lib/appearance";

const base = { theme: "dark" as const, accent: null, font: null, headingFont: null, radius: null, upperHeadings: null, outlineCards: null };

describe("Onyx look", () => {
  const onyx = getLook("onyx");
  it("is in the list and readable", () => {
    expect(LOOKS.map((l) => l.id)).toContain("onyx");
    const c = onyx.colors;
    for (const bg of [c.background, c.surface, c["surface-2"]]) {
      expect(contrast(c.foreground, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.muted, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c["accent-foreground"], c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accent, c.surface)).toBeGreaterThanOrEqual(4.5);
    for (const k of ["success", "warning", "danger"] as const) expect(contrast(c[k], c.surface)).toBeGreaterThanOrEqual(4.5);
  });
  it("turns on the photo grade, expanded headings and mono numbers; other looks don't", () => {
    const a = computeAppearance({ ...base, look: "onyx" }, true);
    expect(a.grade).toBe(true);
    expect(a.vars["--heading-width"]).toBe("125%");
    expect(a.vars["--font-numeric"]).toContain("--f-mono");
    const o = computeAppearance({ ...base, look: "original" }, true);
    expect(o.grade).toBe(false);
    expect(o.vars["--heading-width"]).toBe("100%");
    expect(o.vars["--font-numeric"]).toBe("inherit");
  });
  it("drops the expanded width when you pick another heading font", () => {
    expect(computeAppearance({ ...base, look: "onyx", headingFont: "oswald" }, true).vars["--heading-width"]).toBe("100%");
  });
});
