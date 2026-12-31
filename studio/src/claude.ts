// "Envoyer à Claude" / "Récupérer": the video itself never leaves the phone. Claude gets its sound and a few small
// pictures; what he sends back (subtitles, motion design, his own lines, sound effects, music) is checked here before
// it touches anything.

import type { BotLine, BotWay, DocShot, Edit, Matte, MotionKind, MotionLayer, MotionPin, Project, SfxCue, SfxKind, Sub, SubWord, TextAnim, TextKind, TextLayer, Song, Track } from "./types";
import { finishSize, isFinish, piecesOf, SHOW, type Pause } from "./brain/finish";
import { picturesOf, smallOf, soundOf, SPEECH_RATE, streamOf } from "./media/extract";
import { kitId } from "./media/sfx";
import { ICONS } from "./render/motion2";
import { KINDS3 } from "./render/motion3";
import { wav, zip, type ZipEntry } from "./media/zip";
import { uid } from "./brain/edit";
import { ACTS } from "./render/bot";
import { FX } from "./render/mots";
import { KINDS4, PICS } from "./render/motion4";
import { KINDS5 } from "./render/motion5";
import { KINDS6 } from "./render/motion6";
import { KINDS7 } from "./render/motion7";
import { KINDS8 } from "./render/motion8";
import { KINDS9 } from "./render/motion9";

const safeName = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "projet";

/** Share sheet on the phone (to send it in the Claude app), or a download elsewhere. */
export async function shareFile(file: File, title: string): Promise<"shared" | "downloaded" | "canceled"> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "canceled";
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}

/**
 * What Claude needs to finish the video, in one .zip shared into our conversation: the sound (audio.wav, 16 kHz mono), a picture every few seconds
 * (frames/), meta.json (its length, shape, where its cuts are), and a small copy of the video (petit.mp4) to cut him out
 * of the picture. The video itself stays on the phone.
 */
export async function makeFinishZip(project: Project, onProgress: (label: string, f: number) => void): Promise<File> {
  const r = project.rushes[0];
  if (!isFinish(project) || !r) throw new Error("Pas de vidéo dans ce projet");
  const every = Math.max(2, Math.ceil(r.duration / 90));
  const sound = await soundOf(r, (f) => onProgress("Je prends le son", f));
  const pics = await picturesOf(r, every, 360, (f) => onProgress("Je prends quelques images", f));
  const small = project.small === false ? null : await smallOf(r, (f) => onProgress("Je fais une petite copie pour les effets", f)).catch(() => null);
  const pad = (n: number) => String(n).padStart(4, "0");
  const frames = pics.map((p, i) => ({ t: p.t, file: `frames/${pad(i + 1)}_${p.t.toFixed(1)}s.jpg`, jpg: p.jpg }));
  const meta = {
    app: "Rushs", kind: "rushs-finish", v: 1,
    note: "Un montage d'Ewan (coupes et voix off) : à toi les sous-titres FR/EN, le motion, tes répliques, les sons et la musique (un fichier rushs-edit en retour).",
    project: { id: project.id, name: project.name, day: project.day ?? null, note: project.note ?? null },
    video: { id: r.id, name: r.name, duration: r.duration, width: r.width, height: r.height, out: finishSize(r), hasAudio: r.hasAudio, shotAt: r.shotAt, stream: await streamOf(r) },
    audio: sound ? { file: "audio.wav", rate: SPEECH_RATE, channels: 1 } : null,
    frames: frames.map(({ t, file }) => ({ t, file })),
    small: small ? { file: "petit.mp4" } : null,
    // how much the picture changes, every `step` s: the cuts of the edit stand out
    motion: r.analysis ? { step: r.analysis.step, values: r.analysis.motion.map((v) => Math.round(v * 1000) / 1000) } : null,
    madeAt: new Date().toISOString(),
  };
  const entries: ZipEntry[] = [{ name: "meta.json", data: new TextEncoder().encode(JSON.stringify(meta, null, 1)) }];
  if (sound) entries.push({ name: "audio.wav", data: wav(sound, SPEECH_RATE) });
  for (const f of frames) entries.push({ name: f.file, data: f.jpg });
  if (small) entries.push({ name: "petit.mp4", data: small });
  return new File([zip(entries)], `${safeName(project.name)}.rushs.zip`, { type: "application/zip" });
}

