import { describe, expect, it } from "vitest";
import { audibleMusic, audibleSfx, finishSize, freshEdit, hasEnglish, outSize, piecesOf, visibleTexts, withSong } from "../src/brain/finish";
import { editLength, pieceAt, timeline } from "../src/brain/edit";
import { sayTime, syllables } from "../src/render/claude";
import { ACTS, poseAt } from "../src/render/bot";
import { sanitizeFinish, readImport } from "../src/claude";
import { crc32, wav } from "../src/media/zip";
import { kitId, leadOf, startOf } from "../src/media/sfx";
import { KIT } from "../src/media/sfx-kit";
import { limitPeaks } from "../src/media/limit";
const FILES = Object.keys(import.meta.glob("../public/sfx/*.mp3", { query: "?url", import: "default", eager: true }));
import { docAt } from "../src/render/doc";
import { bedAt, levelAt, partAt, songFiles, whichSong } from "../src/media/song";
import type { Project, Rush } from "../src/types";

const rush = (w: number, h: number, d = 160): Rush => ({ id: "r1", name: "v.mov", fileKey: "k", size: 1, shotAt: 0, duration: d, width: w, height: h, hasAudio: true, thumbs: [] });
const project = (r: Rush): Project => ({ id: "p", name: "Fin", createdAt: 0, updatedAt: 0, rushes: [r], edit: freshEdit(r), mode: "finish" });

