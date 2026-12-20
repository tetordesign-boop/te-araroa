// The sound effects, made here from a few lines of synthesis (no sound file to carry): the whoosh of a title, the
// pop of a chip, the thump of a number landing, the old screen switching on and off… One mono buffer per sound and
// sample rate, made once. The same buffers sound in the preview and are mixed into the export.

import type { SfxCue, SfxKind } from "../types";

export const SFX_KINDS: SfxKind[] = ["whoosh", "swish", "pop", "tick", "thump", "rise", "tubeOn", "tubeOff", "blip", "ding"];

/** the same noise every time (the export sounds like the preview) */
function noise(seed: number) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) / 4294967296) * 2 - 1; };
}
/** a state-variable filter whose cutoff can move: band-pass output */
function svf(sr: number) {
  let low = 0, band = 0;
  return (x: number, hz: number, q = 0.7) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, sr / 6)) / sr);
    low += f * band;
    const high = x - low - q * band;
    band += f * high;
    return { band, high, low };
  };
}
const env = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));

function make(kind: SfxKind, sr: number): Float32Array {
  const len = { whoosh: 0.6, swish: 0.28, pop: 0.14, tick: 0.05, thump: 0.45, rise: 1.05, tubeOn: 0.38, tubeOff: 0.48, blip: 0.16, ding: 0.95 }[kind];
  const n = Math.ceil(len * sr);
  const out = new Float32Array(n);
  const rnd = noise(kind.length * 7919 + 13);
  const f = svf(sr);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = t / len;
    let v = 0;
    switch (kind) {
      case "whoosh": {
        // air rushing past: noise through a band that sweeps up then down
        const hz = 350 + 2600 * Math.sin(Math.PI * Math.min(1, k * 1.15));
        const e = Math.sin(Math.PI * Math.pow(k, 0.8)) ** 2;
        v = f(rnd(), hz, 0.5).band * e * 2.2;
        break;
      }
      case "swish": {
        const hz = 1400 + 5200 * k;
        v = f(rnd(), hz, 0.6).band * Math.sin(Math.PI * k) ** 1.5 * 2.4;
        break;
      }
      case "pop": {
        const hz = 1150 - 520 * Math.min(1, k * 3);
        ph += (2 * Math.PI * hz) / sr;
        v = Math.sin(ph) * env(t, 0.003, 0.035) + rnd() * 0.25 * env(t, 0.0005, 0.004);
        break;
      }
      case "tick": {
        ph += (2 * Math.PI * 3200) / sr;
        v = f(rnd(), 6000, 0.8).high * env(t, 0.0003, 0.003) * 1.4 + Math.sin(ph) * 0.35 * env(t, 0.001, 0.012);
        break;
      }
      case "thump": {
        // a low drum: the pitch falls, a little drive
        const hz = 45 + 75 * Math.exp(-t / 0.05);
        ph += (2 * Math.PI * hz) / sr;
        v = Math.tanh(1.8 * Math.sin(ph) * env(t, 0.004, 0.16)) * 0.95 + rnd() * 0.2 * env(t, 0.0005, 0.006);
        break;
      }
      case "rise": {
        // a riser: noise opening up and a tone gliding up, cut short at the top
        const hz = 300 + 5800 * k * k;
        ph += (2 * Math.PI * (180 + 640 * k)) / sr;
        const e = Math.pow(k, 1.6) * Math.min(1, (1 - k) / 0.04);
        v = (f(rnd(), hz, 0.55).band * 1.8 + Math.sin(ph) * 0.18) * e;
        break;
      }
      case "tubeOn": {
        // the old screen switching on: a whine going up, a crackle
        const hz = 160 * Math.pow(15, Math.min(1, k * 1.3));
        ph += (2 * Math.PI * hz) / sr;
        const crack = rnd() > 0.985 ? rnd() * 0.8 : 0;
        v = (Math.sin(ph) * 0.42 + crack) * Math.sin(Math.PI * Math.min(1, k * 1.05)) + f(rnd(), 2500, 0.7).band * 0.3 * env(t, 0.01, 0.08);
        break;
      }
      case "tubeOff": {
        const hz = 2400 * Math.pow(0.05, Math.min(1, k * 1.2));
        ph += (2 * Math.PI * hz) / sr;
        v = Math.sin(ph) * 0.45 * (1 - k) + (i < sr * 0.004 ? rnd() * 0.5 : 0) + (k > 0.92 ? rnd() * 0.3 * (1 - (k - 0.92) / 0.08) : 0);
        break;
      }
      case "blip": {
        const hz = t < 0.065 ? 880 : 1320;
        ph += (2 * Math.PI * hz) / sr;
        const local = t < 0.065 ? t : t - 0.07;
        v = (Math.sin(ph) + Math.sin(3 * ph) * 0.18) * env(local, 0.002, 0.03) * (t >= 0.065 && t < 0.07 ? 0 : 1) * 0.7;
        break;
      }
      case "ding": {
        ph += (2 * Math.PI * 1318.5) / sr;
        ph2 += (2 * Math.PI * 2637) / sr;
        v = (Math.sin(ph) + 0.4 * Math.sin(ph2) + 0.15 * Math.sin(3 * ph)) * env(t, 0.002, 0.32) * 0.55;
        break;
      }
    }
    out[i] = v;
  }
  // the same level for all: peaks at 0.9, a few ms of fade at the end (no click)
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = peak > 0 ? 0.9 / peak : 0;
  const fade = Math.min(n, Math.round(sr * 0.006));
  for (let i = 0; i < n; i++) out[i] *= g * (i >= n - fade ? (n - i) / fade : 1);
  return out;
}

const made = new Map<string, Float32Array>();
/** The samples of a sound at a sample rate (made once). */
export function sfxSamples(kind: SfxKind, sr: number): Float32Array {
  const key = `${kind}@${sr}`;
  let s = made.get(key);
  if (!s) { s = make(kind, sr); made.set(key, s); }
  return s;
}

/** A sound as an AudioBuffer for this context (live or offline). */
export function sfxBuffer(ctx: BaseAudioContext, kind: SfxKind): AudioBuffer {
  const data = sfxSamples(kind, ctx.sampleRate);
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  return buf;
}

/** Plays (or schedules, in an offline mix) one cue into `dest`. */
export function playCue(ctx: BaseAudioContext, dest: AudioNode, cue: SfxCue, when: number, offset = 0) {
  const src = ctx.createBufferSource();
  src.buffer = sfxBuffer(ctx, cue.kind);
  const g = ctx.createGain();
  g.gain.value = Math.max(0, Math.min(1, cue.gain));
  src.connect(g).connect(dest);
  src.start(Math.max(0, when), Math.max(0, offset));
}