const KINDS: TextKind[] = ["hook", "caption", "label", "end"];
const MOTIONS: MotionKind[] = ["chip", "count", "map", "profile", "link", "pulse", "card", "tube", "title", "stat", "place", "route", "sticker", "impact", "cta", ...KINDS3, ...KINDS4, ...KINDS5, ...KINDS6, ...KINDS7, ...KINDS8, ...KINDS9, "doc"];
const fin = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined);
/** a line of [lng, lat] (at most 3000 points), or undefined */
function pathOf(v: unknown): number[][] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: number[][] = [];
  for (const q of v.slice(0, 3000)) {
    if (!Array.isArray(q) || q.length < 2) continue;
    const [lng, lat] = q as unknown[];
    // (a point off the globe is dropped, not moved)
    if (typeof lng === "number" && typeof lat === "number" && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) out.push([lng, lat]);
  }
  return out.length >= 2 ? out : undefined;
}
/** plain numbers, at most n (a scene's cues, its music, a point) */
function flatOf(v: unknown, n: number, lo: number, hi: number): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.slice(0, n).map((x) => fin(x, lo, hi)).filter((x): x is number => x !== undefined);
  return out.length ? out : undefined;
}
function linesOf(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 160));
  return out.length ? out : undefined;
}
function landOf(v: unknown): number[][][] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.slice(0, 200).map(pathOf).filter((x): x is number[][] => !!x);
  return out.length ? out : undefined;
}
function pinsOf(v: unknown): MotionPin[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: MotionPin[] = [];
  for (const q of v.slice(0, 16)) {
    if (!q || typeof q !== "object") continue;
    const o = q as Record<string, unknown>, at = Array.isArray(o.at) ? pathOf([o.at, o.at])?.[0] : undefined;
    if (!at || typeof o.text !== "string") continue;
    out.push({ at, text: o.text.slice(0, 60), tone: o.tone === "glacier" || o.tone === "water" ? o.tone : "marker", t: fin(o.t, 0, 600), h: fin(o.h, 0, 600), side: fin(o.side, -1, 1), rot: fin(o.rot, -7, 7) });
  }
  return out.length ? out : undefined;
}
function numsOf(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.slice(0, 3000).map((x) => fin(x, -500, 9000)).filter((x): x is number => x !== undefined);
  return out.length >= 2 ? out : undefined;
}
const ANIMS: TextAnim[] = ["none", "pop", "rise", "type", "words", "punch", "build", "slide", "tube", "fade"];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.slice(0, max) : undefined);

const times = (v: unknown, length: number): number => num(v, 0, length, 0);
const list = (v: unknown, n: number): Record<string, unknown>[] => (Array.isArray(v) ? v : []).slice(0, n).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
const WAYS: BotWay[] = ["left", "right", "bottom", "fall", "pop", "peek", "zip", "sac"];
const wayOf = (v: unknown) => (WAYS.includes(v as BotWay) ? (v as BotWay) : undefined);

