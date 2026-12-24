// "Envoyer à Claude" / "Importer de Claude": the project (without the videos: only their measurements and a few
// thumbnails) and the style travel as a small JSON file that Ewan shares in our conversation. What Claude sends
// back (a reworked montage, a new version of the style) is checked here before it touches anything.

import type { Edit, MotionKind, MotionLayer, MotionPin, Project, Segment, SfxCue, SfxKind, Style, TextAnim, TextKind, TextLayer, Transition, VoiceClip } from "./types";
import { finishEdit, finishSize, isFinish } from "./brain/finish";
import { picturesOf, soundOf, SPEECH_RATE, streamOf } from "./media/extract";
import { kitId } from "./media/sfx";
import { ICONS } from "./render/motion2";
import { KINDS3 } from "./render/motion3";
import { wav, zip, type ZipEntry } from "./media/zip";
import { normalizeStyle } from "./style";
import { uid } from "./brain/montage";

export interface Pack {
  kind: "rushs-pack" | "rushs-edit" | "rushs-style";
  app: "Rushs";
  v: 1;
  style?: Style;
  project?: Project;
  edit?: Edit;
  note?: string;
}

export function makePack(project: Project, style: Style): Pack {
  return { kind: "rushs-pack", app: "Rushs", v: 1, style, project };
}

const safeName = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "projet";

export function packFile(pack: Pack, name: string): File {
  const safe = safeName(name);
  return new File([JSON.stringify(pack)], `${safe}.rushs.json`, { type: "application/json" });
}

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
 * Finish mode: what Claude needs to write the subtitles, the motion design and the sound effects of a finished
 * video, in one .zip shared into our conversation: the sound (audio.wav, 16 kHz mono), a picture every few seconds
 * (frames/), and meta.json (its length, shape, where its cuts are). Never the video itself.
 */
export async function makeFinishZip(project: Project, onProgress: (label: string, f: number) => void): Promise<File> {
  const r = project.rushes[0];
  if (!isFinish(project) || !r) throw new Error("Pas de vidéo dans ce projet");
  const every = Math.max(2, Math.ceil(r.duration / 90));
  const sound = await soundOf(r, (f) => onProgress("Je prends le son", f));
  const pics = await picturesOf(r, every, 360, (f) => onProgress("Je prends quelques images", f));
  const pad = (n: number) => String(n).padStart(4, "0");
  const frames = pics.map((p, i) => ({ t: p.t, file: `frames/${pad(i + 1)}_${p.t.toFixed(1)}s.jpg`, jpg: p.jpg }));
  const meta = {
    app: "Rushs", kind: "rushs-finish", v: 1,
    note: "Une vidéo déjà montée : écris ses sous-titres, son motion design et ses effets sonores (un fichier rushs-edit en retour).",
    project: { id: project.id, name: project.name, day: project.day ?? null },
    video: { id: r.id, name: r.name, duration: r.duration, width: r.width, height: r.height, out: finishSize(r), hasAudio: r.hasAudio, shotAt: r.shotAt, stream: await streamOf(r) },
    audio: sound ? { file: "audio.wav", rate: SPEECH_RATE, channels: 1 } : null,
    frames: frames.map(({ t, file }) => ({ t, file })),
    // how much the picture changes, every `step` s: the cuts of the edit stand out
    motion: r.analysis ? { step: r.analysis.step, values: r.analysis.motion.map((v) => Math.round(v * 1000) / 1000) } : null,
    madeAt: new Date().toISOString(),
  };
  const entries: ZipEntry[] = [{ name: "meta.json", data: new TextEncoder().encode(JSON.stringify(meta, null, 1)) }];
  if (sound) entries.push({ name: "audio.wav", data: wav(sound, SPEECH_RATE) });
  for (const f of frames) entries.push({ name: f.file, data: f.jpg });
  return new File([zip(entries)], `${safeName(project.name)}.rushs.zip`, { type: "application/zip" });
}

