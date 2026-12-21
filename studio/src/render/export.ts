// The final file, made on the phone: every frame drawn at 1080×1920 (render/draw.ts), the sound mixed (the rushs'
// own sound under Ewan's song), encoded with the phone's video encoder into an MP4 that Instagram, TikTok and Photos
// read as is.

import { decodeAudio } from "../media/music";
import { mediabunny, openInput } from "../media/probe";
import { loadFile } from "../db";
import { editLength, timeline } from "../brain/montage";
import { voiceTimeline } from "../brain/derush";
import type { Project, Style } from "../types";
import { drawPicture, drawTexts, fontsReady } from "./draw";
import { audibleSfx, isFinish, outSize, pictureStyle, visibleMotion, visibleTexts } from "../brain/finish";
import { coversAt, drawMotion, loadMotionAssets } from "./motion";
import { playCue, prepareSfx, startOf } from "../media/sfx";
import { limitPeaks } from "../media/limit";

export const FPS = 30;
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

/** The whole soundtrack, mixed offline: Ewan's song (from where it was set to start) and each shot's own sound. */
export async function mixSound(project: Project, signal?: AbortSignal): Promise<AudioBuffer | null> {
  const mb = await mediabunny();
  const length = editLength(project.edit);
  const frames = Math.max(1, Math.ceil(length * SAMPLE_RATE));
  const ctx = new OfflineAudioContext(2, frames, SAMPLE_RATE);
  // (finish mode: the video's sound passes untouched; the sum with the effects is kept under 0 dBFS after the mix)
  const out: AudioNode = ctx.destination;
  let anything = false;

  const music = project.music;
  if (music && project.edit.musicVolume > 0) {
    const buf = await decodeAudio(await loadFile(music.fileKey), SAMPLE_RATE);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    const v = project.edit.musicVolume;
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(v, 0.04);
    g.gain.setValueAtTime(v, Math.max(0.05, length - 0.8));
    g.gain.linearRampToValueAtTime(0, length);
    src.connect(g).connect(out);
    src.start(0, Math.max(0, music.start));
    anything = true;
  }

  if (project.edit.clipVolume > 0) {
    const bus = ctx.createGain();
    bus.gain.value = project.edit.clipVolume;
    bus.connect(out);
    const byRush = new Map(project.rushes.map((r) => [r.id, r]));
    // the derushed words when there are any (the shots on screen are then silent), else each shot's own sound
    const pieces = project.edit.voice?.length
      ? voiceTimeline(project.edit).map(({ clip, start, end }) => ({ seg: { rushId: clip.rushId, in: clip.in, out: clip.out }, start, end }))
      : timeline(project.edit);
    for (const { seg, start, end } of pieces) {
      if (signal?.aborted) throw new ExportCanceled();
      const rush = byRush.get(seg.rushId);
      if (!rush?.hasAudio) continue;
      const input = await openInput(await loadFile(rush.fileKey));
      try {
        const track = await input.getPrimaryAudioTrack();
        if (!track || !(await track.canDecode())) continue;
        // a few milliseconds of fade at each cut, so cuts don't click
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(1, start + 0.012);
        g.gain.setValueAtTime(1, Math.max(start + 0.013, end - 0.012));
        g.gain.linearRampToValueAtTime(0, end);
        g.connect(bus);
        const sink = new mb.AudioBufferSink(track);
        for await (const { buffer, timestamp } of sink.buffers(Math.max(0, seg.in - 0.05), seg.out)) {
          const at = start + (timestamp - seg.in);
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(g);
          if (at >= end) continue;
          if (at < start) {
            const skip = start - at;
            if (skip >= buffer.duration) continue;
            src.start(start, skip);
          } else {
            src.start(at);
          }
          src.stop(end);
          anything = true;
        }
      } finally {
        input.dispose();
      }
    }
  }
  // the sound effects (finish mode), over the video's own sound, a little under it
  const cues = audibleSfx(project).filter((c) => startOf(c) < length);
  if (cues.length) {
    if (await prepareSfx(ctx, cues)) throw new Error("Les effets sonores n'ont pas pu être chargés (pas de réseau ?). Réessaie avec du réseau, ou coupe « Effets sonores ».");
    const fx = ctx.createGain();
    fx.gain.value = 0.8 * Math.max(0, Math.min(1.5, project.edit.sfxGain ?? 1));
    fx.connect(out);
    for (const c of cues) { const at = startOf(c); playCue(ctx, fx, c, Math.max(0, at), Math.max(0, -at)); }
    anything = true;
  }
  if (!anything) return null;
  const mixed = await ctx.startRendering();
  if (isFinish(project)) limitPeaks(Array.from({ length: mixed.numberOfChannels }, (_, i) => mixed.getChannelData(i)), mixed.sampleRate);
  return mixed;
}