/** Claude's lines and acts, in one of his appearances (times from its start) */
function sayOf(v: unknown): BotLine[] | undefined {
  const out = list(v, 24).filter((o) => str(o.fr, 220)).map((o) => ({ t: num(o.t, 0, 600, 0), end: fin(o.end, 0, 600), fr: str(o.fr, 220)!, en: str(o.en, 220), hot: str(o.hot, 80), speed: fin(o.speed, 0.4, 3), w: fin(o.w, 200, 980), over: o.over === true ? true : undefined, name: o.name === true ? true : undefined, tag: str(o.tag, 40) }));
  return out.length ? out : undefined;
}
function actsOf(v: unknown): { t: number; act: string; dir?: number }[] | undefined {
  const out = list(v, 60).filter((o) => (ACTS as readonly string[]).includes(String(o.act))).map((o) => ({ t: num(o.t, 0, 600, 0), act: String(o.act), dir: o.dir === -1 ? -1 : undefined })).sort((x, y) => x.t - y.t);
  return out.length ? out : undefined;
}
/** a word that becomes a label: where, until when */
function pinOf(v: unknown, length: number): SubWord["pin"] {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, x = fin(o.x, 0.05, 0.95), y = fin(o.y, 0.05, 0.9), until = fin(o.until, 0, length);
  return x === undefined || y === undefined || until === undefined ? undefined : { x, y, until, en: str(o.en, 60) };
}
function subsOf(v: unknown, length: number): Sub[] {
  const out: Sub[] = [];
  for (const o of list(v, 800)) {
    const start = times(o.start, length - 0.05), end = num(o.end, start + 0.1, length, Math.min(length, start + 2));
    const words: SubWord[] = list(o.words, 40).filter((w) => str(w.s, 60)).map((w) => ({ s: str(w.s, 60)!, t: num(w.t, start - 0.2, end, start), e: fin(w.e, 0, length), k: w.k === "hot" || w.k === "big" || w.k === "boom" ? w.k : undefined, fx: FX.find((f) => f === w.fx), pin: pinOf(w.pin, length) }));
    if (words.length) out.push({ id: typeof o.id === "string" && o.id ? o.id : uid(), start, end, words, en: str(o.en, 240), y: fin(o.y, 0.05, 0.95), look: o.look === "pile" ? "pile" : undefined });
  }
  return out;
}
/** the music's file, next to the pack: a plain name, nothing else */
function trackOf(v: unknown, length: number): Track | undefined {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, song = songOf(o.song, length);
  return typeof o.file === "string" && /^[\w-]+\.(m4a|mp3)$/.test(o.file) ? { file: o.file, title: str(o.title, 120) ?? "Musique", ...(song ? { song } : {}) } : undefined;
}
/** a loudness line: [time, dB], in order */
const levelsOf = (v: unknown): [number, number][] => (Array.isArray(v) ? v : []).slice(0, 2000).filter((l): l is [number, number] => Array.isArray(l) && l.length === 2 && l.every((x) => typeof x === "number" && Number.isFinite(x))).map(([t, db]): [number, number] => [t, Math.min(12, Math.max(-80, db))]).sort((a, b) => a[0] - b[0]);
/** his own song's parts, a minute at most in all: what TikTok allows */
function songOf(v: unknown, length: number): Song | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  let left = 60;
  const files = list(o.files, 6).filter((q) => str(q.title, 80)).map((q) => ({ title: str(q.title, 80)!, duration: fin(q.duration, 1, 3600) }));
  const parts = list(o.parts, 12).map((p) => { const at = num(p.at, 0, length, 0); return { from: num(p.from, 0, 3600, 0), at, end: num(p.end, at, length, at), in: fin(p.in, 0, 5), out: fin(p.out, 0, 5), ...(files.length > 1 && fin(p.file, 1, files.length - 1) ? { file: Math.round(p.file as number) } : {}) }; })
    .filter((p) => { const d = p.end - p.at; if (d < 0.2 || d > left) return false; left -= d; return true; });
  const levels = levelsOf(o.levels);
  return parts.length ? { title: str(o.title, 80) ?? "Ton morceau", parts, levels, duration: fin(o.duration, 1, 3600), ...(files.length > 1 ? { files } : {}) } : undefined;
}

/** the documentary cut's shots (their times on the timeline) */
function shotsOf(v: unknown, length: number): DocShot[] | undefined {
  const hex = (x: unknown) => (typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x : undefined), yes = (x: unknown) => (x === true ? true : undefined);
  const out = list(v, 80).map((o): DocShot => {
    const t = times(o.t, length), end = num(o.end, t + 0.05, length, Math.min(length, t + 2));
    return {
      t, end, look: o.look === "duo" ? "duo" : o.look === "object" ? "object" : "poster", tint: hex(o.tint), dark: yes(o.dark), object: o.object === "island" || o.object === "peaks" ? o.object : undefined, marks: flatOf(o.marks, 12, 0, length),
      color: yes(o.color), mono: yes(o.mono), cut: o.cut === false ? false : undefined, x: fin(o.x, -1, 1), y: fin(o.y, -1, 1), scale: fin(o.scale, 0.3, 3), lift: fin(o.lift, -0.5, 1), iris: fin(o.iris, 0, length), push: fin(o.push, -0.4, 0.8), drift: fin(o.drift, -0.5, 0.5),
      out: o.out === "whip" || o.out === "shatter" ? o.out : undefined, outLen: fin(o.outLen, 0.1, 2), at: flatOf(o.at, 2, 0, 1), en: str(o.en, 120), enY: fin(o.enY, 0, 1),
      words: list(o.words, 12).filter((w) => str(w.s, 40)).map((w) => ({ s: str(w.s, 40)!, t: num(w.t, 0, length, t), y: num(w.y, 0, 1.2, 0.3), x: fin(w.x, -0.5, 1.5), fit: fin(w.fit, 0.05, 2), high: fin(w.high, 0.02, 1), tall: fin(w.tall, 0.6, 3), until: fin(w.until, 0, length), front: yes(w.front), tone: w.tone === "ink" || w.tone === "light" || w.tone === "tint" ? w.tone : undefined, from: fin(w.from, -1e7, 1e7), to: fin(w.to, -1e7, 1e7), len: fin(w.len, 0.05, 20) })),
    };
  }).sort((a, b) => a.t - b.t);
  return out.length ? out : undefined;
}
/** the films that say where he is: plain names, next to the pack */
const mattesOf = (v: unknown, dur: number): Matte[] | undefined => { const out = list(v, 24).filter((o) => typeof o.file === "string" && /^[\w-]+\.mp4$/.test(o.file)).map((o) => ({ file: o.file as string, at: num(o.at, 0, dur, 0) })); return out.length ? out : undefined; };

