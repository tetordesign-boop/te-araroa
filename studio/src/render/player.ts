// The live preview: each rush plays in its own (hidden) video element and is drawn into the 9:16 canvas with the
// same drawing code as the export. The song plays through Web Audio, so its volume works on iPhone too.

import { decodeAudio } from "../media/music";
import { loadFile } from "../db";
import { editLength, timeline } from "../brain/montage";
import { voiceTimeline } from "../brain/derush";
import type { Project, Style } from "../types";
import { drawPicture, drawTexts, fontsReady, type Box } from "./draw";
import { audibleSfx, outSize, pictureStyle, visibleMotion, visibleTexts } from "../brain/finish";
import { coversAt, drawMotion, loadMotionAssets } from "./motion";
import { playCue, prepareSfx, startOf } from "../media/sfx";

export const PREVIEW_W = 720;
export const PREVIEW_H = 1280;

interface Clip { video: HTMLVideoElement; url: string; gain: GainNode | null; unlocked: boolean }

export class Player {
  readonly ctx: CanvasRenderingContext2D;
  t = 0;
  playing = false;
  boxes: Box[] = [];
  onTime: (t: number) => void = () => {};
  onPlaying: (p: boolean) => void = () => {};
  private clips = new Map<string, Clip>();
  private project: Project | null = null;
  private style: Style | null = null;
  private audio: AudioContext | null = null;
  private music: { key: string; buffer: AudioBuffer } | null = null;
  private musicNode: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private clipBus: GainNode | null = null;
  private raf = 0;
  private startedAt = 0;
  private t0 = 0;
  private activeSeg = "";
  private activeVoice = "";
  private lastPic: HTMLCanvasElement | null = null;
  private seekToken = 0;
  private host: HTMLElement;
  /** the canvas's size (a finished video keeps its own shape) */
  W = PREVIEW_W;
  H = PREVIEW_H;
  /** where the sound effects were last looked at while playing */
  private sfxT = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    this.ctx = canvas.getContext("2d")!;
    // the video elements live in the page (iOS only decodes videos that are in the document), but out of sight
    this.host = document.createElement("div");
    this.host.style.cssText = "position:fixed;left:-10px;top:-10px;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none";
    document.body.appendChild(this.host);
  }

  get length() { return this.project ? editLength(this.project.edit) : 0; }

  async setProject(p: Project, style: Style) {
    const first = !this.project;
    this.project = p;
    this.style = style;
    // the canvas takes the video's shape (720 on its short side)
    const out = outSize(p), k = 720 / Math.min(out.w, out.h);
    const W = Math.round(out.w * k), H = Math.round(out.h * k);
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; this.lastPic = null; }
    if (p.edit.motion?.length) await loadMotionAssets().catch(() => {});
    // a video element per rush (created once, kept while the project is open)
    for (const r of p.rushes) {
      if (this.clips.has(r.id)) continue;
      const blob = await loadFile(r.fileKey).catch(() => null);
      if (!blob) continue;
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      const url = URL.createObjectURL(blob);
      video.src = url;
      this.host.appendChild(video);
      this.clips.set(r.id, { video, url, gain: null, unlocked: false });
    }
    for (const [id, c] of this.clips) {
      if (!p.rushes.some((r) => r.id === id)) { c.video.pause(); c.video.remove(); URL.revokeObjectURL(c.url); this.clips.delete(id); }
    }
    if (this.t > this.length) this.t = 0;
    if (first) await fontsReady(style);
    if (this.musicGain) this.musicGain.gain.value = p.edit.musicVolume;
    if (this.clipBus) this.clipBus.gain.value = p.edit.clipVolume;
    if (!this.playing) void this.seek(this.t);
  }

  setStyle(style: Style) {
    this.style = style;
    void fontsReady(style).then(() => this.redraw());
    this.redraw();
  }

  private segAt(t: number) {
    if (!this.project) return null;
    const tl = timeline(this.project.edit);
    return tl.find((x) => t >= x.start && t < x.end) ?? tl.at(-1) ?? null;
  }

  /** Draw the frame for time t with what the video elements show now. */
  redraw() {
    if (!this.project || !this.style) return;
    const cur = this.segAt(this.t);
    const W = this.W, H = this.H;
    const p = this.project;
    const motion = visibleMotion(p);
    if (cur && coversAt(motion, this.t)) {
      // a full-frame scene: nothing of the video shows
    } else if (cur) {
      const clip = this.clips.get(cur.seg.rushId);
      const v = clip?.video;
      const src = v && v.readyState >= 2 && v.videoWidth && !v.seeking ? { image: v, w: v.videoWidth, h: v.videoHeight } : null;
      if (src || !this.lastPic) {
        drawPicture(this.ctx, W, H, src, cur.seg, this.t - cur.start, cur.end - cur.start, pictureStyle(this.style, p));
        if (src) {
          this.lastPic ??= document.createElement("canvas");
          if (this.lastPic.width !== W) { this.lastPic.width = W; this.lastPic.height = H; }
          this.lastPic.getContext("2d")!.drawImage(this.canvas, 0, 0);
        }
      } else {
        // the next shot's video is still seeking: its last picture rather than a black flash
        this.ctx.drawImage(this.lastPic, 0, 0);
      }
    } else {
      this.ctx.fillStyle = "#000";
      this.ctx.fillRect(0, 0, W, H);
    }
    if (motion.length) drawMotion(this.ctx, W, H, motion, this.t, this.style);
    this.boxes = drawTexts(this.ctx, W, H, visibleTexts(p), this.t, this.style, p.music ? 60 / p.music.bpm : undefined);
  }

  /** Show the exact frame at t (paused). */
  async seek(t: number) {
    this.t = Math.max(0, Math.min(t, Math.max(0, this.length - 0.001)));
    this.onTime(this.t);
    if (this.playing) { this.restartAudio(); this.activeSeg = ""; this.activeVoice = ""; return; }
    const cur = this.segAt(this.t);
    const token = ++this.seekToken;
    if (cur) {
      const v = this.clips.get(cur.seg.rushId)?.video;
      if (v) {
        const want = cur.seg.in + (this.t - cur.start);
        if (Math.abs(v.currentTime - want) > 0.02 || v.readyState < 2) {
          await new Promise<void>((resolve) => {
            const done = () => { v.removeEventListener("seeked", done); v.removeEventListener("loadeddata", done); resolve(); };
            v.addEventListener("seeked", done);
            v.addEventListener("loadeddata", done);
            try { v.currentTime = want; } catch { /* metadata not there yet: loadeddata */ }
            window.setTimeout(done, 1500);
          });
        }
      }
    }
    if (token === this.seekToken) this.redraw();
  }

  private ensureAudio() {
    if (this.audio) return this.audio;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audio = new AC();
    this.musicGain = this.audio.createGain();
    this.musicGain.connect(this.audio.destination);
    this.clipBus = this.audio.createGain();
    this.clipBus.connect(this.audio.destination);
    return this.audio;
  }

  private async loadMusic() {
    const m = this.project?.music;
    if (!m || !this.audio) { this.music = null; return; }
    if (this.music?.key === m.fileKey) return;
    const blob = await loadFile(m.fileKey);
    this.music = { key: m.fileKey, buffer: await decodeAudio(blob, this.audio.sampleRate) };
  }

  private restartAudio() {
    this.musicNode?.stop();
    this.musicNode = null;
    const m = this.project?.music;
    if (!this.playing || !m || !this.music || !this.audio || !this.musicGain) return;
    const node = this.audio.createBufferSource();
    node.buffer = this.music.buffer;
    node.connect(this.musicGain);
    this.musicGain.gain.value = this.project!.edit.musicVolume;
    node.start(0, Math.max(0, m.start + this.t));
    this.musicNode = node;
  }

  private routeClip(clip: Clip) {
    // the rush's own sound through Web Audio (its volume follows the slider, also on iPhone)
    if (clip.gain || !this.audio || !this.clipBus) return;
    try {
      const src = this.audio.createMediaElementSource(clip.video);
      clip.gain = this.audio.createGain();
      src.connect(clip.gain).connect(this.clipBus);
      clip.video.muted = false;
    } catch { /* stays muted */ }
  }

  async play() {
    if (!this.project || this.playing || this.length <= 0) return;
    // iPhone lets a video play with sound only if play() was first called during the tap itself: done here, for
    // every rush, before anything waits
    const audio = this.ensureAudio();
    const resumed = audio.resume().catch(() => {});
    void prepareSfx(audio, audibleSfx(this.project));
    for (const c of this.clips.values()) {
      if (c.unlocked) continue;
      this.routeClip(c);
      c.unlocked = true;
      const v = c.video;
      void v.play().then(() => { if (!this.playing || (this.activeClip() !== c && this.voiceClip() !== c)) v.pause(); }).catch(() => { v.muted = true; });
    }
    await resumed;
    if (this.t >= this.length - 0.05) this.t = 0;
    await this.loadMusic().catch(() => {});
    if (this.clipBus) this.clipBus.gain.value = this.project.edit.clipVolume;
    this.playing = true;
    this.onPlaying(true);
    this.activeSeg = "";
    this.activeVoice = "";
    this.t0 = this.t;
    this.sfxT = this.t;
    this.startedAt = performance.now();
    this.restartAudio();
    const tick = () => {
      if (!this.playing) return;
      this.t = this.t0 + (performance.now() - this.startedAt) / 1000;
      if (this.t >= this.length) { this.pause(); void this.seek(0); return; }
      const cur = this.segAt(this.t);
      // with derushed words, they are the sound (their rush plays, unseen if B-roll is on screen) and the shot on
      // screen is silent; without, each shot plays its own sound
      const vc = this.voiceAt(this.t);
      const sound = vc ? this.clips.get(vc.clip.rushId) : undefined;
      if (vc && sound) {
        const want = vc.clip.in + (this.t - vc.start);
        if (this.activeVoice !== vc.clip.id) {
          this.routeClip(sound);
          sound.video.currentTime = want;
          void sound.video.play().catch(() => {});
          this.activeVoice = vc.clip.id;
        } else if (Math.abs(sound.video.currentTime - want) > 0.25 && !sound.video.seeking) {
          sound.video.currentTime = want;
        }
      }
      const pic = cur ? this.clips.get(cur.seg.rushId) : undefined;
      if (cur && pic && pic !== sound) {
        const want = cur.seg.in + (this.t - cur.start);
        if (this.activeSeg !== cur.seg.id) {
          this.routeClip(pic);
          pic.video.currentTime = want;
          void pic.video.play().catch(() => {});
          this.activeSeg = cur.seg.id;
          this.preloadNext(cur.end);
        } else if (Math.abs(pic.video.currentTime - want) > 0.3 && !pic.video.seeking) {
          pic.video.currentTime = want;
        }
      } else if (cur && pic === sound && this.activeSeg !== cur.seg.id) {
        this.activeSeg = cur.seg.id;
        this.preloadNext(cur.end);
      }
      for (const c of this.clips.values()) {
        if (c !== pic && c !== sound && !c.video.paused) c.video.pause();
        if (c.gain) c.gain.gain.value = vc ? (c === sound ? 1 : 0) : 1;
      }
      this.playSfx();
      this.redraw();
      this.onTime(this.t);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** the sound effects whose time came since the last frame (a cue a little behind still plays, from its middle) */
  private playSfx() {
    const a = this.sfxT, b = this.t;
    this.sfxT = b;
    if (!this.project || !this.audio || b <= a) return;
    const cues = audibleSfx(this.project);
    void prepareSfx(this.audio, cues);   // (once each: those already there are skipped)
    for (const c of cues) {
      const s = startOf(c);
      if (s > a && s <= b) playCue(this.audio, this.audio.destination, { ...c, gain: c.gain * 0.8 * Math.max(0, Math.min(1.5, this.project.edit.sfxGain ?? 1)) }, this.audio.currentTime, b - s);
    }
  }

  private voiceClip(): Clip | undefined {
    const vc = this.voiceAt(this.t);
    return vc ? this.clips.get(vc.clip.rushId) : undefined;
  }

  private voiceAt(t: number) {
    if (!this.project?.edit.voice?.length) return null;
    const tl = voiceTimeline(this.project.edit);
    return tl.find((x) => t >= x.start && t < x.end) ?? null;
  }

  private activeClip(): Clip | undefined {
    const cur = this.segAt(this.t);
    return cur ? this.clips.get(cur.seg.rushId) : undefined;
  }

  /** The next shot's video is put on its first frame ahead of the cut (when it is another rush). */
  private preloadNext(at: number) {
    const next = this.segAt(at + 0.001);
    const cur = this.segAt(at - 0.001);
    if (!next || !cur || next.seg.rushId === cur.seg.rushId) return;
    const v = this.clips.get(next.seg.rushId)?.video;
    if (v && v.paused) v.currentTime = next.seg.in;
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const c of this.clips.values()) c.video.pause();
    this.musicNode?.stop();
    this.musicNode = null;
    this.onPlaying(false);
  }

  destroy() {
    this.pause();
    for (const c of this.clips.values()) { c.video.remove(); URL.revokeObjectURL(c.url); }
    this.clips.clear();
    this.host.remove();
    void this.audio?.close().catch(() => {});
  }
}