const KINDS: TextKind[] = ["hook", "caption", "label", "end"];
const MOTIONS: MotionKind[] = ["chip", "count", "map", "profile", "link", "pulse", "card", "tube", "title", "stat", "place", "route", "sticker", "impact", "cta", ...KINDS3];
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
  const out = v.filter((x): x is string => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 120));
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
const TRANS: Transition[] = ["cut", "flash", "punch", "whip"];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A montage read from a file, made safe for this project (unknown rushs dropped, times kept inside the rushs). */
export function sanitizeEdit(raw: unknown, project: Project): Edit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rushes = new Map(project.rushes.map((x) => [x.id, x]));
  const segs: Segment[] = [];
  for (const s of Array.isArray(r.segments) ? r.segments : []) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    const rush = rushes.get(String(o.rushId));
    if (!rush) continue;
    const a = num(o.in, 0, rush.duration - 0.1, 0);
    const b = num(o.out, a + 0.1, rush.duration, Math.min(rush.duration, a + 1.5));
    segs.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      rushId: rush.id,
      in: a,
      out: b,
      zoomFrom: num(o.zoomFrom, 1, 1.6, 1),
      zoomTo: num(o.zoomTo, 1, 1.6, 1),
      focusX: num(o.focusX, 0, 1, 0.5),
      enter: TRANS.includes(o.enter as Transition) ? (o.enter as Transition) : "cut",
      why: typeof o.why === "string" ? o.why.slice(0, 140) : undefined,
    });
  }
  if (!segs.length) throw new Error("Aucun plan de ce fichier ne correspond aux rushs de ce projet");
  const length = segs.reduce((s, x) => s + (x.out - x.in), 0);
  const texts: TextLayer[] = [];
  for (const t of Array.isArray(r.texts) ? r.texts : []) {
    if (!t || typeof t !== "object") continue;
    const o = t as Record<string, unknown>;
    if (typeof o.text !== "string") continue;
    const start = num(o.start, 0, length, 0);
    texts.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      kind: KINDS.includes(o.kind as TextKind) ? (o.kind as TextKind) : "caption",
      text: o.text.slice(0, 200),
      start,
      end: num(o.end, start + 0.2, length, Math.min(length, start + 2)),
      x: num(o.x, 0.05, 0.95, 0.5),
      y: num(o.y, 0.04, 0.96, 0.7),
      size: num(o.size, 0.02, 0.2, 0.055),
      anim: ANIMS.includes(o.anim as TextAnim) ? (o.anim as TextAnim) : "none",
    });
  }
  // the derushed words, if the file has them: kept only if they add up to the picture's length
  const voice: VoiceClip[] = [];
  for (const v of Array.isArray(r.voice) ? r.voice : []) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const rush = rushes.get(String(o.rushId));
    if (!rush) continue;
    const a = num(o.in, 0, rush.duration - 0.1, 0);
    voice.push({ id: typeof o.id === "string" && o.id ? o.id : uid(), rushId: rush.id, in: a, out: num(o.out, a + 0.1, rush.duration, Math.min(rush.duration, a + 1)) });
  }
  const said = voice.reduce((s, x) => s + (x.out - x.in), 0);
  const withVoice = voice.length && Math.abs(said - length) < 0.05 ? { voice } : {};
  return { segments: segs, ...withVoice, texts, clipVolume: num(r.clipVolume, 0, 1, project.edit.clipVolume), musicVolume: num(r.musicVolume, 0, 1, project.edit.musicVolume) };
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.slice(0, max) : undefined);

/** What Claude sent for a finished video: its subtitles and titles, its motion design and its sound effects, made
 * safe (times inside the video, known kinds, sizes kept sensible); the video itself stays whole. */
export function sanitizeFinish(raw: unknown, project: Project): Edit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rush = project.rushes[0];
  if (!rush) throw new Error("Pas de vidéo dans ce projet");
  const length = rush.duration;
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
      icon: typeof o.icon === "string" && (ICONS as readonly string[]).includes(o.icon) ? o.icon : undefined,
      path: pathOf(o.path),
      elev: numsOf(o.elev),
      km: fin(o.km, 0, 5000),
      gain: fin(o.gain, 0, 100000),
      marks: flatOf(o.marks, 40, 0, 600),
      items: linesOf(o.items),
      at: flatOf(o.at, 2, 0, 1),
      data: flatOf(o.data, 6000, -1000, 100000),
      land: landOf(o.land),
      pins: pinsOf(o.pins),
    });
  }
  const sfx: SfxCue[] = [];
  for (const c of (Array.isArray(r.sfx) ? r.sfx : []).slice(0, 500)) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const kind: SfxKind | null = typeof o.kind === "string" ? kitId(o.kind) : null;
    if (!kind) continue;
    sfx.push({ id: typeof o.id === "string" && o.id ? o.id : uid(), kind, t: num(o.t, 0, length, 0), gain: num(o.gain, 0, 1, 0.5) });
  }
  if (!texts.length && !motion.length && !sfx.length) throw new Error("Ce fichier n'a ni sous-titres, ni motion, ni sons pour cette vidéo");
  const base = finishEdit(rush);
  return { ...base, texts, motion, sfx, show: project.edit.show ?? base.show };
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

export type Imported = { type: "style"; style: Style; note: string } | { type: "edit"; edit: Edit; note: string; unknown?: number };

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
  const d = data as Partial<Pack> & Record<string, unknown>;
  const note = typeof d.note === "string" ? d.note : "";
  if (d.kind === "rushs-style" || (!d.edit && !d.project && d.style)) {
    return { type: "style", style: normalizeStyle(d.style ?? d), note: note || "Version proposée par Claude" };
  }
  const edit = d.edit ?? (d.project as Project | undefined)?.edit;
  if (edit) {
    if (!project) throw new Error("Ouvre d'abord le projet auquel ce montage appartient");
    // pieces or sounds this version doesn't know: a newer Rushs made for them is online
    const raw = edit as unknown as { motion?: unknown; sfx?: unknown };
    const unknownMotion = Array.isArray(raw.motion) ? raw.motion.filter((m) => m && typeof m === "object" && !MOTIONS.includes((m as { kind?: MotionKind }).kind as MotionKind)).length : 0;
    const unknownSfx = Array.isArray(raw.sfx) ? raw.sfx.filter((c) => c && typeof c === "object" && !(typeof (c as { kind?: unknown }).kind === "string" && kitId((c as { kind: string }).kind))).length : 0;
    return { type: "edit", edit: isFinish(project) ? sanitizeFinish(edit, project) : sanitizeEdit(edit, project), note, unknown: unknownMotion + unknownSfx };
  }
  if (d.font || d.colors || d.caption) return { type: "style", style: normalizeStyle(d), note: note || "Version proposée par Claude" };
  throw new Error("Rien à importer dans ce fichier");
}
