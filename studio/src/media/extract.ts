// What "Envoyer à Claude" takes from a finished video: its sound (16 kHz mono, what speech recognition wants) and a
// picture every few seconds (small JPEGs), read from the copy on the phone without loading the whole file at once.

import { loadFile } from "../db";
import { mediabunny, openInput } from "./probe";
import type { Rush } from "../types";

export const SPEECH_RATE = 16000;

/** The video's sound, mono, at 16 kHz (null if it has none). */
export async function soundOf(r: Rush, onProgress?: (f: number) => void): Promise<Float32Array | null> {
  if (!r.hasAudio) return null;
  const mb = await mediabunny();
  const input = await openInput(await loadFile(r.fileKey));
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    const n = Math.max(1, Math.ceil(r.duration * SPEECH_RATE));
    const ctx = new OfflineAudioContext(1, n, SPEECH_RATE);
    const sink = new mb.AudioBufferSink(track);
    for await (const { buffer, timestamp } of sink.buffers(0, r.duration)) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(Math.max(0, timestamp));
      onProgress?.(Math.min(1, timestamp / r.duration));
    }
    const out = await ctx.startRendering();
    return out.getChannelData(0);
  } finally {
    input.dispose();
  }
}

/** A picture every `every` seconds, `height` px high, as JPEG bytes. */
export async function picturesOf(r: Rush, every: number, height: number, onProgress?: (f: number) => void): Promise<{ t: number; jpg: Uint8Array }[]> {
  const mb = await mediabunny();
  const input = await openInput(await loadFile(r.fileKey));
  const out: { t: number; jpg: Uint8Array }[] = [];
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return out;
    const times: number[] = [];
    for (let t = Math.min(0.5, r.duration / 2); t < r.duration - 0.05; t += every) times.push(Math.round(t * 100) / 100);
    const sink = new mb.CanvasSink(track, { height, poolSize: 2 });
    let i = 0;
    for await (const wc of sink.canvasesAtTimestamps(times)) {
      const t = times[i++];
      onProgress?.(i / times.length);
      if (!wc) continue;
      const c = wc.canvas as HTMLCanvasElement | OffscreenCanvas;
      const blob = "convertToBlob" in c ? await c.convertToBlob({ type: "image/jpeg", quality: 0.72 }) : await new Promise<Blob>((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error("image"))), "image/jpeg", 0.72));
      out.push({ t, jpg: new Uint8Array(await blob.arrayBuffer()) });
    }
  } finally {
    input.dispose();
  }
  return out;
}

/** A small copy of the picture alone (432 px on its short side, about 5 MB a minute): enough to see where he is in it. */
export async function smallOf(r: Rush, onProgress?: (f: number) => void): Promise<Uint8Array | null> {
  const mb = await mediabunny(), input = await openInput(await loadFile(r.fileKey));
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, 432 / Math.min(w, h)), even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2);
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    const conv = await mb.Conversion.init({ input, output, video: { width: even(w), height: even(h), fit: "fill", frameRate: 30, codec: "avc", bitrate: 700_000, forceTranscode: true }, audio: { discard: true } });
    if (!conv.isValid) return null;
    conv.onProgress = (f: number) => onProgress?.(f);
    await conv.execute();
    const b = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
    return b ? new Uint8Array(b) : null;
  } finally { input.dispose(); }
}

/** The video's frame rate and bitrate (estimated from its first packets), for Claude to know what it was made at. */
export async function streamOf(r: Rush): Promise<{ fps: number; bitrate: number; codec: string } | null> {
  const input = await openInput(await loadFile(r.fileKey));
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const st = await track.computePacketStats(300);
    return { fps: Math.round(st.averagePacketRate * 100) / 100, bitrate: Math.round(st.averageBitrate), codec: String(track.codec ?? "") };
  } catch (_) {
    return null;
  } finally {
    input.dispose();
  }
}
