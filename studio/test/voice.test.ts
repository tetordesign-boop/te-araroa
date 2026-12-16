import { describe, expect, it } from "vitest";
import { VoiceMeter, VSTEP } from "../src/media/voice";

const SR = 48000;
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };

/** A voice-like sound: a 140 Hz voice with its harmonics, coming and going like syllables. */
function speech(sec: number, level = 0.2): Float32Array {
  const x = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const syll = Math.max(0, Math.sin(2 * Math.PI * 4.3 * t)) ** 1.5; // ~4 syllables a second
    let v = 0;
    for (let h = 1; h <= 20; h++) v += Math.sin(2 * Math.PI * 140 * h * t + h) / h;
    x[i] = level * syll * v * 0.5;
  }
  return x;
}
const noise = (sec: number, level: number, lowpass = 0) => {
  const x = new Float32Array(Math.round(sec * SR));
  let y = 0;
  const a = lowpass ? (1 / SR) / (1 / (2 * Math.PI * lowpass) + 1 / SR) : 1;
  for (let i = 0; i < x.length; i++) { y += a * (rnd() - y); x[i] = level * y * (lowpass ? 4 : 1); }
  return x;
};
const mix = (...parts: Float32Array[]) => {
  const n = Math.max(...parts.map((p) => p.length));
  const out = new Float32Array(n);
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] += p[i];
  return out;
};
const concat = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
function scores(x: Float32Array) {
  const m = new VoiceMeter(SR);
  // in buffers of 1024, as the decoder gives them
  for (let i = 0; i < x.length; i += 1024) m.push(x.subarray(i, i + 1024), i / SR);
  return m.result(x.length / SR);
}
const meanOf = (s: number[], a: number, b: number) => { const v = s.slice(Math.round(a / VSTEP), Math.round(b / VSTEP)); return v.reduce((p, c) => p + c, 0) / v.length; };

describe("voice detection", () => {
  it("finds the phrases and the pause between them", () => {
    const x = mix(concat(speech(3), new Float32Array(1.5 * SR), speech(2)), noise(6.5, 0.004));
    const s = scores(x);
    expect(meanOf(s, 0.3, 2.7)).toBeGreaterThan(0.45);
    expect(meanOf(s, 3.3, 4.3)).toBeLessThan(0.15);
    expect(meanOf(s, 4.8, 6.2)).toBeGreaterThan(0.45);
  });
  it("wind in the microphone is not speech", () => {
    const gusts = noise(6, 0.25, 120).map((v, i) => v * (0.6 + 0.4 * Math.sin((2 * Math.PI * 0.4 * i) / SR)));
    expect(meanOf(scores(mix(gusts, noise(6, 0.003))), 0.5, 5.5)).toBeLessThan(0.15);
  });
  it("a steady river is not speech", () => {
    expect(meanOf(scores(noise(6, 0.08)), 0.5, 5.5)).toBeLessThan(0.15);
  });
  it("speech over the wind is still found", () => {
    const x = mix(concat(new Float32Array(1 * SR), speech(3)), noise(4, 0.08, 120));
    const s = scores(x);
    expect(meanOf(s, 1.3, 3.7)).toBeGreaterThan(0.35);
  });
});