/** the words to post it with */
function wordsOf(v: unknown): Edit["post"] {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, title = str(o.title, 100), text = str(o.text, 2100);
  return title || text ? { title: title ?? "", text: text ?? "", tags: (Array.isArray(o.tags) ? o.tags : []).filter((x): x is string => typeof x === "string").slice(0, 12).map((x) => x.slice(0, 40)) } : undefined;
}

/** What Claude sent for this video, made safe: times inside it, known kinds, sizes kept sensible. The video stays
 * whole; his pauses only make its picture wait. */
export function sanitizeFinish(raw: unknown, project: Project): Edit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rush = project.rushes[0];
  if (!rush) throw new Error("Pas de vidéo dans ce projet");
  const pauses: Pause[] = list(r.pauses, 20).filter((o) => fin(o.at, 0, rush.duration) !== undefined && fin(o.len, 0.2, 40) !== undefined).map((o) => ({ at: num(o.at, 0, rush.duration, 0), len: num(o.len, 0.2, 40, 1) }));
  const segments = piecesOf(rush, pauses);
  const length = segments.reduce((t, x) => t + (x.hold ?? x.out - x.in), 0);
  const subs = subsOf(r.subs, length), music = trackOf(r.music, length);
  const texts: TextLayer[] = [];
  for (const t of (Array.isArray(r.texts) ? r.texts : []).slice(0, 600)) {
    if (!t || typeof t !== "object") continue;
    const o = t as Record<string, unknown>;
    if (typeof o.text !== "string" || !o.text.trim()) continue;
    const start = num(o.start, 0, length - 0.05, 0);
    texts.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      kind: KINDS.includes(o.kind as TextKind) ? (o.kind as TextKind) : "caption",
      text: o.text.slice(0, 200),
      start,
      end: num(o.end, start + 0.1, length, Math.min(length, start + 2)),
      x: num(o.x, 0.03, 0.97, 0.5),
      y: num(o.y, 0.03, 0.97, 0.78),
      size: num(o.size, 0.01, 0.2, 0.046),
      anim: ANIMS.includes(o.anim as TextAnim) ? (o.anim as TextAnim) : "none",
      en: str(o.en, 200),
    });
  }
  const motion: MotionLayer[] = [];
  for (const m of (Array.isArray(r.motion) ? r.motion : []).slice(0, 200)) {
    if (!m || typeof m !== "object") continue;
    const o = m as Record<string, unknown>;
    if (!MOTIONS.includes(o.kind as MotionKind)) continue;
    const start = num(o.start, 0, length - 0.05, 0);
    motion.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      kind: o.kind as MotionKind,
      start,
      end: num(o.end, start + 0.1, length, Math.min(length, start + 2)),
      x: num(o.x, 0, 1, 0.5),
      y: num(o.y, 0, 1, 0.5),
      size: num(o.size, 0.3, 3, 1),
      text: str(o.text, 80),
      sub: str(o.sub, 80),
      from: typeof o.from === "number" && Number.isFinite(o.from) ? Math.max(-1e7, Math.min(1e7, o.from)) : undefined,
      to: typeof o.to === "number" && Number.isFinite(o.to) ? Math.max(-1e7, Math.min(1e7, o.to)) : undefined,
      full: o.full === true ? true : undefined,
      tone: o.tone === "glacier" ? "glacier" : o.tone === "marker" ? "marker" : undefined,
      icon: typeof o.icon === "string" && [...ICONS, ...PICS].includes(o.icon) ? o.icon : undefined,
      path: pathOf(o.path),
      elev: numsOf(o.elev),
      km: fin(o.km, 0, 5000),
      gain: fin(o.gain, 0, 100000),
      marks: flatOf(o.marks, 40, 0, 600),
      items: linesOf(o.items),
      at: flatOf(o.at, 2, 0, 1),
      data: flatOf(o.data, 6000, -1000, 100000),
      track: flatOf(o.track, 7200, -8000, 8000),
      mask: Array.isArray(o.mask) ? o.mask.slice(0, 900).map((q) => flatOf(q, 160, -400, 4000) ?? []) : undefined,
      land: landOf(o.land),
      pins: pinsOf(o.pins),
      shots: o.kind === "doc" ? shotsOf(o.shots, length) : undefined,
      beats: actsOf(o.beats),
      lines: sayOf(o.lines),
      enter: wayOf(o.enter),
      leave: wayOf(o.leave),
      edge: fin(o.edge, 0, 1),
      bust: o.bust === true ? true : undefined,
      tilt: fin(o.tilt, -3.2, 3.2),
      bubble: fin(o.bubble, 0.5, 2),
    });
  }
  const sfx: SfxCue[] = [];
  for (const c of (Array.isArray(r.sfx) ? r.sfx : []).slice(0, 2500)) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const kind: SfxKind | null = typeof o.kind === "string" ? kitId(o.kind) : null;
    if (!kind) continue;
    sfx.push({ id: typeof o.id === "string" && o.id ? o.id : uid(), kind, t: num(o.t, 0, length, 0), gain: num(o.gain, 0, 1, 0.5), rate: fin(o.rate, 0.4, 2.5) });
  }
  if (!texts.length && !subs.length && !motion.length && !sfx.length && !music) throw new Error("Ce fichier n'a rien pour cette vidéo");
  return { segments, texts, subs, motion, sfx, music, voice: ((l) => (l.length ? l : undefined))(levelsOf(r.voice)), mattes: mattesOf(r.mattes, rush.duration), post: wordsOf(r.post), show: { ...SHOW, ...project.edit.show } };
}