describe("finish mode", () => {
  it("keeps the video's own shape, short side 1080", () => {
    expect(finishSize({ width: 1080, height: 1920 })).toEqual({ w: 1080, h: 1920 });
    expect(finishSize({ width: 2160, height: 3840 })).toEqual({ w: 1080, h: 1920 });
    expect(finishSize({ width: 1920, height: 1080 })).toEqual({ w: 1920, h: 1080 });
    expect(finishSize({ width: 1080, height: 1350 })).toEqual({ w: 1080, h: 1350 });
    // wider than 16:9: the long side stops at 1920
    expect(finishSize({ width: 2400, height: 1000 })).toEqual({ w: 1920, h: 800 });
    expect(outSize(project(rush(1920, 1080)))).toEqual({ w: 1920, h: 1080 });
  });
  it("takes the documentary cut's shots, in order and within the video, and only plain matte names", () => {
    const p = project(rush(1080, 1920, 20));
    const e = sanitizeFinish({
      mattes: [{ file: "v11-1.mp4", at: 3 }, { file: "../x.mp4", at: 0 }, { file: "https://x.y/z.mp4", at: 0 }, { file: "a.mov", at: 1 }],
      motion: [{ kind: "doc", start: 0, end: 8, shots: [
        { t: 4, end: 99, look: "object", object: "peaks", marks: [4.5, 5], out: "shatter", at: [0.3, 0.4], tint: "red" },
        { t: 0, end: 4, look: "poster", tint: "#FF5A0A", y: 0.18, cut: "no", words: [{ s: "1350 KM", t: 0.1, y: 0.3, to: 1350 }, { s: "", t: 1 }, { s: "X".repeat(90), t: 1 }], en: "on foot" },
      ] }, { kind: "bot", start: 1, end: 2, shots: [{ t: 0, end: 1 }] }],
    }, p);
    expect(e.mattes).toEqual([{ file: "v11-1.mp4", at: 3 }]);
    const s = e.motion![0].shots!;
    expect(s.map((x) => [x.t, x.end, x.look])).toEqual([[0, 4, "poster"], [4, 20, "object"]]);
    expect(s[0].words).toHaveLength(2);
    expect(s[0]).toMatchObject({ tint: "#FF5A0A", y: 0.18, en: "on foot" });
    expect(s[0].cut).toBeUndefined();
    expect(s[1]).toMatchObject({ object: "peaks", marks: [4.5, 5], out: "shatter", at: [0.3, 0.4] });
    expect(s[1].tint).toBeUndefined();
    expect(e.motion![1].shots).toBeUndefined();
    expect(docAt(e.motion!, 3)).toBeTruthy();
    expect(docAt(e.motion!, 8.1)).toBeFalsy();
  });
  it("keeps the loudness line of his own sound, in order and within reason", () => {
    const p = project(rush(1080, 1920, 20));
    expect(sanitizeFinish({ sfx: [{ kind: "pop", t: 1 }], voice: [[5, 40], [1, 3], [2, "x"], [9, -200]] }, p).voice).toEqual([[1, 3], [5, 12], [9, -80]]);
    expect(sanitizeFinish({ sfx: [{ kind: "pop", t: 1 }], voice: "loud" }, p).voice).toBeUndefined();
  });
  it("is the whole video, one piece", () => {
    const e = freshEdit(rush(1080, 1920, 160.4));
    expect(e.segments).toHaveLength(1);
    expect(e.segments[0]).toMatchObject({ in: 0, out: 160.4 });
    expect(e.show).toEqual({ captions: true, motion: true, sfx: true, music: true, lang: "both" });
  });
  it("waits at Claude's pauses: the video is all there, the timeline longer", () => {
    const r = rush(1080, 1920, 60), segs = piecesOf(r, [{ at: 40, len: 6 }, { at: 10.5, len: 4 }]);
    const edit = { ...freshEdit(r), segments: segs };
    expect(segs.map((x) => [x.in, x.out, x.hold ?? 0])).toEqual([[0, 10.5, 0], [10.5, 10.5, 4], [10.5, 40, 0], [40, 40, 6], [40, 60, 0]]);
    expect(editLength(edit)).toBeCloseTo(70);
    expect(timeline(edit).map((x) => x.start)).toEqual([0, 10.5, 14.5, 44, 50]);
    expect(pieceAt(edit, 12)!.seg.hold).toBe(4);
    expect(pieceAt(edit, 15)!.seg.in).toBe(10.5);
    // a pause on the very first picture, or past the end, still leaves the whole video
    for (const at of [0, 99]) expect(piecesOf(r, [{ at, len: 2 }]).reduce((t, x) => t + (x.hold ? 0 : x.out - x.in), 0)).toBeCloseTo(60);
  });
  it("takes what Claude sent, made safe", () => {
    const p = project(rush(1080, 1920, 100));
    const e = sanitizeFinish({
      segments: [{ rushId: "zzz", in: 5, out: 9 }],
      texts: [{ kind: "caption", text: "Salut", start: 1, end: 2.5 }, { kind: "hook", text: "Jour 5 / Nelson", start: 0, end: 3, y: 0.3, size: 0.1, anim: "tube" }, { kind: "caption", text: "", start: 3, end: 4 }],
      motion: [{ kind: "map", start: 10, end: 14, from: 70, to: 90, full: true }, { kind: "laser", start: 1, end: 2 }, { kind: "chip", start: 99.9, end: 130, text: "NELSON", size: 9 }],
      sfx: [{ kind: "whoosh", t: 9.9, gain: 3 }, { kind: "explosion", t: 2 }],
    }, p);
    expect(e.segments).toHaveLength(1);
    expect(e.segments[0]).toMatchObject({ rushId: "r1", in: 0, out: 100 });
    expect(e.texts.map((t) => t.text)).toEqual(["Salut", "Jour 5 / Nelson"]);
    expect(e.motion!.map((m) => m.kind)).toEqual(["map", "chip"]);
    expect(e.motion![1]).toMatchObject({ end: 100, size: 3, text: "NELSON" });
    expect(e.sfx).toHaveLength(1);
    expect(e.sfx![0]).toMatchObject({ kind: "whoosh-fast-soft", t: 9.9, gain: 1 });
    expect(e.post).toBeUndefined();
    expect(sanitizeFinish({ sfx: [{ kind: "whoosh", t: 1 }], post: { title: "T".repeat(300), text: "Salut", tags: ["rando", 3] } }, p).post).toEqual({ title: "T".repeat(100), text: "Salut", tags: ["rando"] });
    expect(() => sanitizeFinish({ texts: [], motion: [], sfx: [] }, p)).toThrow();
  });
  it("reads a returned file for a finished video", () => {
    const p = project(rush(1080, 1920, 50));
    const r = readImport(JSON.stringify({ kind: "rushs-edit", app: "Rushs", v: 1, edit: { texts: [{ kind: "caption", text: "Ok", start: 0, end: 1 }], sfx: [{ kind: "pop", t: 0.5, gain: 0.4 }] } }), p);
    expect(r.edit.texts).toHaveLength(1); expect(r.edit.sfx).toHaveLength(1); expect(r.edit.segments[0].out).toBe(50);
  });
});

