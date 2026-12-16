import { describe, expect, it } from "vitest";
import { analyzeBeats, tapTempo } from "../src/brain/beats";
import { buildMontage, chooseMusicStart, cutPlan, editLength, plannedLength, timeline } from "../src/brain/montage";
import { DEFAULT_STYLE, normalizeStyle, pacing, trekDay } from "../src/style";
import type { Project, Rush } from "../src/types";

function clickTrack(bpm: number, seconds: number, sr = 22050, offset = 0.2) {
  const x = new Float32Array(Math.floor(seconds * sr));
  const period = 60 / bpm;
  for (let t = offset; t < seconds; t += period) {
    const i0 = Math.floor(t * sr);
    for (let i = 0; i < 800 && i0 + i < x.length; i++) x[i0 + i] += Math.sin(i * 0.3) * Math.exp(-i / 150) * 0.8;
  }
  // a little noise so the curve is not perfectly clean
  for (let i = 0; i < x.length; i++) x[i] += (Math.random() - 0.5) * 0.01;
  return x;
}

function rush(id: string, duration: number, shotAt: number, peakAt?: number): Rush {
  const step = 0.25;
  const n = Math.ceil(duration / step);
  const mk = (f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));
  return {
    id, name: id, fileKey: id, size: 1, shotAt, duration, width: 1080, height: 1920, hasAudio: true, thumbs: [],
    analysis: {
      step,
      sharp: mk((i) => 0.5 + 0.1 * Math.sin(i)),
      motion: mk((i) => (peakAt !== undefined && Math.abs(i * step - peakAt) < 1 ? 0.8 : 0.2)),
      bright: mk(() => 0.5),
      loud: mk((i) => (peakAt !== undefined && Math.abs(i * step - peakAt) < 1 ? 0.9 : 0.1)),
    },
  };
}

function project(over: Partial<Project> = {}): Project {
  return {
    id: "p", name: "Montage du 5 déc.", createdAt: 0, updatedAt: 0, target: 30, pace: "normal",
    rushes: [rush("a", 12, 1), rush("b", 20, 2, 10), rush("c", 8, 3), rush("d", 15, 4)],
    edit: { segments: [], texts: [], clipVolume: 1, musicVolume: 0.9 }, styleVersion: 1, day: 3, ...over,
  };
}

describe("beats", () => {
  for (const bpm of [96, 120, 128, 140]) {
    it(`finds ${bpm} BPM in a click track`, () => {
      const sr = 22050;
      const b = analyzeBeats([clickTrack(bpm, 20, sr)], sr);
      const err = Math.min(Math.abs(b.bpm - bpm), Math.abs(b.bpm - bpm * 2), Math.abs(b.bpm - bpm / 2));
      expect(err).toBeLessThan(0.4);
      const period = 60 / b.bpm;
      const d = ((b.phase - 0.2) % period + period) % period;
      expect(Math.min(d, period - d)).toBeLessThan(0.04);
    });
  }
  it("tap tempo", () => {
    expect(tapTempo([0, 0.5, 1, 1.5, 2.0, 2.5])).toBe(120);
    expect(tapTempo([0, 0.5])).toBeNull();
  });
});

