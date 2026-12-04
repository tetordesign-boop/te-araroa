// Finding the beat of a song, from its samples alone (no outside service).
// 1. an onset curve: how much the sound's energy jumps, in a few frequency bands, every 512 samples;
// 2. the tempo: the lag where that curve best matches itself (autocorrelation), between 70 and 180 BPM,
//    with a gentle preference for the 90–140 range where most songs sit;
// 3. the phase: where a grid of beats at that tempo lands on the most onsets.

export interface BeatInfo {
  bpm: number;
  /** time of the first beat, s */
  phase: number;
  /** loudness every 0.5 s, 0..1 */
  energy: number[];
}

const HOP = 512;
const WIN = 1024;

/** Mono mix of the channels of an AudioBuffer-like object. */
export function mono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const n = channels[0].length;
  const out = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** Onset strength per hop: positive changes of energy in 4 rough bands (simple filters, no FFT needed). */
export function onsetCurve(x: Float32Array, sampleRate: number): { curve: Float32Array; rate: number } {
  const frames = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1);
  // one-pole filters split the sound into low / low-mid / high-mid / high bands
  const bands = 4;
  const cut = [150, 600, 2500].map((f) => 1 - Math.exp((-2 * Math.PI * f) / sampleRate));
  const e = new Float32Array(frames * bands);
  const lp = [0, 0, 0];
  const acc = new Float64Array(bands);
  let frame = 0;
  let inFrame = 0;
  for (let i = 0; i < x.length && frame < frames; i++) {
    const s = x[i];
    lp[0] += cut[0] * (s - lp[0]);
    lp[1] += cut[1] * (s - lp[1]);
    lp[2] += cut[2] * (s - lp[2]);
    const b0 = lp[0];
    const b1 = lp[1] - lp[0];
    const b2 = lp[2] - lp[1];
    const b3 = s - lp[2];
    acc[0] += b0 * b0; acc[1] += b1 * b1; acc[2] += b2 * b2; acc[3] += b3 * b3;
    inFrame++;
    if (inFrame === HOP) {
      for (let b = 0; b < bands; b++) { e[frame * bands + b] = Math.log1p(1000 * (acc[b] / HOP)); acc[b] = 0; }
      inFrame = 0;
      frame++;
    }
  }
  const curve = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    let v = 0;
    for (let b = 0; b < bands; b++) v += Math.max(0, e[f * bands + b] - e[(f - 1) * bands + b]);
    curve[f] = v;
  }
  // remove the slow trend (a local mean) so only the hits stay
  const out = new Float32Array(frames);
  const half = 8;
  let sum = 0;
  for (let f = 0; f < Math.min(frames, half); f++) sum += curve[f];
  for (let f = 0; f < frames; f++) {
    if (f + half < frames) sum += curve[f + half];
    if (f - half - 1 >= 0) sum -= curve[f - half - 1];
    const n = Math.min(frames - 1, f + half) - Math.max(0, f - half) + 1;
    out[f] = Math.max(0, curve[f] - sum / n);
  }
  return { curve: out, rate: sampleRate / HOP };
}

export function findTempo(curve: Float32Array, rate: number, minBpm = 70, maxBpm = 180): number {
  const minLag = Math.floor((60 / maxBpm) * rate);
  const maxLag = Math.ceil((60 / minBpm) * rate);
  let best = 0;
  let bestLag = minLag;
  const n = curve.length;
  const score = (lag: number) => {
    let s = 0;
    for (let i = lag; i < n; i++) s += curve[i] * curve[i - lag];
    return s / Math.max(1, n - lag);
  };
  for (let lag = minLag; lag <= maxLag && lag < n; lag++) {
    // a beat that also matches at twice its period is more likely the real one
    let s = score(lag) + 0.5 * (2 * lag < n ? score(2 * lag) : 0);
    const bpm = (60 * rate) / lag;
    s *= Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.9, 2)); // soft preference around 118 BPM
    if (s > best) { best = s; bestLag = lag; }
  }
  // refine the lag between the frames (parabola through the neighbours)
  const a = score(bestLag - 1), b = score(bestLag), c = score(bestLag + 1);
  const d = a - 2 * b + c;
  const off = d !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d)) : 0;
  return (60 * rate) / (bestLag + off);
}

/** How well a beat grid (tempo, phase in frames) lands on the onsets. */
function gridScore(curve: Float32Array, period: number, p: number): number {
  let s = 0;
  for (let t = p; t < curve.length; t += period) {
    const i = Math.round(t);
    s += curve[i] + 0.5 * ((curve[i - 1] ?? 0) + (curve[i + 1] ?? 0));
  }
  return s;
}

/** The tempo found by autocorrelation is close; this makes it exact by fitting a beat grid over the whole song. */
export function refineTempo(curve: Float32Array, rate: number, bpm: number): { bpm: number; phase: number } {
  let best = { bpm, phase: 0, score: -1 };
  for (let b = bpm * 0.985; b <= bpm * 1.015; b += 0.02) {
    const period = (60 / b) * rate;
    const steps = Math.max(8, Math.round(period * 2));
    for (let k = 0; k < steps; k++) {
      const p = (k / steps) * period;
      const s = gridScore(curve, period, p);
      if (s > best.score) best = { bpm: b, phase: p / rate, score: s };
    }
  }
  return { bpm: best.bpm, phase: best.phase };
}

export function findPhase(curve: Float32Array, rate: number, bpm: number): number {
  const period = (60 / bpm) * rate;
  let best = -1;
  let bestPhase = 0;
  const steps = Math.max(8, Math.round(period));
  for (let k = 0; k < steps; k++) {
    const p = (k / steps) * period;
    let s = 0;
    for (let t = p; t < curve.length; t += period) {
      const i = Math.round(t);
      s += curve[i] + 0.5 * ((curve[i - 1] ?? 0) + (curve[i + 1] ?? 0));
    }
    if (s > best) { best = s; bestPhase = p; }
  }
  return bestPhase / rate;
}

export function energyCurve(x: Float32Array, sampleRate: number, step = 0.5): number[] {
  const n = Math.floor(sampleRate * step);
  const out: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let s = 0;
    for (let j = i; j < i + n; j++) s += x[j] * x[j];
    out.push(Math.sqrt(s / n));
  }
  const max = Math.max(1e-9, ...out);
  return out.map((v) => v / max);
}

export function analyzeBeats(channels: Float32Array[], sampleRate: number): BeatInfo {
  const x = mono(channels);
  const { curve, rate } = onsetCurve(x, sampleRate);
  const { bpm, phase } = refineTempo(curve, rate, findTempo(curve, rate));
  // the onset of a hit shows in the frame after it starts: half a frame earlier is closer to the truth
  const p = Math.max(0, phase - 0.5 / rate);
  return { bpm: Math.round(bpm * 100) / 100, phase: Math.round(p * 1000) / 1000, energy: energyCurve(x, sampleRate) };
}

/** Tempo from taps (Ewan taps along with a song in Instagram): median of the gaps, ignoring pauses. */
export function tapTempo(times: number[]): number | null {
  if (times.length < 4) return null;
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 0.25 && g < 1.5);
  if (gaps.length < 3) return null;
  gaps.sort((a, b) => a - b);
  const mid = gaps[Math.floor(gaps.length / 2)];
  return Math.round((60 / mid) * 10) / 10;
}