describe("subtitles in two languages", () => {
  const two = () => {
    const p = project(rush(1080, 1920, 50));
    p.edit.texts = [
      { id: "c1", kind: "caption", text: "Me voilà à Picton", start: 0, end: 2, x: 0.5, y: 0.77, size: 0.046, anim: "none", en: "Here I am in Picton" },
      { id: "c2", kind: "caption", text: "Sans traduction", start: 2, end: 3, x: 0.5, y: 0.77, size: 0.046, anim: "none" },
      { id: "h1", kind: "hook", text: "Jour 1", start: 0, end: 2, x: 0.5, y: 0.3, size: 0.1, anim: "tube" },
    ];
    return p;
  };
  it("keeps the English a file brings", () => {
    const p = project(rush(1080, 1920, 50));
    const e = sanitizeFinish({ texts: [{ kind: "caption", text: "Salut", en: "Hi", start: 1, end: 2 }, { kind: "caption", text: "Ok", start: 2, end: 3 }] }, p);
    expect(e.texts.map((t) => t.en)).toEqual(["Hi", undefined]);
  });
  it("shows French, English or both, as chosen", () => {
    const p = two();
    expect(hasEnglish(p)).toBe(true);
    // both (the default): the French with its English under it
    expect(visibleTexts(p)[0]).toMatchObject({ text: "Me voilà à Picton", en: "Here I am in Picton" });
    p.edit.show = { captions: true, motion: true, sfx: true, lang: "en" };
    const en = visibleTexts(p);
    expect(en[0]).toMatchObject({ text: "Here I am in Picton", en: undefined });
    expect(en[1].text).toBe("Sans traduction"); // no English: the French stays
    expect(en[2].text).toBe("Jour 1"); // titles are never touched
    p.edit.show = { captions: true, motion: true, sfx: true, lang: "fr" };
    expect(visibleTexts(p)[0]).toMatchObject({ text: "Me voilà à Picton", en: undefined });
    p.edit.show = { captions: false, motion: true, sfx: true, lang: "both" };
    expect(visibleTexts(p).map((t) => t.kind)).toEqual(["hook"]);
    // the project itself is never changed by what's shown
    expect(p.edit.texts[0].en).toBe("Here I am in Picton");
  });
});

describe("zip and wav", () => {
  it("crc32 matches the standard", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes a 16-bit mono wav", () => {
    const w = wav(new Float32Array([0, 1, -1, 0.5]), 16000);
    const d = new DataView(w.buffer);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe("RIFF");
    expect(d.getUint32(24, true)).toBe(16000);
    expect(d.getInt16(46, true)).toBe(32767);
    expect(d.getInt16(48, true)).toBe(-32767);
    expect(w.length).toBe(44 + 8);
  });
});

describe("sound effects", () => {
  it("are real sound files the app carries, every one listed", () => {
    expect(Object.keys(KIT).length).toBeGreaterThan(40);
    expect(FILES.length).toBe(Object.keys(KIT).length);
    for (const [id, k] of Object.entries(KIT)) {
      expect(FILES, id).toContain(`../public/sfx/${id}.mp3`);
      expect(k.at).toBeGreaterThanOrEqual(0);
      expect(k.at).toBeLessThanOrEqual(k.dur);
    }
  });
  it("land on their moment: a sound starts its lead before the cue's time", () => {
    expect(leadOf("reverse-whoosh-short-soft")).toBeGreaterThan(0.2);
    expect(startOf({ id: "a", kind: "reverse-whoosh-short-soft", t: 8.55, gain: 0.7 })).toBeCloseTo(8.55 - KIT["reverse-whoosh-short-soft"].at);
    expect(leadOf("nothing")).toBe(0);
  });
  it("still read the first files' names, as real sounds", () => {
    expect(kitId("whoosh")).toBe("whoosh-fast-soft");
    expect(kitId("ding")).toBe("tone-ding-mid");
    expect(kitId("boom-hit-medium")).toBe("boom-hit-medium");
    expect(kitId("toString")).toBe(null);
    expect(kitId("nope")).toBe(null);
    const p = project(rush(1080, 1920, 20));
    const e = sanitizeFinish({ sfx: [{ kind: "pop", t: 1, gain: 0.5 }, { kind: "money-register", t: 2, gain: 0.4 }, { kind: "fart", t: 3, gain: 1 }] }, p);
    expect(e.sfx!.map((c) => c.kind)).toEqual(["pop-medium-in", "money-register"]);
  });
});

