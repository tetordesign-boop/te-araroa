import type { Pace, Style } from "./types";

/**
 * "Ma patte" as it starts (v3, December 2026): the look of the site's new art direction. Titles set like the site's
 * logo (italic capitals as wide as they go, their foot broken into slices, a red and a blue ghost), a small spaced-out
 * line under them, the phosphor green-blue and the trail's orange dot; one kind of subtitle, plain and cinematic.
 * Clean cuts, a slightly cool and contrasted picture.
 */
export const DEFAULT_STYLE: Style = {
  version: 1,
  note: "Première version",
  updatedAt: 0,
  text: { mode: "ecran", align: "center", glow: 0.6, gradient: false },
  font: { titleWidth: 125, titleWeight: 900, textWidth: 100, textWeight: 500, uppercaseTitles: true },
  colors: { text: "#F4FBF9", accent: "#22EFC8", box: "#030607", stroke: "#000000", highlight: "#FF5A0A" },
  caption: { box: "none", y: 0.74, size: 0.044, anim: "fade", maxChars: 42 },
  hook: { y: 0.36, size: 0.14, anim: "tube", hold: 2.8 },
  label: { template: "Jour {jour} · Te Araroa", show: true },
  pacing: { hookLen: 1.6, minCut: 0.9, maxCut: 2.6, beatsPerCut: 2 },
  motion: { zoom: 0.05, transition: "cut", flashOnDrop: false },
  grade: { contrast: 1.06, saturation: 0.92, warmth: -0.06 },
};

/** The v2 look (mixed type, from Ewan's three TikToks), kept to go back to it from the style page. */
export const MIX_TEXT: Pick<Style, "text" | "font" | "caption" | "hook" | "colors"> = {
  text: { mode: "mix", align: "center", glow: 0.8, gradient: true },
  font: { titleWidth: 72, titleWeight: 860, textWidth: 100, textWeight: 700, uppercaseTitles: false },
  colors: { text: "#FFFFFF", accent: "#FF8A3D", box: "#0D1F24", stroke: "#000000", highlight: "#FFC63D" },
  caption: { box: "none", y: 0.64, size: 0.1, anim: "build", maxChars: 32 },
  hook: { y: 0.26, size: 0.14, anim: "build", hold: 2.6 },
};

/** The text part of the new look, to switch to it from the style page. */
export const ECRAN_TEXT: Pick<Style, "text" | "font" | "caption" | "hook" | "colors"> = {
  text: DEFAULT_STYLE.text, font: DEFAULT_STYLE.font, colors: DEFAULT_STYLE.colors, caption: DEFAULT_STYLE.caption, hook: DEFAULT_STYLE.hook,
};

/** The look of v1 (one face, outlined captions), kept for whoever prefers it. */
export const CLASSIC_TEXT: Pick<Style, "text" | "font" | "caption" | "hook"> = {
  text: { mode: "classic", align: "center", glow: 0, gradient: false },
  font: { titleWidth: 72, titleWeight: 860, textWidth: 100, textWeight: 700, uppercaseTitles: true },
  caption: { box: "none", y: 0.72, size: 0.066, anim: "words", maxChars: 32 },
  hook: { y: 0.3, size: 0.11, anim: "punch", hold: 2.4 },
};

/**
 * The styles saved on the phone, and the version to add: the site's look (v3) once, for whoever never had it, with
 * Ewan's own pace and label kept. (Going back to an older version from the history is then his choice, and stays.)
 * Returns null when there is nothing to add.
 */
export function upgradeStyle(saved: Style[]): Style | null {
  if (!saved.length || saved.some((s) => s.text.mode === "ecran")) return null;
  const latest = saved.reduce((a, b) => (b.version > a.version ? b : a));
  return {
    ...DEFAULT_STYLE,
    version: latest.version + 1,
    note: "La DA du site : titres comme le logo, sous-titres sobres",
    updatedAt: Date.now(),
    label: latest.label,
    pacing: latest.pacing,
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
      return { ...t, mode: t.mode === "classic" || t.mode === "ecran" ? t.mode : "mix", align: t.align === "left" ? "left" : "center" } as Style["text"];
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

/** Day of the trek for a date (the walk starts at Ship Cove on 17 December 2026). */
export function trekDay(date = new Date()): number | undefined {
  const start = Date.UTC(2026, 11, 17);
  const d = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000) + 1;
  return d >= 1 && d <= 200 ? d : undefined;
}
