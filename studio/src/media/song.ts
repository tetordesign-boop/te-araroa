// His own song, laid over Claude's music. He bought it, it is on his phone and it never goes online: Claude only sends which
// parts of it to play, when, and how loud. Outside those parts, and without the song, the free music plays.

import type { Song } from "../types";
import { decodeAudio } from "./music";

const RATE = 48_000, STEP = 1 / 50;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** how open a part is at t: 0 out of it, 1 in it, with its fades */
export const partAt = (p: Song["parts"][number], t: number) => (t < p.at || t > p.end ? 0 : Math.min(clamp((t - p.at) / Math.max(0.005, p.in ?? 0.02)), clamp((p.end - t) / Math.max(0.005, p.out ?? 0.6))));
/** the free music's share at t: it steps aside a little before the song comes in, and comes back as the song leaves */
export const bedAt = (s: Song, t: number) => s.parts.reduce((g, p) => Math.min(g, t < p.at ? clamp((p.at - t) / 0.35) : t > p.end - (p.out ?? 0.6) ? clamp((t - p.end + (p.out ?? 0.6)) / Math.max(0.3, p.out ?? 0.6)) : 0), 1);
/** the song's gain at t (its levels are in dB, straight lines between them) */
export function levelAt(levels: Song["levels"], t: number): number {
  if (!levels.length) return 1;
  let i = 0;
  while (i < levels.length - 1 && levels[i + 1][0] <= t) i++;
  const a = levels[i], b = levels[i + 1];
  const db = !b || t <= a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / Math.max(1e-6, b[0] - a[0]);
  return 10 ** (db / 20);
}
const curve = (length: number, f: (t: number) => number) => Float32Array.from({ length: Math.max(2, Math.ceil(length / STEP) + 1) }, (_, i) => f(i * STEP));

/** The two together, as long as the video, in a sound file for the phone. */
export async function mixSong(bed: Blob | null, file: Blob, song: Song, length: number): Promise<Blob> {
  const own = await decodeAudio(file, RATE);
  if (song.duration && Math.abs(own.duration - song.duration) > 2) {
    const m = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    throw new Error(`Ce n'est pas le même fichier : il dure ${m(own.duration)}, celui que Claude a reçu dure ${m(song.duration)}`);
  }
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * RATE)), RATE), span = (n: number) => (n - 1) * STEP;
  const through = (f: (t: number) => number) => { const g = ctx.createGain(), c = curve(length, f); g.gain.setValueCurveAtTime(c, 0, span(c.length)); g.connect(ctx.destination); return g; };
  if (bed) { const s = ctx.createBufferSource(); s.buffer = await decodeAudio(bed, RATE); s.connect(through((t) => bedAt(song, t))); s.start(0); }
  for (const p of song.parts) {
    const s = ctx.createBufferSource(); s.buffer = own;
    s.connect(through((t) => partAt(p, t) * levelAt(song.levels, t)));
    s.start(p.at, Math.max(0, p.from), Math.max(0.05, p.end - p.at));
  }
  return wavOf(await ctx.startRendering());
}

/** 16-bit WAV: heavy, but every phone writes it at once and reads it back */
export function wavOf(b: { length: number; sampleRate: number; numberOfChannels: number; getChannelData(i: number): Float32Array }): Blob {
  const n = b.length, L = b.getChannelData(0), R = b.getChannelData(Math.min(1, b.numberOfChannels - 1)), out = new DataView(new ArrayBuffer(44 + n * 4));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); out.setUint32(4, 36 + n * 4, true); text(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, b.sampleRate, true); out.setUint32(28, b.sampleRate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); text(36, "data"); out.setUint32(40, n * 4, true);
  const s = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, s(L[i]), true); out.setInt16(46 + i * 4, s(R[i]), true); }
  return new Blob([out.buffer as ArrayBuffer], { type: "audio/wav" });
}
