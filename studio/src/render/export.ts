// The final file, made on the phone: every frame of the video drawn with what Claude put over it (render/draw.ts), its
// sound mixed with the effects and the music, encoded with the phone's video encoder into an MP4 that Instagram, TikTok
// and Photos read as is.

import { decodeAudio } from "../media/music";
import { voiceChain } from "../media/voice";
import { levelAt } from "../media/song";
import { mediabunny, openInput } from "../media/probe";
import { loadFile } from "../db";
import { editLength, timeline } from "../brain/edit";
import { audibleMusic, audibleSfx, outSize, visibleMotion } from "../brain/finish";
import type { Project } from "../types";
import { drawOver, drawPicture, fontsReady } from "./draw";
import { loadMotionAssets } from "./island";
import { loadMattes } from "./cut";
import { drawDoc } from "./doc";
import { coversAt } from "./motion";
import { playCue, prepareSfx, startOf } from "../media/sfx";
import { limitPeaks } from "../media/limit";

const FPS = 30;
const SAMPLE_RATE = 48000;

export interface ExportProgress { stage: "son" | "image" | "fin"; done: number }

export class ExportCanceled extends Error {}

/** Which codecs this phone can write (H.264 + AAC on an iPhone). */
export async function pickCodecs(size = { w: 1080, h: 1920 }) {
  const mb = await mediabunny();
  const video = await mb.getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width: size.w, height: size.h });
  if (!video) throw new Error("Ce téléphone ne sait pas encoder de vidéo dans le navigateur (iOS 26 ou plus est nécessaire)");
  let audio: "aac" | "opus" | null = null;
  if (await mb.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: SAMPLE_RATE })) audio = "aac";
  else {
    try {
      const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
      registerAacEncoder();
      if (await mb.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: SAMPLE_RATE })) audio = "aac";
    } catch { /* below */ }
    if (!audio && (await mb.canEncodeAudio("opus", { numberOfChannels: 2, sampleRate: SAMPLE_RATE }))) audio = "opus";
  }
  return { video, audio };
}

/** What the sound weighs: 112 kbit/s, because above 128 Buffer re-encodes the whole video, picture included (publish/fit.ts);
 * null when this phone can't make AAC. */
export async function soundRate(): Promise<number | null> {
  const mb = await mediabunny();
  if ((await pickCodecs()).audio !== "aac") return null;
  for (const bitrate of [112_000, 96_000]) if (await mb.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: SAMPLE_RATE, bitrate })) return bitrate;
  return null;
}
/** …and the whole file: 300 MB is the most Instagram takes through Buffer */
export const FILE_MAX = 280e6;
/** the picture's bitrate: a little over the source's own, but a long video stays under FILE_MAX */
export const pictureRate = (own: number | null, seconds: number) =>
  Math.round(Math.min(own ? Math.min(16e6, Math.max(8e6, own * 1.1)) : 12e6, Math.max(4e6, (FILE_MAX * 8) / Math.max(1, seconds) - 130_000)));

/** The whole soundtrack, mixed offline: the video's own sound (it waits during the pauses), the music, the effects. */
export async function mixSound(project: Project, signal?: AbortSignal): Promise<AudioBuffer | null> {
  const mb = await mediabunny();
  const length = editLength(project.edit);
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * SAMPLE_RATE)), SAMPLE_RATE);
  let anything = false;

  const music = audibleMusic(project);
  if (music) {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = await decodeAudio(await loadFile(music.key), SAMPLE_RATE);
    g.gain.value = music.gain;
    src.connect(g).connect(ctx.destination);
    src.start(0);
    anything = true;
  }

  const rush = project.rushes[0];
  if (rush?.hasAudio) {
    const input = await openInput(await loadFile(rush.fileKey));
    try {
      const track = await input.getPrimaryAudioTrack();
      if (track && (await track.canDecode())) {
        const sink = new mb.AudioBufferSink(track), pieces = timeline(project.edit).filter((x) => !x.seg.hold);
        for (const { seg, start, end } of pieces) {
          if (signal?.aborted) throw new ExportCanceled();
          // a few milliseconds of fade where a pause cuts the sound, so it doesn't click
          const g = ctx.createGain(), first = seg.in < 0.001, last = seg.out > rush.duration - 0.01;
          if (!first) { g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(1, start + 0.012); }
          if (!last) { g.gain.setValueAtTime(1, Math.max(start + 0.013, end - 0.03)); g.gain.linearRampToValueAtTime(0, end); }
          // (his voice evened out, a loud engine brought down)
          const lv = project.edit.voice;
          if (lv?.length && end - start > 0.05) { const u = ctx.createGain(), n = Math.max(2, Math.ceil((end - start) / 0.02)); u.gain.setValueCurveAtTime(Float32Array.from({ length: n }, (_, i) => levelAt(lv, seg.in + (i / (n - 1)) * (end - start))), start, end - start); const v = voiceChain(ctx, true); g.connect(v.input); v.output.connect(u).connect(ctx.destination); } else g.connect(ctx.destination);
          for await (const { buffer, timestamp } of sink.buffers(Math.max(0, seg.in - 0.05), seg.out)) {
            const at = start + (timestamp - seg.in);
            if (at >= end) continue;
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(g);
            if (at < start) {
              if (start - at >= buffer.duration) continue;
              src.start(start, start - at);
            } else src.start(at);
            src.stop(end);
            anything = true;
          }
        }
      }
    } finally {
      input.dispose();
    }
  }

  const cues = audibleSfx(project).filter((c) => startOf(c) < length);
  if (cues.length) {
    if (await prepareSfx(ctx, cues)) throw new Error("Les effets sonores n'ont pas pu être chargés (pas de réseau ?). Réessaie avec du réseau, ou coupe « Effets sonores ».");
    for (const c of cues) { const at = startOf(c); playCue(ctx, ctx.destination, c, Math.max(0, at), Math.max(0, -at)); }
    anything = true;
  }
  if (!anything) return null;
  const mixed = await ctx.startRendering();
  // (the sum is kept under 0 dBFS)
  limitPeaks(Array.from({ length: mixed.numberOfChannels }, (_, i) => mixed.getChannelData(i)), mixed.sampleRate);
  return mixed;
}