describe("montage", () => {
  it("fills the wished length with the hook first", () => {
    const p = project();
    const e = buildMontage(p, DEFAULT_STYLE);
    expect(Math.abs(editLength(e) - plannedLength(p))).toBeLessThan(0.05);
    expect(e.segments[0].rushId).toBe("b"); // the rush with the motion + sound peak
    expect(e.segments[0].in).toBeGreaterThan(8);
    expect(e.texts.find((t) => t.kind === "hook")?.text).toBe("Jour 3 / sur le Te Araroa");
    expect(e.texts.find((t) => t.kind === "label")?.text).toBe("Jour 3 · Te Araroa");
    for (const s of e.segments) {
      const r = p.rushes.find((x) => x.id === s.rushId)!;
      expect(s.in).toBeGreaterThanOrEqual(0);
      expect(s.out).toBeLessThanOrEqual(r.duration + 1e-6);
      expect(s.out - s.in).toBeGreaterThan(0.2);
    }
  });
  it("keeps the story order after the hook", () => {
    const p = project();
    const e = buildMontage(p, DEFAULT_STYLE);
    const order = e.segments.slice(1).map((s) => p.rushes.find((r) => r.id === s.rushId)!.shotAt);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("never uses the same moment twice", () => {
    const p = project({ target: 45 });
    const e = buildMontage(p, DEFAULT_STYLE);
    for (const a of e.segments) for (const b of e.segments) {
      if (a === b || a.rushId !== b.rushId) continue;
      expect(a.out <= b.in + 1e-6 || b.out <= a.in + 1e-6).toBe(true);
    }
  });
  it("cuts on the beat with music", () => {
    const music = { id: "m", name: "m", fileKey: "m", duration: 120, bpm: 120, phase: 0.1, start: 0.1, energy: Array(240).fill(0.5) };
    const p = project({ music });
    const e = buildMontage(p, DEFAULT_STYLE);
    for (const { end } of timeline(e)) expect(Math.abs(end / 0.5 - Math.round(end / 0.5))).toBeLessThan(1e-3);
    // (the site's look cuts clean; the flash on the drop is still there for a style that asks for it)
    expect(e.segments[1].enter).toBe("cut");
    expect(buildMontage(p, { ...DEFAULT_STYLE, motion: { ...DEFAULT_STYLE.motion, flashOnDrop: true } }).segments[1].enter).toBe("flash");
    expect(e.clipVolume).toBeLessThan(1);
  });
  it("short material gives a short video, not a broken one", () => {
    const p = project({ rushes: [rush("a", 3, 1)], target: 60 });
    const e = buildMontage(p, DEFAULT_STYLE);
    expect(editLength(e)).toBeLessThanOrEqual(3);
    expect(e.segments.length).toBeGreaterThan(0);
  });
  it("no rushes, no crash", () => {
    expect(buildMontage(project({ rushes: [] }), DEFAULT_STYLE).segments).toEqual([]);
  });
  it("keeps Ewan's own captions and hook text", () => {
    const p = project();
    const first = buildMontage(p, DEFAULT_STYLE);
    const hook = first.texts.find((t) => t.kind === "hook")!;
    const keep = [{ ...hook, text: "Mon hook" }, { id: "c1", kind: "caption" as const, text: "Salut", start: 3, end: 5, x: 0.5, y: 0.7, size: 0.05, anim: "words" as const }];
    const e = buildMontage(p, DEFAULT_STYLE, { keepTexts: keep, variant: 1 });
    expect(e.texts.find((t) => t.kind === "hook")!.text).toBe("Mon hook");
    expect(e.texts.find((t) => t.id === "c1")).toBeTruthy();
  });
  it("cut plans stay inside the limits", () => {
    const p = pacing(DEFAULT_STYLE, "nerveux");
    const plan = cutPlan(30, 1.5, p, 60 / 128);
    expect(plan.reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(28.5 + 1e-6);
    const free = cutPlan(30, 1.6, pacing(DEFAULT_STYLE, "calme"));
    expect(Math.abs(free.reduce((s, v) => s + v, 0) - 28.4)).toBeLessThan(0.05);
  });
  it("picks the loud part of the song", () => {
    const energy = Array(240).fill(0.2).map((v, i) => (i >= 120 && i < 180 ? 1 : v));
    const s = chooseMusicStart({ bpm: 120, phase: 0, energy, duration: 120 }, 30);
    expect(s).toBeGreaterThanOrEqual(56);
    expect(s).toBeLessThanOrEqual(62);
  });
});

describe("style", () => {
  it("fills missing fields and rejects wrong types", () => {
    const s = normalizeStyle({ version: 4, colors: { accent: "#00FF00", text: 3 }, pacing: { minCut: 0.5 } });
    expect(s.version).toBe(4);
    expect(s.colors.accent).toBe("#00FF00");
    expect(s.colors.text).toBe(DEFAULT_STYLE.colors.text);
    expect(s.pacing.minCut).toBe(0.5);
    expect(s.hook).toEqual(DEFAULT_STYLE.hook);
  });
  it("trek day", () => {
    expect(trekDay(new Date(2026, 11, 17))).toBe(1);
    expect(trekDay(new Date(2026, 11, 31))).toBe(15);
    expect(trekDay(new Date(2026, 11, 5))).toBeUndefined();
  });
});

describe("scarce material", () => {
  it("uses (nearly) all of the rushs when the wish is longer than them", () => {
    const p = project({ rushes: [rush("a", 8, 1), rush("b", 10, 2, 5), rush("c", 6, 3)], target: 30 });
    const e = buildMontage(p, DEFAULT_STYLE);
    expect(editLength(e)).toBeGreaterThan(plannedLength(p) * 0.8);
    for (const a of e.segments) for (const b of e.segments) {
      if (a === b || a.rushId !== b.rushId) continue;
      expect(a.out <= b.in + 1e-6 || b.out <= a.in + 1e-6).toBe(true);
    }
  });
  it("with music too, cuts stay on the beat", () => {
    const music = { id: "m", name: "m", fileKey: "m", duration: 40, bpm: 120, phase: 0.1, start: 0.1, energy: Array(80).fill(0.5) };
    const p = project({ rushes: [rush("a", 8, 1), rush("b", 10, 2, 5), rush("c", 6, 3)], target: 30, music });
    const e = buildMontage(p, DEFAULT_STYLE);
    expect(editLength(e)).toBeGreaterThan(18);
    for (const { end } of timeline(e)) expect(Math.abs(end / 0.5 - Math.round(end / 0.5))).toBeLessThan(1e-3);
  });
});