/** the last export's frame rate (for the sheet that shows it) */
export let lastExportFps = FPS;

export async function exportVideo(project: Project, style: Style, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<Blob> {
  const mb = await mediabunny();
  const size = outSize(project);
  const OUT_W = size.w, OUT_H = size.h;
  const { video: vcodec, audio: acodec } = await pickCodecs(size);
  await fontsReady(style);
  const motion = visibleMotion(project);
  const texts = visibleTexts(project);
  const picStyle = pictureStyle(style, project);
  if (motion.length) await loadMotionAssets();
  const length = editLength(project.edit);
  if (length <= 0) throw new Error("Le montage est vide");

  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext("2d", { alpha: false })!;

  // finish mode: the video keeps its own frame rate (each of its frames, at its own time) and a bitrate at least its own
  const finish = isFinish(project);
  let fps = FPS, bitrate = 10_000_000;
  if (finish && project.rushes[0]) {
    const probe = await openInput(await loadFile(project.rushes[0].fileKey));
    try {
      const track = await probe.getPrimaryVideoTrack();
      const st = track ? await track.computePacketStats(300) : null;
      if (st && Number.isFinite(st.averagePacketRate) && st.averagePacketRate > 5) fps = Math.min(120, st.averagePacketRate);
      bitrate = st && Number.isFinite(st.averageBitrate) && st.averageBitrate > 0 ? Math.round(Math.min(16e6, Math.max(8e6, st.averageBitrate * 1.1))) : 12_000_000;
    } finally {
      probe.dispose();
    }
  }
  // a standard rate when it is one (60, 30, 29.97…), so players see a constant rate
  const rates = [24, 25, 30, 48, 50, 60, 90, 120, 24000 / 1001, 30000 / 1001, 60000 / 1001];
  const near = rates.reduce((a, r) => (Math.abs(r - fps) < Math.abs(a - fps) ? r : a), rates[0]);
  const nominal = Math.abs(near - fps) < 0.06 ? near : fps;
  // (moov at the end in finish mode: the file is written once, not held twice in memory at a higher bitrate)
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: finish ? false : "in-memory" }), target: new mb.BufferTarget() });
  const videoSource = new mb.CanvasSource(canvas, { codec: vcodec, bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(videoSource, { frameRate: finish ? nominal : FPS });
  lastExportFps = finish ? nominal : FPS;
  onProgress({ stage: "son", done: 0 });
  const sound = acodec ? await mixSound(project, signal) : null;
  const audioSource = sound && acodec ? new mb.AudioBufferSource({ codec: acodec, bitrate: 192_000 }) : null;
  if (audioSource) output.addAudioTrack(audioSource);
  const abort = () => { void output.cancel(); };
  signal?.addEventListener("abort", abort);
  try {
    await output.start();
    if (audioSource && sound) {
      await audioSource.add(sound);
      audioSource.close();
    }

    const byRush = new Map(project.rushes.map((r) => [r.id, r]));
    const total = Math.max(1, Math.round(length * (finish ? nominal : FPS)));
    let frame = 0;
    const tl = timeline(project.edit);
    // finish mode: every frame of the video, at its own time, with the motion drawn for that exact time
    if (finish) {
      for (const { seg, start, end } of tl) {
        const rush = byRush.get(seg.rushId);
        if (!rush) continue;
        const input = await openInput(await loadFile(rush.fileKey));
        try {
          const track = await input.getPrimaryVideoTrack();
          if (!track) continue;
          const srcH = await track.getDisplayHeight();
          const sink = new mb.CanvasSink(track, { height: Math.min(srcH, Math.ceil(OUT_H * 1.05)), poolSize: 3 });
          let last = -1;
          for await (const wc of sink.canvases(seg.in, seg.in + (end - start))) {
            const t = start + (wc.timestamp - seg.in);
            if (t < 0 || t >= length || t <= last + 1e-6) continue;
            const src = { image: wc.canvas as CanvasImageSource, w: wc.canvas.width, h: wc.canvas.height };
            if (!coversAt(motion, t)) drawPicture(ctx, OUT_W, OUT_H, src, seg, t - start, end - start, picStyle);
            if (motion.length) drawMotion(ctx, OUT_W, OUT_H, motion, t, style);
            drawTexts(ctx, OUT_W, OUT_H, texts, t, style);
            await videoSource.add(t, Math.min(Math.max(wc.duration, 1 / 240), length - t));
            last = t;
            frame++;
            if (frame % 6 === 0) onProgress({ stage: "image", done: Math.min(1, t / length) });
            if (signal?.aborted) throw new ExportCanceled();
          }
        } finally {
          input.dispose();
        }
      }
    }
    for (const { seg, start, end } of finish ? [] : tl) {
      const rush = byRush.get(seg.rushId);
      const first = Math.round(start * FPS);
      const last = Math.min(total, Math.round(end * FPS));
      if (last <= first) continue;
      const times: number[] = [];
      for (let f = first; f < last; f++) times.push(Math.max(0, seg.in + (f / FPS - start)));
      let input: Awaited<ReturnType<typeof openInput>> | null = null;
      try {
        let frames: AsyncIterable<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null> | null = null;
        if (rush) {
          input = await openInput(await loadFile(rush.fileKey));
          const track = await input.getPrimaryVideoTrack();
          if (track) {
            const srcH = await track.getDisplayHeight();
            const maxZoom = Math.max(seg.zoomFrom, seg.zoomTo) * (seg.enter === "punch" ? 1.15 : 1);
            const height = Math.min(srcH, Math.ceil(OUT_H * maxZoom * 1.05));
            frames = new mb.CanvasSink(track, { height, poolSize: 3 }).canvasesAtTimestamps(times);
          }
        }
        let held: { image: CanvasImageSource; w: number; h: number } | null = null;
        let k = 0;
        const draw = async (src: typeof held) => {
          const f = first + k;
          const t = f / FPS;
          if (!coversAt(motion, t)) drawPicture(ctx, OUT_W, OUT_H, src, seg, t - start, end - start, picStyle);
          if (motion.length) drawMotion(ctx, OUT_W, OUT_H, motion, t, style);
          drawTexts(ctx, OUT_W, OUT_H, texts, t, style, project.music ? 60 / project.music.bpm : undefined);
          await videoSource.add(t, 1 / FPS);
          frame++;
          k++;
          if (frame % 6 === 0) onProgress({ stage: "image", done: frame / total });
          if (signal?.aborted) throw new ExportCanceled();
        };
        if (frames) {
          for await (const wc of frames) {
            if (wc) held = { image: wc.canvas as CanvasImageSource, w: wc.canvas.width, h: wc.canvas.height };
            await draw(held);
            if (k >= times.length) break;
          }
        }
        while (k < times.length) await draw(held); // a rush that ended early: its last image holds
      } finally {
        input?.dispose();
      }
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