/** the last export's frame rate (for the sheet that shows it) */
export let lastExportFps = FPS;

export async function exportVideo(project: Project, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<Blob> {
  const mb = await mediabunny();
  const size = outSize(project), W = size.w, H = size.h, rush = project.rushes[0];
  const length = editLength(project.edit);
  if (!rush || length <= 0) throw new Error("Pas de vidéo à exporter");
  const { video: vcodec, audio: acodec } = await pickCodecs(size);
  await fontsReady();
  const motion = visibleMotion(project);
  if (motion.length) { await loadMotionAssets(); await loadMattes(project.edit.mattes); }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { alpha: false })!;

  // the video keeps its own frame rate (each of its frames, at its own time) and a bitrate at least its own
  let fps = FPS, bitrate = pictureRate(null, length);
  const probe = await openInput(await loadFile(rush.fileKey));
  try {
    const track = await probe.getPrimaryVideoTrack();
    const st = track ? await track.computePacketStats(300) : null;
    if (st && Number.isFinite(st.averagePacketRate) && st.averagePacketRate > 5) fps = Math.min(120, st.averagePacketRate);
    if (st && Number.isFinite(st.averageBitrate) && st.averageBitrate > 0) bitrate = pictureRate(st.averageBitrate, length);
  } finally {
    probe.dispose();
  }
  // a standard rate when it is one (60, 30, 29.97…), so players see a constant rate
  const rates = [24, 25, 30, 48, 50, 60, 90, 120, 24000 / 1001, 30000 / 1001, 60000 / 1001];
  const near = rates.reduce((a, r) => (Math.abs(r - fps) < Math.abs(a - fps) ? r : a), rates[0]);
  const nominal = Math.abs(near - fps) < 0.06 ? near : fps;
  // (moov at the end: the file is written once, not held twice in memory at a higher bitrate)
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target: new mb.BufferTarget() });
  const videoSource = new mb.CanvasSource(canvas, { codec: vcodec, bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(videoSource, { frameRate: nominal });
  lastExportFps = nominal;
  onProgress({ stage: "son", done: 0 });
  const sound = acodec ? await mixSound(project, signal) : null;
  const audioSource = sound && acodec ? new mb.AudioBufferSource({ codec: acodec, bitrate: (await soundRate()) ?? 128_000 }) : null;
  if (audioSource) output.addAudioTrack(audioSource);
  const abort = () => { void output.cancel(); };
  signal?.addEventListener("abort", abort);
  try {
    await output.start();
    if (audioSource && sound) {
      await audioSource.add(sound);
      audioSource.close();
    }
    let frame = 0, last = -1;
    const put = async (t: number, dur: number, tv: number, src: { image: CanvasImageSource; w: number; h: number } | null) => {
      if (t < 0 || t >= length || t <= last + 1e-6) return;
      if (!drawDoc(ctx, W, H, motion, t, tv, src, project.edit.mattes) && !coversAt(motion, t)) drawPicture(ctx, W, H, src);
      drawOver(ctx, W, H, project, t);
      await videoSource.add(t, Math.min(Math.max(dur, 1 / 240), length - t));
      last = t;
      if (++frame % 6 === 0) onProgress({ stage: "image", done: Math.min(1, t / length) });
      if (signal?.aborted) throw new ExportCanceled();
    };
    const input = await openInput(await loadFile(rush.fileKey));
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track) throw new Error("Pas d'image dans cette vidéo");
      const srcH = await track.getDisplayHeight();
      const sink = new mb.CanvasSink(track, { height: Math.min(srcH, Math.ceil(H * 1.05)), poolSize: 3 });
      for (const { seg, start, end } of timeline(project.edit)) {
        if (seg.hold) {
          // a pause: one picture, kept, at the video's own rate
          const wc = await sink.getCanvas(Math.max(0, seg.in - 0.5 / nominal));
          let held: HTMLCanvasElement | null = null;
          if (wc) { held = document.createElement("canvas"); held.width = wc.canvas.width; held.height = wc.canvas.height; held.getContext("2d")!.drawImage(wc.canvas as CanvasImageSource, 0, 0); }
          const from = Math.max(start, last + 1 / nominal), n = Math.max(0, Math.round((end - from) * nominal));
          for (let i = 0; i < n; i++) await put(from + i / nominal, 1 / nominal, seg.in, held && { image: held, w: held.width, h: held.height });
          continue;
        }
        for await (const wc of sink.canvases(seg.in, seg.in + (end - start))) {
          const t = start + (wc.timestamp - seg.in);
          if (t < start - 1e-6 || t >= end - 1e-6) continue;
          await put(t, Math.min(wc.duration, end - t), wc.timestamp, { image: wc.canvas as CanvasImageSource, w: wc.canvas.width, h: wc.canvas.height });
        }
      }
    } finally {
      input.dispose();
    }
    videoSource.close();
    onProgress({ stage: "fin", done: 1 });
    await output.finalize();
    const buffer = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
    if (!buffer) throw new Error("Le fichier n'a pas été écrit");
    return new Blob([buffer], { type: "video/mp4" });
  } catch (e) {
    if (signal?.aborted) throw new ExportCanceled("Export annulé");
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}
