// The live preview: the video plays in a (hidden) video element and is drawn into the canvas with the same drawing code
// as the export. The music and the sounds play through Web Audio, so their volumes work on iPhone too.

import { decodeAudio } from "../media/music";
import { levelAt } from "../media/song";
import { voiceChain } from "../media/voice";
import { loadFile } from "../db";
import { editLength, pieceAt } from "../brain/edit";
import { audibleMusic, audibleSfx, outSize, visibleMotion } from "../brain/finish";
import type { Project } from "../types";
import { drawOver, drawPicture, fontsReady } from "./draw";
import { loadMotionAssets } from "./island";
import { loadMattes } from "./cut";
import { docAt, drawDoc } from "./doc";
import { coversAt } from "./motion";
import { playCue, prepareSfx, startOf } from "../media/sfx";

export class Player {
  readonly ctx: CanvasRenderingContext2D;
  t = 0;
  playing = false;
  onTime: (t: number) => void = () => {};
  onPlaying: (p: boolean) => void = () => {};
  /** the canvas's size (the video's own shape, 720 on its short side) */
  W = 720;
  H = 1280;
  private project: Project | null = null;
  private video: HTMLVideoElement | null = null;
  private url = "";
  private videoKey = "";
  private routed = false;
  /** the video's own sound, as loud as Claude set it at each moment */
  private own: GainNode | null = null;
  private clean: ReturnType<typeof voiceChain> | null = null;
  private cleaned = false;
  private audio: AudioContext | null = null;
  private music: { key: string; buffer: AudioBuffer } | null = null;
  private musicNode: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private raf = 0;
  private startedAt = 0;
  private t0 = 0;
  private piece = "";
  private lastPic: HTMLCanvasElement | null = null;
  private seekToken = 0;
  private host: HTMLElement;
  /** where the sound effects were last looked at while playing */
  private sfxT = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    canvas.width = this.W;
    canvas.height = this.H;
    this.ctx = canvas.getContext("2d")!;
    // the video element lives in the page (iOS only decodes videos that are in the document), but out of sight
    this.host = document.createElement("div");
    this.host.style.cssText = "position:fixed;left:-10px;top:-10px;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none";
    document.body.appendChild(this.host);
  }

  get length() { return this.project ? editLength(this.project.edit) : 0; }

  async setProject(p: Project) {
    const first = !this.project;
    this.project = p;
    const out = outSize(p), k = 720 / Math.min(out.w, out.h);
    const W = Math.round(out.w * k), H = Math.round(out.h * k);
    if (W !== this.W || H !== this.H) { this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; this.lastPic = null; }
    if (p.edit.motion?.length) { await loadMotionAssets().catch(() => {}); await loadMattes(p.edit.mattes).catch(() => {}); }
    const r = p.rushes[0];
    if (r && r.fileKey !== this.videoKey) {
      const blob = await loadFile(r.fileKey).catch(() => null);
      this.dropVideo();
      if (blob) {
        const v = document.createElement("video");
        v.muted = true;
        v.playsInline = true;
        v.preload = "auto";
        v.setAttribute("playsinline", "");
        v.setAttribute("webkit-playsinline", "");
        this.url = URL.createObjectURL(blob);
        v.src = this.url;
        this.host.appendChild(v);
        this.video = v;
        this.videoKey = r.fileKey;
      }
    }
    if (this.t > this.length) this.t = 0;
    if (first) await fontsReady();
    const m = audibleMusic(p);
    if (this.musicGain) this.musicGain.gain.value = m?.gain ?? 0;
    if (!this.playing) void this.seek(this.t);
    // (his song switched on or off while it plays)
    else if (m && this.music?.key !== m.key) void this.loadMusic().then(() => this.startMusic());
  }

  private dropVideo() {
    this.video?.pause();
    this.video?.remove();
    if (this.url) URL.revokeObjectURL(this.url);
    this.video = null; this.url = ""; this.videoKey = ""; this.routed = false; this.lastPic = null;
  }

  /** Draw the frame for time t with what the video element shows now. */
  redraw() {
    const p = this.project;
    if (!p) return;
    const W = this.W, H = this.H, v = this.video;
    const motion = visibleMotion(p), doc = docAt(motion, this.t);
    if (doc) {
      const cur = pieceAt(p.edit, this.t), ready = v && v.readyState >= 2 && v.videoWidth && !v.seeking;
      if (!ready && this.lastPic) this.ctx.drawImage(this.lastPic, 0, 0);
      else {
        // (where the video element really is: its mask must be that picture's)
        drawDoc(this.ctx, W, H, motion, this.t, v ? v.currentTime : cur ? cur.seg.in + this.t - cur.start : this.t, ready ? { image: v, w: v.videoWidth, h: v.videoHeight } : null, p.edit.mattes);
        this.lastPic ??= document.createElement("canvas");
        if (this.lastPic.width !== W || this.lastPic.height !== H) { this.lastPic.width = W; this.lastPic.height = H; }
        this.lastPic.getContext("2d")!.drawImage(this.canvas, 0, 0);
      }
    } else if (!coversAt(motion, this.t)) {
      if (v && v.readyState >= 2 && v.videoWidth && !v.seeking) {
        drawPicture(this.ctx, W, H, { image: v, w: v.videoWidth, h: v.videoHeight });
        this.lastPic ??= document.createElement("canvas");
        if (this.lastPic.width !== W || this.lastPic.height !== H) { this.lastPic.width = W; this.lastPic.height = H; }
        this.lastPic.getContext("2d")!.drawImage(this.canvas, 0, 0);
      } else if (this.lastPic) this.ctx.drawImage(this.lastPic, 0, 0); // still seeking: its last picture, not a black flash
      else drawPicture(this.ctx, W, H, null);
    }
    drawOver(this.ctx, W, H, p, this.t);
  }

  /** Show the exact frame at t (paused). */
  async seek(t: number) {
    this.t = Math.max(0, Math.min(t, Math.max(0, this.length - 0.001)));
    this.onTime(this.t);
    if (this.playing) { this.t0 = this.t; this.startedAt = performance.now(); this.sfxT = this.t; this.piece = ""; this.startMusic(); return; }
    const token = ++this.seekToken, v = this.video, cur = this.project ? pieceAt(this.project.edit, this.t) : null;
    if (cur && v) {
      const want = cur.seg.hold ? cur.seg.in : cur.seg.in + (this.t - cur.start);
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
    if (token === this.seekToken) this.redraw();
  }

  private ensureAudio() {
    if (this.audio) return this.audio;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audio = new AC();
    this.musicGain = this.audio.createGain();
    this.musicGain.connect(this.audio.destination);
    return this.audio;
  }

  private async loadMusic() {
    const m = this.project && audibleMusic(this.project);
    if (!m || !this.audio || this.music?.key === m.key) return;
    this.music = { key: m.key, buffer: await decodeAudio(await loadFile(m.key), this.audio.sampleRate) };
  }

  private startMusic() {
    this.musicNode?.stop();
    this.musicNode = null;
    const m = this.project && audibleMusic(this.project);
    if (!this.playing || !m || this.music?.key !== m.key || !this.audio || !this.musicGain || this.t >= this.music.buffer.duration) return;
    const node = this.audio.createBufferSource();
    node.buffer = this.music.buffer;
    node.connect(this.musicGain);
    this.musicGain.gain.value = m.gain;
    node.start(0, Math.max(0, this.t));
    this.musicNode = node;
  }

  /** the video's own sound through Web Audio, with the rest */
  private route() {
    if (this.routed || !this.audio || !this.video) return;
    this.routed = true;
    try {
      const own = (this.own = this.audio.createGain());
      const v = (this.clean = voiceChain(this.audio, (this.cleaned = !!this.project?.edit.voice?.length)));
      this.audio.createMediaElementSource(this.video).connect(v.input); v.output.connect(own).connect(this.audio.destination);
      this.video.muted = false;
    } catch { /* stays muted */ }
  }

  async play() {
    if (!this.project || this.playing || this.length <= 0) return;
    // iPhone lets a video play with sound only if play() was first called during the tap itself: done here, before
    // anything waits
    const audio = this.ensureAudio(), v = this.video;
    const resumed = audio.resume().catch(() => {});
    void prepareSfx(audio, audibleSfx(this.project));
    if (v && !this.routed) {
      this.route();
      void v.play().then(() => { if (!this.playing) v.pause(); }).catch(() => { v.muted = true; });
    }
    await resumed;
    if (this.t >= this.length - 0.05) this.t = 0;
    await this.loadMusic().catch(() => {});
    this.playing = true;
    this.onPlaying(true);
    this.piece = "";
    this.t0 = this.t;
    this.sfxT = this.t;
    this.startedAt = performance.now();
    this.startMusic();
    const tick = () => {
      if (!this.playing || !this.project) return;
      this.t = this.t0 + (performance.now() - this.startedAt) / 1000;
      if (this.t >= this.length) { this.pause(); void this.seek(0); return; }
      const cur = pieceAt(this.project.edit, this.t), vid = this.video, lv = this.project.edit.voice;
      if (this.clean && !!lv?.length !== this.cleaned) this.clean.set((this.cleaned = !!lv?.length));
      if (this.own && this.audio && vid) this.own.gain.setTargetAtTime(lv?.length ? levelAt(lv, vid.currentTime) : 1, this.audio.currentTime, 0.02);
      if (cur && vid) {
        if (cur.seg.hold) {
          // a pause: the picture waits where it is
          if (this.piece !== cur.seg.id) { vid.pause(); if (Math.abs(vid.currentTime - cur.seg.in) > 0.06) vid.currentTime = cur.seg.in; this.piece = cur.seg.id; }
        } else {
          const want = cur.seg.in + (this.t - cur.start);
          if (this.piece !== cur.seg.id) {
            if (Math.abs(vid.currentTime - want) > 0.06) vid.currentTime = want;
            void vid.play().catch(() => {});
            this.piece = cur.seg.id;
          } else if (Math.abs(vid.currentTime - want) > 0.25 && !vid.seeking) vid.currentTime = want;
        }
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
      if (s > a && s <= b) playCue(this.audio, this.audio.destination, c, this.audio.currentTime, b - s);
    }
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.video?.pause();
    this.musicNode?.stop();
    this.musicNode = null;
    this.onPlaying(false);
  }

  destroy() {
    this.pause();
    this.dropVideo();
    this.host.remove();
    void this.audio?.close().catch(() => {});
  }
}
