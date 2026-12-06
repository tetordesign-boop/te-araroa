import type { Pace, Style } from "./types";

/**
 * "Ma patte" as it starts: the mixed-type look of the three shorts Ewan picked (December 2026). Small white Poppins for
 * the little words, heavy Poppins for the big ones, a serif italic in the trail's orange with a glow for the word that
 * carries the feeling, words that arrive one by one out of a blur. Warm, slightly soft picture.
 */
export const DEFAULT_STYLE: Style = {
  version: 1,
  note: "Première version",
  updatedAt: 0,
  text: { mode: "mix", align: "center", glow: 0.8, gradient: true },
  font: { titleWidth: 72, titleWeight: 860, textWidth: 100, textWeight: 700, uppercaseTitles: false },
  colors: { text: "#FFFFFF", accent: "#FF8A3D", box: "#0D1F24", stroke: "#000000", highlight: "#FFC63D" },
  caption: { box: "none", y: 0.64, size: 0.1, anim: "build", maxChars: 32 },
  hook: { y: 0.26, size: 0.14, anim: "build", hold: 2.6 },
  label: { template: "Jour {jour} · Te Araroa", show: true },
  pacing: { hookLen: 1.6, minCut: 0.9, maxCut: 2.6, beatsPerCut: 2 },
  motion: { zoom: 0.06, transition: "cut", flashOnDrop: true },
  grade: { contrast: 1.04, saturation: 0.96, warmth: 0.25 },
};

/** The look of v1 (one face, outlined captions), kept for whoever prefers it. */
export const CLASSIC_TEXT: Pick<Style, "text" | "font" | "caption" | "hook"> = {
  text: { mode: "classic", align: "center", glow: 0, gradient: false },
  font: { titleWidth: 72, titleWeight: 860, textWidth: 100, textWeight: 700, uppercaseTitles: true },
  caption: { box: "none", y: 0.72, size: 0.066, anim: "words", maxChars: 32 },
  hook: { y: 0.3, size: 0.11, anim: "punch", hold: 2.4 },
};

/**
 * A style saved before the mixed type existed (no "text" field): the new look is offered as the next version, with
 * Ewan's own colour and label kept. Returns null when there is nothing to do.
 */
export function upgradeStyle(raw: unknown, latestVersion: number): Style | null {
  if (!raw || typeof raw !== "object" || "text" in (raw as object)) return null;
  const old = normalizeStyle(raw);
  return {
    ...DEFAULT_STYLE,
    version: latestVersion + 1,
    note: "Texte mixte, inspiré de tes 3 TikToks",
    updatedAt: Date.now(),
    colors: { ...DEFAULT_STYLE.colors, accent: old.colors.accent },
    label: old.label,
    pacing: old.pacing,
  };
}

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
    text: (() => {
      const t = merge(DEFAULT_STYLE.text, r.text);
      return { ...t, mode: t.mode === "classic" ? "classic" : "mix", align: t.align === "left" ? "left" : "center" } as Style["text"];
    })(),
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