/** The music's file (or a matte's), downloaded from next to the pack. */
export async function fetchMusic(t: { file: string }, onProgress?: (f: number) => void): Promise<Blob> {
  const r = await fetch(new URL(`packs/${encodeURIComponent(t.file)}`, new URL(import.meta.env.BASE_URL, location.href)), { cache: "no-store" });
  // (a page instead of the file, from a hotel's or a hut's network: not the music)
  if (!r.ok || !r.body || /html/i.test(r.headers.get("content-type") ?? "")) throw new Error(String(r.status));
  const total = Number(r.headers.get("content-length")) || 0, parts: BlobPart[] = [], reader = r.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value as BlobPart); got += value.length; if (total) onProgress?.(Math.min(1, got / total)); }
  return new Blob(parts, { type: /mp4$/.test(t.file) ? "video/mp4" : /mp3$/.test(t.file) ? "audio/mpeg" : "audio/mp4" });
}

/** Claude's file for this project, put on the site (studio/packs/<project id>.json) for one tap and no file to save.
 * null while it isn't there yet. */
export async function fetchFinish(project: Project): Promise<string | null> {
  const base = new URL(import.meta.env.BASE_URL, location.href);
  const url = new URL(`packs/${encodeURIComponent(project.id)}.json?t=${Date.now()}`, base);
  let r: Response;
  try {
    r = await fetch(url, { cache: "no-store" });
  } catch (_) {
    throw new Error("Pas de réseau : réessaie quand tu en as (ou importe le fichier que je t'ai envoyé)");
  }
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Le site ne répond pas (${r.status}) : réessaie dans un instant`);
  const text = await r.text();
  // (a page instead of the file: a server answering every address with the app itself means "not there")
  if (/html/i.test(r.headers.get("content-type") ?? "") || /^\s*</.test(text)) return null;
  return text;
}

export interface Imported { edit: Edit; note: string; /** pieces or sounds this version of Rushs doesn't know */ unknown: number }

export function readImport(text: string, project: Project | null): Imported {
  let data: unknown;
  try {
    // a message pasted with text around the JSON: the JSON part only
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    data = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text);
  } catch {
    throw new Error("Ce n'est pas un fichier de Rushs (JSON illisible)");
  }
  const d = data as { edit?: unknown; note?: unknown };
  if (!d.edit || typeof d.edit !== "object") throw new Error("Rien à importer dans ce fichier");
  if (!project) throw new Error("Ouvre d'abord la vidéo à laquelle ce fichier appartient");
  const raw = d.edit as Record<string, unknown>;
  const unknown = list(raw.motion, 1e4).filter((m) => !MOTIONS.includes(m.kind as MotionKind)).length
    + list(raw.motion, 1e4).flatMap((m) => list(m.beats, 1e4)).filter((x) => !(ACTS as readonly string[]).includes(String(x.act))).length
    + list(raw.sfx, 1e4).filter((c) => !(typeof c.kind === "string" && kitId(c.kind))).length;
  return { edit: sanitizeFinish(raw, project), note: typeof d.note === "string" ? d.note : "", unknown };
}
