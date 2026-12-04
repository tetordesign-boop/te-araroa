// A song of Ewan's own: decoded on the phone, its beat found (brain/beats.ts), and the strongest part chosen.

import { analyzeBeats } from "../brain/beats";
import { uid } from "../brain/montage";
import type { Music } from "../types";
import { mediabunny, openInput } from "./probe";

/** Decode any sound file the phone can read, at the given sample rate. */
export async function decodeAudio(blob: Blob, sampleRate: number): Promise<AudioBuffer> {
  const bytes = await blob.arrayBuffer();
  try {
    const ctx = new OfflineAudioContext(2, 1, sampleRate);
    return await ctx.decodeAudioData(bytes.slice(0));
  } catch {
    // a format Web Audio doesn't read (some .m4a / .opus): through the video decoder library
    return await decodeWithMediabunny(blob, sampleRate);
  }
}

async function decodeWithMediabunny(blob: Blob, sampleRate: number): Promise<AudioBuffer> {
  const mb = await mediabunny();
  const input = await openInput(blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) throw new Error("Ce fichier audio ne peut pas être lu sur ce téléphone");
    const duration = await input.computeDuration();
    const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * sampleRate)), sampleRate);
    const sink = new mb.AudioBufferSink(track);
    for await (const { buffer, timestamp } of sink.buffers(0, duration)) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(Math.max(0, timestamp));
    }
    return await ctx.startRendering();
  } finally {
    input.dispose();
  }
}

export async function readMusic(file: Blob, name: string, fileKey: string): Promise<Music> {
  const buf = await decodeAudio(file, 22050);
  const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const beats = analyzeBeats(channels, buf.sampleRate);
  return { id: uid(), name, fileKey, duration: buf.duration, bpm: beats.bpm, phase: beats.phase, start: beats.phase, energy: beats.energy.map((v) => Math.round(v * 1000) / 1000) };
}
