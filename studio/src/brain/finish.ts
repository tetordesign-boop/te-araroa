// Finish mode: a video Ewan already edited in CapCut comes in whole and stays as it is (its cut, its colours, its
// sound, its shape); Rushs only puts on it what CapCut can't do for him: the subtitles, the motion design and the
// sound effects, which Claude writes from its sound and a few of its pictures (claude.ts, "Envoyer à Claude").

import type { Edit, Project, Rush, Style } from "../types";
import { uid } from "./montage";

export const isFinish = (p: Project | null | undefined) => p?.mode === "finish";

/** The size of the finished file: the video's own shape, its short side 1080 (its long side at most 1920). */
export function finishSize(r: Pick<Rush, "width" | "height">): { w: number; h: number } {
  const w0 = Math.max(2, r.width), h0 = Math.max(2, r.height);
  const portrait = h0 >= w0;
  let short = 1080, long = Math.round((1080 * Math.max(w0, h0)) / Math.min(w0, h0));
  if (long > 1920) { short = Math.round((1920 * Math.min(w0, h0)) / Math.max(w0, h0)); long = 1920; }
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return portrait ? { w: even(short), h: even(long) } : { w: even(long), h: even(short) };
}

/** The output size of a project: its own for a finished video, else the short's 1080×1920. */
export function outSize(p: Project): { w: number; h: number } {
  const r = isFinish(p) ? p.rushes[0] : null;
  return r ? finishSize(r) : { w: 1080, h: 1920 };
}

/** The finished video as the montage: one piece, the whole of it, nothing moved; what Claude sent is kept. */
export function finishEdit(r: Rush, prev?: Edit): Edit {
  return {
    segments: [{ id: uid(), rushId: r.id, in: 0, out: r.duration, zoomFrom: 1, zoomTo: 1, focusX: 0.5, enter: "cut" }],
    texts: prev?.texts.filter((t) => t.kind !== "label") ?? [],
    motion: prev?.motion ?? [],
    sfx: prev?.sfx ?? [],
    show: prev?.show ?? { captions: true, motion: true, sfx: true, lang: "both" },
    clipVolume: 1,
    musicVolume: 0,
  };
}

/** A finished video keeps its own colours: "Ma patte"'s grade isn't applied to it. */
export function pictureStyle(style: Style, p: Project): Style {
  return isFinish(p) ? { ...style, grade: { contrast: 1, saturation: 1, warmth: 0 } } : style;
}

/** What is shown over the picture: in finish mode, only what's switched on, the subtitles in the language chosen
 * (French; English; or both, the English under the French). */
export function visibleTexts(p: Project) {
  const show = p.edit.show;
  if (!isFinish(p) || !show) return p.edit.texts;
  if (!show.captions) return p.edit.texts.filter((t) => t.kind !== "caption");
  const lang = show.lang ?? "both";
  return p.edit.texts.map((t) => {
    if (t.kind !== "caption") return t;
    if (lang === "fr") return t.en === undefined ? t : { ...t, en: undefined };
    if (lang === "en") return t.en ? { ...t, text: t.en, en: undefined } : t;
    return t;
  });
}
/** whether some subtitles have their English */
export const hasEnglish = (p: Project) => p.edit.texts.some((t) => t.kind === "caption" && !!t.en);
export function visibleMotion(p: Project) {
  return isFinish(p) && p.edit.show?.motion === false ? [] : p.edit.motion ?? [];
}
export function audibleSfx(p: Project) {
  return isFinish(p) && p.edit.show?.sfx === false ? [] : p.edit.sfx ?? [];
}
