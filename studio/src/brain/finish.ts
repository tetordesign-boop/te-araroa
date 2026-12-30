// The video as Ewan cut it in CapCut (its cut, its colours, his voice, its shape): it stays as it is. Rushs puts on it
// what Claude sent: subtitles, motion design, himself (the little chibi), sound effects and music (claude.ts), and the
// pauses he asked for, when the picture waits for him to finish explaining.

import type { Edit, Project, Rush, Segment, SfxCue, Show } from "../types";
import { uid } from "./edit";

/** the projects this version opens (the automatic montages of the first versions are only listed, to be deleted) */
export const isFinish = (p: Project | null | undefined) => p?.mode === "finish";

export const SHOW: Show = { captions: true, motion: true, sfx: true, music: true, lang: "both" };

/** The size of the finished file: the video's own shape, its short side 1080 (its long side at most 1920). */
export function finishSize(r: Pick<Rush, "width" | "height">): { w: number; h: number } {
  const w0 = Math.max(2, r.width), h0 = Math.max(2, r.height);
  const portrait = h0 >= w0;
  let short = 1080, long = Math.round((1080 * Math.max(w0, h0)) / Math.min(w0, h0));
  if (long > 1920) { short = Math.round((1920 * Math.min(w0, h0)) / Math.max(w0, h0)); long = 1920; }
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return portrait ? { w: even(short), h: even(long) } : { w: even(long), h: even(short) };
}
export function outSize(p: Project): { w: number; h: number } {
  const r = p.rushes[0];
  return r ? finishSize(r) : { w: 1080, h: 1920 };
}

export interface Pause { at: number; len: number }
/** The whole video, cut only by the pauses (`at`: s in the video). */
export function piecesOf(r: Rush, pauses: Pause[] = []): Segment[] {
  const out: Segment[] = [];
  let from = 0;
  for (const p of [...pauses].sort((a, b) => a.at - b.at)) {
    const at = Math.max(0, Math.min(r.duration - 0.05, p.at));
    if (at - from > 0.05) { out.push({ id: uid(), rushId: r.id, in: from, out: at }); from = at; }
    out.push({ id: uid(), rushId: r.id, in: at, out: at, hold: p.len });
  }
  out.push({ id: uid(), rushId: r.id, in: from, out: r.duration });
  return out;
}

/** A video just added: whole, nothing on it yet. */
export const freshEdit = (r: Rush): Edit => ({ segments: piecesOf(r), texts: [], subs: [], motion: [], sfx: [], show: { ...SHOW } });

/** What is shown over the picture: only what's switched on, the subtitles in the language chosen (French; English; or
 * both, the English under the French). */
export function visibleTexts(p: Project) {
  const show = p.edit.show ?? SHOW;
  if (!show.captions) return p.edit.texts.filter((t) => t.kind !== "caption");
  const lang = show.lang ?? "both";
  return p.edit.texts.map((t) => {
    if (t.kind !== "caption") return t;
    if (lang === "fr") return t.en === undefined ? t : { ...t, en: undefined };
    if (lang === "en") return t.en ? { ...t, text: t.en, en: undefined } : t;
    return t;
  });
}
export const visibleSubs = (p: Project) => ((p.edit.show ?? SHOW).captions ? p.edit.subs ?? [] : []);
/** whether some subtitles have their English */
export const hasEnglish = (p: Project) => p.edit.texts.some((t) => t.kind === "caption" && !!t.en) || !!p.edit.subs?.some((s) => !!s.en);
export const visibleMotion = (p: Project) => ((p.edit.show ?? SHOW).motion === false ? [] : p.edit.motion ?? []);
const vol = (v: number | undefined) => Math.max(0, Math.min(1.5, v ?? 1));
/** Claude's voice: its cues are the kit's "bot-…" */
export const isVoice = (c: SfxCue) => c.kind.startsWith("bot-");
/** the sounds to play, at their final gain (the effects' volume, or Claude's voice's) */
export function audibleSfx(p: Project): SfxCue[] {
  if ((p.edit.show ?? SHOW).sfx === false) return [];
  const fx = 0.8 * vol(p.edit.sfxGain), bot = 0.8 * vol(p.edit.botGain);
  return (p.edit.sfx ?? []).map((c) => ({ ...c, gain: c.gain * (isVoice(c) ? bot : fx) })).filter((c) => c.gain > 0);
}
/** is his own song in what plays? */
export const withSong = (p: Project) => !!p.edit.music?.song?.key && (p.edit.show ?? SHOW).music !== false && (p.edit.show ?? SHOW).song !== false;
/** the music to play: its copy on the phone (with his song when he has picked it), and its volume */
export function audibleMusic(p: Project): { key: string; gain: number } | null {
  const m = p.edit.music;
  if (!m?.key || (p.edit.show ?? SHOW).music === false) return null;
  const gain = vol(p.edit.musicGain);
  return gain > 0 ? { key: withSong(p) ? m.song!.key! : m.key, gain } : null;
}
