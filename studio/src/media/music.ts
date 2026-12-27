// Decoding a sound file on the phone (the music Claude sends).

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