describe("the finish mix's limiter", () => {
  it("keeps every sample under the ceiling, leaves quiet parts alone, and has no steps", () => {
    const sr = 48000, n = sr;
    const a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { a[i] = 0.3 * Math.sin(i / 7); b[i] = 0.3 * Math.cos(i / 9); }
    for (let i = 20000; i < 20300; i++) a[i] = 1.6 * Math.sin(i / 5);   // a loud hit, over 0 dBFS
    const quiet = a.slice(0, 19000);
    const touched = limitPeaks([a, b], sr, -1);
    expect(touched).toBeGreaterThan(0);
    const ceil = 10 ** (-1 / 20);
    for (let i = 0; i < n; i++) { expect(Math.abs(a[i])).toBeLessThanOrEqual(ceil + 1e-6); expect(Math.abs(b[i])).toBeLessThanOrEqual(ceil + 1e-6); }
    for (let i = 0; i < 19000; i++) expect(a[i]).toBe(quiet[i]);   // before the hit (beyond the look-ahead): untouched
  });
  it("does nothing to a mix that is already under the ceiling", () => {
    const a = new Float32Array(1000).fill(0.5);
    expect(limitPeaks([a], 48000, -1)).toBe(0);
    expect(a.every((x) => x === 0.5)).toBe(true);
  });
});

describe("second-generation motion", () => {
  it("keeps a route's line, its profile and its numbers, and a sticker's icon; drops what isn't valid", () => {
    const p = project(rush(1080, 1920, 30));
    const e = sanitizeFinish({ motion: [
      { kind: "route", start: 1, end: 6, path: [[174.1, -41.1], [174.0, -41.2], ["x", 1], [200, 0]], elev: [10, 200, "a", 150], km: 19, gain: 782, text: "QCT", sub: "A → B" },
      { kind: "sticker", start: 7, end: 9, text: "BEURK", icon: "food" },
      { kind: "sticker", start: 9, end: 10, text: "X", icon: "<script>" },
      { kind: "title", start: 0, end: 2, text: "JOUR 2 / DAY 2" },
      { kind: "warp", start: 0, end: 1 },
    ] }, p);
    expect(e.motion!.map((m) => m.kind)).toEqual(["route", "sticker", "sticker", "title"]);
    const r = e.motion![0];
    expect(r.path).toEqual([[174.1, -41.1], [174.0, -41.2]]);
    expect(r.elev).toEqual([10, 200, 150]);
    expect([r.km, r.gain]).toEqual([19, 782]);
    expect(e.motion![1].icon).toBe("food");
    expect(e.motion![2].icon).toBeUndefined();
  });
});

