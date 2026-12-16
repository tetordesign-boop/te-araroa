// Reading a rush on the phone: its length, size, sound, a few thumbnails, and the measurements the montage brain
// uses (movement, sharpness, brightness, loudness), all computed here with the phone's own video decoder.

import type { Analysis, Rush } from "../types";
import { uid } from "../brain/montage";
import { VoiceMeter, VSTEP } from "./voice";

export const STEP = 0.5;

type MB = typeof import("mediabunny");
let mbp: Promise<MB> | null = null;
export const mediabunny = () => (mbp ??= import("mediabunny").then((m) => { sessionStorage.removeItem("rushs-reloaded"); return m; }, (e) => { mbp = null; staleApp(e); throw e; }));

/**
 * A piece of the app that can't be loaded: the app was updated while it stayed open on the phone, and this page still
 * asks for the old version's files. It reloads itself into the new version (the rushs and montages are kept).
 */
export function staleApp(e: unknown) {
  const msg = String((e as Error)?.message ?? e);
  if (!/dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(msg)) return;
  if (sessionStorage.getItem("rushs-reloaded") === "1") return; // (once: never a loop)
  sessionStorage.setItem("rushs-reloaded", "1");
  window.setTimeout(() => location.reload(), 1500);
  throw new MediaError("L'app vient d'être mise à jour : je la recharge, réessaie juste après");
}

export class MediaError extends Error {}

export async function openInput(blob: Blob) {
  const mb = await mediabunny();
  return new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
}

/** Everything about a rush except the file itself (saved apart). */
export async function probeRush(file: Blob, name: string, shotAt: number, onProgress?: (f: number) => void): Promise<Omit<Rush, "fileKey">> {
  const mb = await mediabunny();
  const input = await openInput(file);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new MediaError(`${name} : pas d'image dans ce fichier`);
    if (!(await video.canDecode())) throw new MediaError(`${name} : ce format vidéo ne peut pas être lu ici (${video.codec ?? "inconnu"})`);
    const duration = await input.computeDuration();
    if (!(duration > 0.2)) throw new MediaError(`${name} : vidéo trop courte`);
    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();
    const audio = await input.getPrimaryAudioTrack();
    const hasAudio = !!audio && (await audio.canDecode());

    // the picture: small frames every STEP seconds (decoded once, in order)
    const w = 96;
    const sink = new mb.CanvasSink(video, { width: w, poolSize: 2 });
    const times: number[] = [];
    for (let t = 0; t < duration - 0.05; t += STEP) times.push(Math.min(duration - 0.05, t + 0.05));
    const motion: number[] = [];
    const sharp: number[] = [];
    const bright: number[] = [];
    let prev: Float32Array | null = null;
    let i = 0;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      i++;
      onProgress?.(0.8 * (i / times.length));
      if (!wc) { motion.push(motion.at(-1) ?? 0); sharp.push(sharp.at(-1) ?? 0); bright.push(bright.at(-1) ?? 0.5); continue; }
      const luma = lumaOf(wc.canvas);
      bright.push(mean(luma.data));
      sharp.push(laplacianVar(luma.data, luma.w, luma.h));
      motion.push(prev ? meanAbsDiff(prev, luma.data) : 0);
      prev = luma.data;
    }
    if (motion.length > 1) motion[0] = motion[1];

    // thumbnails for the editor, spread over the rush
    const thumbSink = new mb.CanvasSink(video, { width: 180 });
    const thumbTimes = [0.12, 0.32, 0.52, 0.72, 0.9].map((f) => Math.max(0, Math.min(duration - 0.05, f * duration)));
    const thumbs: string[] = [];
    for await (const wc of thumbSink.canvasesAtTimestamps(thumbTimes)) if (wc) thumbs.push(await toJpeg(wc.canvas, 0.72));
    onProgress?.(0.9);

    // the sound: loudness every STEP seconds
    const loud: number[] = new Array(times.length).fill(0);
    let voice: number[] | undefined;
    if (hasAudio && audio) {
      try {
        const asink = new mb.AudioBufferSink(audio);
        const sums = new Float64Array(times.length);
        const counts = new Float64Array(times.length);
        let meter: VoiceMeter | null = null;
        let mono = new Float32Array(0);
        for await (const { buffer, timestamp } of asink.buffers(0, duration)) {
          const sr = buffer.sampleRate;
          const ch = buffer.getChannelData(0);
          const ch2 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch;
          // (where someone speaks: every sample, both channels together)
          meter ??= new VoiceMeter(sr);
          if (mono.length < ch.length) mono = new Float32Array(ch.length);
          for (let k = 0; k < ch.length; k++) mono[k] = 0.5 * (ch[k] + ch2[k]);
          meter.push(mono.subarray(0, ch.length), timestamp);
          for (let k = 0; k < ch.length; k += 4) {
            const slot = Math.floor((timestamp + k / sr) / STEP);
            if (slot < 0 || slot >= sums.length) continue;
            const v = 0.5 * (ch[k] + ch2[k]);
            sums[slot] += v * v;
            counts[slot]++;
          }
        }
        for (let s = 0; s < loud.length; s++) loud[s] = counts[s] ? Math.sqrt(sums[s] / counts[s]) : 0;
        voice = meter?.result(duration);
      } catch {
        /* a rush whose sound can't be read still has its picture */
      }
    }
    onProgress?.(1);
    const analysis: Analysis = { step: STEP, motion: round(motion), sharp: round(sharp), bright: round(bright), loud: round(loud), ...(voice ? { vstep: VSTEP, voice } : { vstep: VSTEP, voice: [] }) };
    return { id: uid(), name, size: file.size, shotAt, duration, width, height, hasAudio, thumbs, analysis };
  } finally {
    input.dispose();
  }
}

const round = (a: number[]) => a.map((v) => Math.round(v * 10000) / 10000);
const mean = (a: Float32Array) => { let s = 0; for (const v of a) s += v; return a.length ? s / a.length : 0; };

let scratch: HTMLCanvasElement | null = null;
function ctxFor(w: number, h: number) {
  scratch ??= document.createElement("canvas");
  if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; }
  return scratch.getContext("2d", { willReadFrequently: true })!;
}

function lumaOf(c: HTMLCanvasElement | OffscreenCanvas): { data: Float32Array; w: number; h: number } {
  const w = c.width, h = c.height;
  const ctx = ctxFor(w, h);
  ctx.drawImage(c as CanvasImageSource, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) out[j] = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  return { data: out, w, h };
}

function laplacianVar(l: Float32Array, w: number, h: number): number {
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = 4 * l[i] - l[i - 1] - l[i + 1] - l[i - w] - l[i + w];
      s += v; s2 += v * v; n++;
    }
  }
  if (!n) return 0;
  const m = s / n;
  return Math.min(1, Math.sqrt(Math.max(0, s2 / n - m * m)) * 4);
}

function meanAbsDiff(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
  return n ? Math.min(1, (s / n) * 4) : 0;
}

async function toJpeg(c: HTMLCanvasElement | OffscreenCanvas, q: number): Promise<string> {
  if ("toDataURL" in c) return c.toDataURL("image/jpeg", q);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: q });
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** A frame of a rush at a given time, for the cover of a project or a contact sheet. */
export async function frameAt(blob: Blob, t: number, width: number): Promise<HTMLCanvasElement | OffscreenCanvas | null> {
  const mb = await mediabunny();
  const input = await openInput(blob);
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v) return null;
    const sink = new mb.CanvasSink(v, { width });
    const wc = await sink.getCanvas(t);
    return wc?.canvas ?? null;
  } finally {
    input.dispose();
  }
}
