import type { Pace, Style } from "./types";

/** The first version of "Ma patte": bold narrow titles, clean captions, one warm accent (the trail's orange). */
export const DEFAULT_STYLE: Style = {
  version: 1,
  note: "Première version",
  updatedAt: 0,
  font: { titleWidth: 72, titleWeight: 860, textWidth: 100, textWeight: 700, uppercaseTitles: true },
  colors: { text: "#FFFFFF", accent: "#FF8A3D", box: "#0D1F24", stroke: "#000000" },
  caption: { box: "none", y: 0.72, size: 0.066, anim: "words", maxChars: 32 },
  hook: { y: 0.3, size: 0.11, anim: "punch", hold: 2.4 },
  label: { template: "Jour {jour} · Te Araroa", show: true },
  pacing: { hookLen: 1.6, minCut: 0.9, maxCut: 2.6, beatsPerCut: 2 },
  motion: { zoom: 0.07, transition: "cut", flashOnDrop: true },
  grade: { contrast: 1.06, saturation: 1.08, warmth: 0.15 },
};

/** How the chosen pace bends the style's cut lengths. */
export function pacing(style: Style, pace: Pace) {
  const k = pace === "calme" ? 1.45 : pace === "nerveux" ? 0.68 : 1;
  const beats = pace === "calme" ? style.pacing.beatsPerCut * 2 : pace === "nerveux" ? Math.max(1, style.pacing.beatsPerCut / 2) : style.pacing.beatsPerCut;
  return {
    hookLen: style.pacing.hookLen * (pace === "nerveux" ? 0.8 : 1),
    minCut: style.pacing.minCut * k,
    maxCut: style.pacing.maxCut * k,
    beatsPerCut: beats,
  };
}

/** A style read from outside (a file from Claude, an old version) is completed with the defaults, field by field. */
export function normalizeStyle(raw: unknown): Style {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const merge = <T extends object>(base: T, v: unknown): T => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const out = { ...base } as Record<string, unknown>;
    for (const k of Object.keys(base)) {
      const b = (base as Record<string, unknown>)[k];
      const x = o[k];
      if (x === undefined || x === null) continue;
      if (typeof b === "number" && typeof x === "number" && Number.isFinite(x)) out[k] = x;
      else if (typeof b === "string" && typeof x === "string") out[k] = x;
      else if (typeof b === "boolean" && typeof x === "boolean") out[k] = x;
    }
    return out as T;
  };
  return {
    version: typeof r.version === "number" ? r.version : 1,
    note: typeof r.note === "string" ? r.note : "",
    updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : Date.now(),
    font: merge(DEFAULT_STYLE.font, r.font),
    colors: merge(DEFAULT_STYLE.colors, r.colors),
    caption: merge(DEFAULT_STYLE.caption, r.caption),
    hook: merge(DEFAULT_STYLE.hook, r.hook),
    label: merge(DEFAULT_STYLE.label, r.label),
    pacing: merge(DEFAULT_STYLE.pacing, r.pacing),
    motion: merge(DEFAULT_STYLE.motion, r.motion),
    grade: merge(DEFAULT_STYLE.grade, r.grade),
  };
}

export function labelText(style: Style, day?: number): string {
  if (!style.label.show || !day) return "";
  return style.label.template.replace("{jour}", String(day));
}

/** Day of the trek for a date (the walk starts at Ship Cove on 20 December 2026). */
export function trekDay(date = new Date()): number | undefined {
  const start = Date.UTC(2026, 11, 20);
  const d = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000) + 1;
  return d >= 1 && d <= 200 ? d : undefined;
}