describe("third-generation scenes", () => {
  it("keeps every scene of a vlog with its moments, map and markers; drops what isn't valid", async () => {
    const { KINDS3 } = await import("../src/render/motion3");
    const p = project(rush(1080, 1920, 30));
    const e = sanitizeFinish({ motion: [
      ...KINDS3.map((kind, i) => ({ kind, start: i, end: i + 1, text: "A|B", items: ["X|Y"] })),
      { kind: "relief", start: 40, end: 44, marks: [41, "x", 42], at: [0.3, 0.6], data: [1, 2, null, 3], land: [[[174, -41], [174.1, -41], [174.1, -41.1]]], pins: [{ at: [174.05, -41.05], text: "PICTON", t: 0.5, h: 110, tone: "glacier" }, { at: ["a"], text: "NO" }] },
    ] }, p);
    expect(e.motion!.slice(0, KINDS3.length).map((m) => m.kind)).toEqual([...KINDS3]);
    const r = e.motion![KINDS3.length];
    expect(r.marks).toEqual([41, 42]);
    expect(r.at).toEqual([0.3, 0.6]);
    expect(r.land).toHaveLength(1);
    expect(r.pins!.map((q) => q.text)).toEqual(["PICTON"]);
  });
  it("knows every scene and every sound of the vlogs already published", async () => {
    const { readImport } = await import("../src/claude");
    const { KIT } = await import("../src/media/sfx-kit");
    const packs = import.meta.glob("../public/packs/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    expect(Object.keys(packs).length).toBeGreaterThan(2);
    for (const [f, text] of Object.entries(packs)) {
      const src = JSON.parse(text).edit, r = readImport(text, project(rush(1080, 1920, 400)));
      expect(r.unknown, f).toBe(0);
      expect(r.edit.motion!.length, f).toBe(src.motion.length);
      expect(r.edit.sfx!.length, f).toBe(src.sfx.length);
      for (const c of src.sfx) if (c.kind.includes("-")) expect(KIT[c.kind], c.kind).toBeDefined();
    }
  });
});

describe("Claude in the video", () => {
  const p = () => project(rush(1080, 1920, 30));
  it("keeps his appearances, lines and acts; drops acts he doesn't know, and counts them", () => {
    const edit = { motion: [{ kind: "bot", start: 1, end: 9, x: 0.3, y: 0.7, enter: "left", leave: "nowhere", beats: [{ t: 1.4, act: "judge" }, { t: 0, act: "wave" }, { t: 3, act: "twerk" }], lines: [{ t: 0.6, end: 3, fr: "Salut", en: "Hi", hot: "salut" }, { t: 4, fr: "" }] }] };
    const r = readImport(JSON.stringify({ edit }), p()), m = r.edit.motion![0];
    expect(m.beats!.map((b) => b.act)).toEqual(["wave", "judge"]);
    expect(m.lines).toHaveLength(1);
    expect([m.enter, m.leave]).toEqual(["left", undefined]);
    expect(r.unknown).toBe(1);
  });
  it("reads word-by-word subtitles, pauses and music, and nothing dangerous in the music's name", () => {
    const e = sanitizeFinish({ pauses: [{ at: 10, len: 5 }], subs: [{ start: 1, end: 3, en: "There", words: [{ s: "Voilà", t: 1 }, { s: "putain", t: 1.5, k: "boom" }, { s: "x", t: 2, k: "zzz" }] }, { start: 33, end: 34.5, words: [{ s: "Fin", t: 33 }] }], music: { file: "35dbad08-7ec.m4a", title: "Barnville" } }, p());
    expect(editLength(e)).toBeCloseTo(35);
    expect(e.subs![0].words.map((w) => w.k)).toEqual([undefined, "boom", undefined]);
    expect(e.subs![1].start).toBe(33); // after the pause, past the video's own length
    expect(e.music).toEqual({ file: "35dbad08-7ec.m4a", title: "Barnville" });
    for (const file of ["../../x.m4a", "https://x.y/z.mp3", "a.js"]) expect(sanitizeFinish({ music: { file }, sfx: [{ kind: "pop", t: 1 }] }, p()).music).toBeUndefined();
  });
  it("takes several of his songs in one video, and tells them apart by their length", () => {
    const e = sanitizeFinish({ sfx: [{ kind: "pop", t: 1 }], music: { file: "a.m4a", title: "Libre", song: { title: "くじら島より + Boys", duration: 121.9, files: [{ title: "くじら島より", duration: 121.9, url: "x" }, { title: "Boys", duration: 170.3 }], levels: [[0, -9]], parts: [{ from: 7, at: 0, end: 33 }, { from: 1, at: 37, end: 57, file: 1 }, { from: 0, at: 60, end: 80, file: 7 }] } } }, project(rush(1080, 1920, 100)));
    const s = e.music!.song!; expect(s.files).toEqual([{ title: "くじら島より", duration: 121.9 }, { title: "Boys", duration: 170.3 }]); expect(s.parts.map((q) => q.file)).toEqual([undefined, 1]);
    expect(songFiles(s).length).toBe(2); expect([whichSong(s, 121.2), whichSong(s, 170.9), whichSong(s, 193)]).toEqual([0, 1, -1]);
    expect(songFiles({ title: "Seul", duration: 60, parts: [], levels: [] })).toEqual([{ title: "Seul", duration: 60 }]);
  });
  it("lays his own song over the free music, a minute at most, and never says where to find it", () => {
    const e = sanitizeFinish({ sfx: [{ kind: "pop", t: 1 }], music: { file: "a.m4a", title: "Libre", song: { title: "Deux frères", file: "https://x.y/z.mp3", url: "x", duration: 245, levels: [[8, 4], [0, -12], [7, -12], ["a", 1], [9, 99]], parts: [
      { from: 40, at: 8, end: 28, in: 0.01, out: 1 }, { from: 0, at: 30, end: 95 }, { from: 70, at: 32, end: 40 }] } } }, project(rush(1080, 1920, 100)));
    const song = e.music!.song!;
    expect(song).toEqual({ title: "Deux frères", duration: 245, levels: [[0, -12], [7, -12], [8, 4], [9, 12]], parts: [{ from: 40, at: 8, end: 28, in: 0.01, out: 1 }, { from: 70, at: 32, end: 40, in: undefined, out: undefined }] });
    expect(bedAt(song, 5)).toBe(1); expect(bedAt(song, 7.99)).toBeLessThan(0.1); expect(bedAt(song, 20)).toBe(0); expect(bedAt(song, 29)).toBe(1); expect(bedAt(song, 60)).toBe(1);
    expect(partAt(song.parts[0], 7.9)).toBe(0); expect(partAt(song.parts[0], 20)).toBe(1); expect(partAt(song.parts[0], 27.5)).toBeCloseTo(0.5);
    expect(levelAt(song.levels, 3)).toBeCloseTo(10 ** (-12 / 20)); expect(levelAt(song.levels, 7.5)).toBeCloseTo(10 ** (-4 / 20)); expect(levelAt(song.levels, 50)).toBeCloseTo(10 ** (12 / 20));
    const q = project(rush(1080, 1920, 100)); q.edit.music = { file: "a.m4a", title: "Libre", key: "music-1", song: { ...song } };
    expect(audibleMusic(q)!.key).toBe("music-1"); expect(withSong(q)).toBe(false);
    q.edit.music.song!.key = "song-1"; expect(audibleMusic(q)!.key).toBe("song-1"); expect(withSong(q)).toBe(true);
    q.edit.show = { captions: true, motion: true, sfx: true, music: true, song: false }; expect(audibleMusic(q)!.key).toBe("music-1"); expect(withSong(q)).toBe(false);
  });
  it("plays the music only once it is on the phone, and as loud as chosen", () => {
    const q = p(); q.edit.music = { file: "a.m4a", title: "A" };
    expect(audibleMusic(q)).toBeNull();
    q.edit.music.key = "music-1"; expect(audibleMusic(q)).toEqual({ key: "music-1", gain: 1 });
    q.edit.musicGain = 0.5; expect(audibleMusic(q)!.gain).toBe(0.5);
    q.edit.show = { captions: true, motion: true, sfx: true, music: false }; expect(audibleMusic(q)).toBeNull();
  });
  it("has a pose, all finite, for every act at any moment", () => {
    const flat = (v: unknown): number[] => (typeof v === "number" ? [v] : Array.isArray(v) ? v.flatMap(flat) : []);
    for (const act of ACTS) for (const t of [0, 0.05, 0.4, 1.3, 7.7]) {
      const q = poseAt([{ t: 0, act: "idle" }, { t: 0.01, act }], t, 0.5);
      for (const v of Object.values(q)) for (const n of flat(v)) expect(Number.isFinite(n), `${act} ${t}`).toBe(true);
    }
  });
  it("moves smoothly: nothing on him jumps from one frame to the next, whatever he does after what", () => {
    const acts = ACTS.filter((a) => a !== "run" && a !== "dead"), beats = acts.map((act, i) => ({ t: i * 0.9, act }));
    let prev: number[] | undefined;
    for (let f = 0; f < acts.length * 27; f++) {
      const q = poseAt(beats, f / 30), now = [q.x, q.y, (q.rot + q.nod) * 110, q.yaw * 60, q.l[0], q.l[1], q.r[0], q.r[1], q.ant * 40];
      if (prev) now.forEach((v, i) => expect(Math.abs(v - prev![i]), `${acts[Math.floor(f / 27)]} ${i} ${f}`).toBeLessThan(42));
      prev = now;
    }
  });
  it("keeps the words that act and the ones that become labels, and only those it knows", () => {
    const e = sanitizeFinish({ subs: [{ start: 0, end: 2, look: "pile", words: [{ s: "l'eau", t: 0.2, fx: "eau" }, { s: "spot", t: 0.5, pin: { x: 0.3, y: 0.4, until: 4, en: "the spot" } }, { s: "non", t: 1, fx: "boum", pin: { x: 9, y: 0.4, until: 4 } }] }] }, project(rush(1080, 1920)));
    expect(e.subs![0].look).toBe("pile");
    expect(e.subs![0].words.map((w) => [w.fx, w.pin?.en])).toEqual([["eau", undefined], [undefined, "the spot"], [undefined, undefined]]);
  });
  it("keeps a question mark with its word", () => {
    expect(new Set(syllables("« En forme », maître ? Tu soufflais.").map((x) => x.w)).size).toBe(5);
  });
  it("has his own volume: his voice can be cut, the other sounds stay", () => {
    const p = { edit: { sfx: [{ id: "a", kind: "bot-m1", t: 1, gain: 0.5 }, { id: "b", kind: "swish-soft", t: 2, gain: 0.5 }], botGain: 0, sfxGain: 0.5 } } as unknown as Project;
    expect(audibleSfx(p).map((c) => [c.id, c.gain])).toEqual([["b", 0.2]]);
  });
  it("keeps day 7's scenes and Claude on his zip line", () => {
    const p = project(rush(1080, 1920, 20)), e = sanitizeFinish({ motion: [...["scan", "radio", "passerelle", "ponts", "vertige", "eiffel", "combat", "plan"].map((kind, i) => ({ kind, start: i, end: i + 2, marks: [1], gain: 826, items: ["A"], elev: [1, 2, 3], data: [0, 10.6], from: 9.6, km: 19.9 })), { kind: "bot", start: 9, end: 13, enter: "zip", track: [540, 900, 1, 0.2, 541, 901, 1, 0.1], data: [-0.2, -0.19], beats: [{ t: 0, act: "hang" }], lines: [{ t: 1, fr: "Une IA, ça compte pas.", tag: "CLAUDE, SON IA", over: true }] }] }, p);
    expect(e.motion?.length).toBe(9); expect(e.motion?.find((m) => m.kind === "eiffel")).toMatchObject({ gain: 826, marks: [1] }); expect(e.motion?.find((m) => m.kind === "plan")).toMatchObject({ km: 19.9, from: 9.6, elev: [1, 2, 3] });
    expect(e.motion?.find((m) => m.kind === "bot")).toMatchObject({ enter: "zip", data: [-0.2, -0.19], beats: [{ act: "hang" }], lines: [{ over: true, tag: "CLAUDE, SON IA" }] });
  });
  it("keeps day 8's scenes, and Claude coming out of the rucksack", () => {
    const kinds = ["palettes", "compteur", "biome", "carnet", "boussole", "recharge", "choix", "equilibre", "grandit", "guirlande", "etoiles"];
    const p = project(rush(1080, 1920, 20)), e = sanitizeFinish({ motion: [...kinds.map((kind, i) => ({ kind, start: i, end: i + 2, marks: [1], items: ["A|B"], from: 10, to: 10.6, km: 19.9, data: [0, 10.6], elev: [1, 2, 3], at: [0.4, 0.6], mask: [[1, 2, 3, 4, 5, 6, 7, 8]] })), { kind: "bot", start: 12, end: 16, enter: "sac", leave: "sac", track: [430, 1200, 1, 0, 431, 1201, 1, 0], mask: [[1, 2, 3, 4, 5, 6, 7, 8]], lines: [{ t: 1, fr: "+1 246 m, maître.", tag: "CLAUDE, SON IA", over: true }] }] }, p);
    expect(e.motion?.map((m) => m.kind)).toEqual([...kinds, "bot"]); expect(e.motion?.find((m) => m.kind === "compteur")).toMatchObject({ from: 10, to: 10.6 }); expect(e.motion?.find((m) => m.kind === "palettes")?.mask).toHaveLength(1);
    expect(e.motion?.find((m) => m.kind === "bot")).toMatchObject({ enter: "sac", leave: "sac", mask: [[1, 2, 3, 4, 5, 6, 7, 8]] });
  });
  it("keeps days 2 and 3's scenes, and Claude walking on a picture that lies on its side", async () => {
    const { KINDS9 } = await import("../src/render/motion9");
    const p = project(rush(1080, 1920, 40)), e = sanitizeFinish({ motion: [...KINDS9.map((kind, i) => ({ kind, start: i, end: i + 2, marks: [0.5, 1], text: "A|B", sub: "C|D", items: ["A|B|C|5"], km: 19, gain: 782, to: 95, data: [0, 50, 100], elev: [1, 2, 3], at: [0.4, 0.6], track: [540, 900, 1, 0], mask: [[1, 2, 3, 4, 5, 6, 7, 8]] })), { kind: "bot", start: 30, end: 34, enter: "pop", track: [318, 835, 1, 1.571, 318, 835, 1, 1.5], lines: [{ t: 0.4, fr: "C'est penché, maître.", tag: "CLAUDE, SON IA" }] }] }, p);
    expect(e.motion?.map((m) => m.kind)).toEqual([...KINDS9, "bot"]); expect(e.motion?.[0]).toMatchObject({ km: 19, gain: 782, elev: [1, 2, 3], marks: [0.5, 1] }); expect(e.motion?.find((m) => m.kind === "aura")?.mask).toHaveLength(1);
    expect(e.motion?.find((m) => m.kind === "bot")?.track).toEqual([318, 835, 1, 1.571, 318, 835, 1, 1.5]);
  });
  it("tips the picture over once: it starts on its side, lands upright, and settles", async () => {
    const { tipped, heap } = await import("../src/render/motion9"), T0 = 1.78, T1 = 2.3, at = (t: number) => tipped(t, T0, T1);
    expect(at(0)).toBe(0); expect(Math.abs(at(1.6))).toBeLessThan(0.03); expect(at(T1)).toBeCloseTo(1, 5); expect(at(6)).toBeCloseTo(1, 3);
    for (let t = 0; t < 6; t += 1 / 60) { const v = at(t); expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThan(-0.05); expect(v).toBeLessThanOrEqual(1.0001); }
    expect(heap(690)).toBeGreaterThan(heap(400)); expect(heap(690)).toBeGreaterThan(heap(1000));
  });
  it("knows the receipt, the end card and Claude's introduction, whose line may break where he wants", () => {
    const p = project(rush(1080, 1920, 20)), e = sanitizeFinish({ motion: [{ kind: "ticket", start: 1, end: 5, text: "A|B", items: ["X|Y"], to: 300, sub: "AÏE|OUCH", marks: [0.2, 1, 2] }, { kind: "outro", start: 17, end: 20, text: "LIEN EN BIO|LINK IN BIO" }, { kind: "plante", start: 15, end: 16, text: "KM", to: 141.6, track: [540, 900, 1, 0, 541, 901, 1.01, 0], mask: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], []] }, { kind: "sandfly", start: 16, end: 17, text: "2 à 3 mm" }, { kind: "coeurs", start: 10, end: 14, from: 5, to: 5, marks: [1, 2], data: [1, 0.5] }, { kind: "bot", start: 6, end: 9, lines: [{ t: 0.4, fr: "Son IA de poche.\nIl marche, je commente.", en: "Hi", name: true }] }] }, p);
    expect(e.motion?.map((m) => m.kind).sort()).toEqual(["bot", "coeurs", "outro", "plante", "sandfly", "ticket"]);
    const bot = e.motion?.find((m) => m.kind === "bot"); expect(bot?.lines?.[0]).toMatchObject({ name: true, fr: "Son IA de poche.\nIl marche, je commente." });
    expect(syllables("a b\nc d").at(-1)?.w).toBe(3);
  });
  it("speaks at a steady pace: every word has its syllables, in order", () => {
    const s = syllables("Trois jours sans douche. Je précise, au cas où, 22 km.");
    expect(new Set(s.map((x) => x.w)).size).toBe(11);
    for (let i = 1; i < s.length; i++) expect(s[i].t).toBeGreaterThan(s[i - 1].t);
    expect(sayTime("Même les possums ont changé de vallée, putain.")).toBeLessThan(3);
    expect(sayTime("")).toBe(0);
  });
});

