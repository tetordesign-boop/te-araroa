import { describe, expect, it } from "vitest";
import { allPhrases, buildTalk, phrasesOf, roleOf, voiceTimeline } from "../src/brain/derush";
import { buildMontage, editLength, timeline } from "../src/brain/montage";
import { DEFAULT_STYLE } from "../src/style";
import type { Project, Rush } from "../src/types";

/** A rush with speech where `talk` says (in seconds), 0.1 s voice cells. */
function rush(id: string, duration: number, shotAt: number, talk: [number, number][] = []): Rush {
  const n = Math.ceil(duration / 0.5);
  const cells = Math.ceil(duration / 0.1);
  const voice = Array.from({ length: cells }, (_, i) => (talk.some(([a, b]) => i * 0.1 >= a && i * 0.1 < b) ? 0.8 : 0.02));
  return {
    id, name: `${id}.mov`, fileKey: id, size: 1, shotAt, duration, width: 1080, height: 1920, hasAudio: true, thumbs: [],
    analysis: { step: 0.5, motion: Array(n).fill(0.3).map((v, i) => v + (i % 5) * 0.05), sharp: Array(n).fill(0.6), bright: Array(n).fill(0.5), loud: Array(n).fill(0.2), vstep: 0.1, voice },
  };
}
const project = (rushes: Rush[], extra: Partial<Project> = {}): Project => ({
  id: "p", name: "Montage du 16 déc.", createdAt: 0, updatedAt: 0, target: 30, pace: "normal", rushes,
  edit: { segments: [], texts: [], clipVolume: 1, musicVolume: 0.9 }, styleVersion: 1, day: 1, ...extra,
});

describe("derush", () => {
  const talker = rush("a", 30, 1, [[1, 4], [6.5, 11], [11.3, 13], [17, 22]]);
  const broll1 = rush("b", 12, 2);
  const broll2 = rush("c", 9, 3);
  it("finds the phrases (a short breath does not cut a sentence)", () => {
    const ph = phrasesOf(talker);
    expect(ph.length).toBe(3);
    expect(ph[1].in).toBeCloseTo(6.5, 1);
    expect(ph[1].out).toBeCloseTo(13, 1);
  });
  it("tells parole from B-roll, and Ewan's say wins", () => {
    expect(roleOf(talker)).toBe("parole");
    expect(roleOf(broll1)).toBe("broll");
    expect(roleOf({ ...talker, roleSet: "broll" })).toBe("broll");
  });
  it("the words are the sound, back to back, the picture matches them", () => {
    const e = buildMontage(project([talker, broll1, broll2]), DEFAULT_STYLE);
    expect(e.voice?.length).toBe(3);
    const said = e.voice!.reduce((s, v) => s + v.out - v.in, 0);
    expect(editLength(e)).toBeCloseTo(said, 2);
    // the start on the speaker's face, in sync with his first words
    expect(e.segments[0].rushId).toBe("a");
    expect(e.segments[0].in).toBeCloseTo(e.voice![0].in, 3);
    // B-roll over the words, and every jump cut hidden under it
    expect(e.segments.some((s) => s.rushId === "b" || s.rushId === "c")).toBe(true);
    const tl = timeline(e);
    for (const v of voiceTimeline(e).slice(1)) {
      const at = tl.find((x) => v.start >= x.start && v.start < x.end)!;
      expect(at.seg.rushId).not.toBe("a");
    }
    // the speaker's shots are in sync with what is heard
    for (const x of tl.filter((x) => x.seg.rushId === "a")) {
      const v = voiceTimeline(e).find((v) => x.start >= v.start - 1e-6 && x.start < v.end)!;
      expect(x.seg.in).toBeCloseTo(v.clip.in + (x.start - v.start), 2);
    }
    expect(e.musicVolume).toBe(0.9);
  });
  it("a phrase taken out is out", () => {
    const p = project([talker, broll1]);
    const key = allPhrases(p)[1].key;
    const e = buildTalk({ ...p, dropped: [key] }, DEFAULT_STYLE)!;
    expect(e.voice!.length).toBe(2);
    expect(e.voice!.some((v) => Math.abs(v.in - 6.5) < 0.2)).toBe(false);
  });
  it("without B-roll the speaker stays, every other phrase a little closer", () => {
    const e = buildMontage(project([talker]), DEFAULT_STYLE);
    expect(e.segments.every((s) => s.rushId === "a")).toBe(true);
    expect(e.segments.some((s) => s.zoomFrom > 1.05)).toBe(true);
  });
  it("no speech at all: the plain montage", () => {
    const e = buildMontage(project([broll1, broll2]), DEFAULT_STYLE);
    expect(e.voice).toBeUndefined();
    expect(e.segments.length).toBeGreaterThan(2);
  });
});