describe("a file newer than the app", () => {
  it("is imported with what this version knows, and counts what it doesn't (so the update is asked for)", async () => {
    const { readImport } = await import("../src/claude");
    const p = project(rush(1080, 1920, 30));
    const r = readImport(JSON.stringify({ kind: "rushs-edit", edit: { texts: [], motion: [{ kind: "sticker", start: 1, end: 2, text: "A" }, { kind: "hologram", start: 2, end: 3 }], sfx: [{ kind: "pop", t: 1, gain: 0.4 }, { kind: "laser-9000", t: 2, gain: 0.4 }] } }), p);
    expect(r.edit.motion!.map((m) => m.kind)).toEqual(["sticker"]);
    expect(r.unknown).toBe(2);
  });
});

describe("the weight of an export", () => {
  it("stays close to the source, and under what Instagram takes when it is long", async () => {
    const { FILE_MAX, pictureRate } = await import("../src/render/export");
    expect(pictureRate(15e6, 77)).toBe(16e6); expect(pictureRate(4e6, 60)).toBe(8e6); expect(pictureRate(null, 60)).toBe(12e6);
    for (const s of [120, 162, 300, 420]) expect(((pictureRate(15e6, s) + 112_000) * s) / 8, `${s}s`).toBeLessThanOrEqual(FILE_MAX);
  });
});
