// The derush: when Ewan talks in some rushs, the words carry the story and the other rushs are B-roll over them.
//
//   · each rush is "parole" (someone speaks in much of it) or "B-roll" (pictures), from the speech found in its
//     sound (media/voice.ts); Ewan can say otherwise, rush by rush;
//   · the speech is cut into phrases: the silences, the breaths, the "euh…" pauses between them go; the phrases
//     follow each other in the order they were said, and Ewan can take any of them out;
//   · the picture: Ewan's face at the start (the first words are the hook), then B-roll over the jump cuts between
//     phrases and in the middle of long ones, each shot the best moment left in a B-roll rush; with no B-roll, the
//     jump cuts are softened by a punch-in on every other phrase.

import type { Edit, Project, Rush, RushRole, Segment, Style, TextLayer, VoiceClip } from "../types";
import { labelText } from "../style";
import { bestWindow, scoreRushes, uid, type BuildOptions, type Scored } from "./montage";

export interface Phrase { key: string; rushId: string; in: number; out: number }

const round = (v: number) => Math.round(v * 1000) / 1000;
/** the longest the derushed speech may run: a short, not a film */
export const MAX_TALK = 180;

/** The phrases said in a rush, in order. */
export function phrasesOf(rush: Rush): Phrase[] {
  const v = rush.analysis?.voice;
  const st = rush.analysis?.vstep ?? 0.1;
  if (!v?.length || !rush.hasAudio) return [];
  // a phrase starts where the score is clearly speech and lasts while it stays somewhat so
  const raw: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= v.length; i++) {
    const x = i < v.length ? v[i] : 0;
    if (start < 0 && x >= 0.4) start = i;
    else if (start >= 0 && x < 0.2) { raw.push([start * st, i * st]); start = -1; }
  }
  // a breath inside a sentence (under half a second) doesn't cut it in two
  const merged: [number, number][] = [];
  for (const r of raw) {
    const last = merged[merged.length - 1];
    if (last && r[0] - last[1] < 0.45) last[1] = r[1];
    else merged.push([...r]);
  }
  return merged
    .map(([a, b]) => [Math.max(0, a), Math.min(rush.duration, b)] as [number, number])
    .filter(([a, b]) => b - a >= 0.5) // (a cough, a click)
    .map(([a, b]) => ({ key: phraseKey(rush.id, a), rushId: rush.id, in: round(a), out: round(b) }));
}

export const phraseKey = (rushId: string, at: number) => `${rushId}@${Math.round(at * 10)}`;

/** Ewan's say, else: a rush where he speaks for a good part of it is a "parole" rush. */
export function roleOf(rush: Rush): RushRole {
  if (rush.roleSet) return rush.roleSet;
  return autoRole(rush);
}
export function autoRole(rush: Rush): RushRole {
  const said = phrasesOf(rush).reduce((s, p) => s + p.out - p.in, 0);
  return said >= Math.max(1.5, 0.25 * rush.duration) ? "parole" : "broll";
}

/** A rush measured before the speech was looked for (it can be measured again from the copy on the phone). */
export const needsVoice = (r: Rush) => r.hasAudio && !r.analysis?.voice;

/** The phrases the montage will say, in order (without the ones Ewan took out), within MAX_TALK. */
export function talkPhrases(project: Project): Phrase[] {
  const dropped = new Set(project.dropped ?? []);
  const out: Phrase[] = [];
  let total = 0;
  for (const r of [...project.rushes].sort((a, b) => a.shotAt - b.shotAt)) {
    if (roleOf(r) !== "parole") continue;
    for (const p of phrasesOf(r)) {
      if (dropped.has(p.key)) continue;
      if (total + (p.out - p.in) > MAX_TALK) return out;
      out.push(p);
      total += p.out - p.in;
    }
  }
  return out;
}

/** All the phrases of the parole rushs, taken out or not (for the list Ewan edits). */
export function allPhrases(project: Project): (Phrase & { dropped: boolean })[] {
  const dropped = new Set(project.dropped ?? []);
  return [...project.rushes].sort((a, b) => a.shotAt - b.shotAt).filter((r) => roleOf(r) === "parole").flatMap((r) => phrasesOf(r).map((p) => ({ ...p, dropped: dropped.has(p.key) })));
}

/** The montage around the words, or null when nobody speaks in the rushs (the plain montage then). */
export function buildTalk(project: Project, style: Style, opts: BuildOptions = {}): Edit | null {
  const phrases = talkPhrases(project);
  if (!phrases.length) return null;
  const variant = opts.variant ?? 0;
  const music = project.music;

  // 1. the words, back to back
  const voice: VoiceClip[] = phrases.map((p) => ({ id: uid(), rushId: p.rushId, in: p.in, out: p.out }));
  const starts: number[] = [];
  let L = 0;
  for (const v of voice) { starts.push(L); L += v.out - v.in; }
  L = round(L);

  // 2. where B-roll goes: over each jump cut (a little before, more after) and in any long stretch of face
  const scored = scoreRushes(project.rushes);
  const broll = scored.filter((s) => roleOf(s.rush) === "broll" && s.rush.duration >= 0.8);
  const FACE = Math.min(1.8, L); // the first words on Ewan's face: they are the hook
  let covers: [number, number][] = [];
  if (broll.length) {
    for (let i = 1; i < starts.length; i++) covers.push([starts[i] - 0.6, starts[i] + 1.4]);
    covers = mergeSpans(covers.map(([a, b]) => [Math.max(FACE, a), Math.min(L, b)] as [number, number]).filter(([a, b]) => b - a > 0.5), 0.9);
    // no more than 4.5 s of face without a cutaway
    const filled: [number, number][] = [];
    let t = FACE;
    for (const c of [...covers, [L, L] as [number, number]]) {
      for (let gap = c[0] - t; gap > 4.5; gap = c[0] - t) {
        const mid = t + Math.min(gap / 2, 3);
        filled.push([mid - 1.1, mid + 1.1]);
        t = mid + 1.1;
      }
      if (c[1] > c[0]) filled.push(c);
      t = Math.max(t, c[1]);
    }
    covers = mergeSpans(filled.map(([a, b]) => [Math.max(FACE, a), Math.min(L - 0.3, b)] as [number, number]).filter(([a, b]) => b - a >= 0.8), 0.9);
  }

  // 3. the B-roll shots for each cover: the best moments left, never the same rush twice in a row
  const taken = new Map<string, [number, number][]>(broll.map((s) => [s.rush.id, []]));
  const pieces: { at: number; len: number; rushId: string; start: number }[] = [];
  let last = "";
  let n = 0;
  for (const [a, b] of covers) {
    const k = Math.max(1, Math.ceil((b - a) / 2.4));
    const len = (b - a) / k;
    for (let j = 0; j < k; j++) {
      const options = broll
        .map((sc) => ({ sc, w: bestWindow(sc, Math.min(len, sc.rush.duration), taken.get(sc.rush.id)!, "quality", 0.35) }))
        .filter((o): o is { sc: Scored; w: NonNullable<typeof o.w> } => !!o.w && o.w.len >= len - 1e-6)
        .map((o) => ({ ...o, score: o.w.score - (o.sc.rush.id === last ? 0.25 : 0) }))
        .sort((x, y) => y.score - x.score);
      const pick = options[Math.min(options.length - 1, n === 0 ? variant % Math.max(1, options.length) : 0)];
      n++;
      if (!pick) continue; // (no B-roll long enough left: the face stays)
      taken.get(pick.sc.rush.id)!.push([pick.w.start - 0.3, pick.w.start + len + 0.3]);
      pieces.push({ at: a + j * len, len, rushId: pick.sc.rush.id, start: pick.w.start });
      last = pick.sc.rush.id;
    }
  }

  // 4. the picture, from start to end: the speaker in sync with his words, the B-roll pieces over them
  const segments: Segment[] = [];
  const face = (a: number, b: number) => {
    for (let i = 0; i < voice.length; i++) {
      const s = starts[i], e = starts[i] + (voice[i].out - voice[i].in);
      const x = Math.max(a, s), y = Math.min(b, e);
      if (y - x < 0.02) continue;
      // every other phrase a little closer: the jump cut reads as a cut, not a glitch
      const z = i % 2 === 1 && !broll.length ? 1.1 : i % 2 === 1 ? 1.06 : 1;
      segments.push({ id: uid(), rushId: voice[i].rushId, in: round(voice[i].in + (x - s)), out: round(voice[i].in + (y - s)), zoomFrom: z, zoomTo: z, focusX: 0.5, enter: "cut", why: i === 0 && x < 0.01 ? "Le hook : tes premiers mots, face caméra" : `Parole, phrase ${i + 1}` });
    }
  };
  let t = 0;
  pieces.sort((p, q) => p.at - q.at);
  const zoom = style.motion.zoom;
  pieces.forEach((p, i) => {
    if (p.at - t > 0.02) face(t, p.at);
    const zin = i % 2 === 0;
    segments.push({ id: uid(), rushId: p.rushId, in: round(p.start), out: round(p.start + p.len), zoomFrom: zin ? 1 : 1 + zoom, zoomTo: zin ? 1 + zoom : 1, focusX: 0.5, enter: "cut", why: "B-roll sur ta voix" });
    t = p.at + p.len;
  });
  if (L - t > 0.02) face(t, L);

  // 5. texts: the hook title over the first words, the day label, Ewan's own subtitles kept
  const texts: TextLayer[] = [];
  const kept = opts.keepTexts ?? [];
  const oldHook = kept.find((x) => x.kind === "hook");
  const fresh = opts.restyle || !oldHook;
  const hookText = oldHook?.text || (project.name && !/^Montage\b/.test(project.name) ? project.name : style.text.mode === "ecran" ? (project.day ? `Jour ${project.day} / sur le Te Araroa` : "Ce que personne / ne te montre") : project.day ? `Jour ${project.day} sur le *Te Araroa*` : "Ce que *personne* ne te montre");
  texts.push({ id: oldHook?.id ?? uid(), kind: "hook", text: hookText, start: 0, end: Math.min(style.hook.hold, L), x: fresh ? 0.5 : oldHook!.x, y: fresh ? style.hook.y : oldHook!.y, size: fresh ? style.hook.size : oldHook!.size, anim: fresh ? style.hook.anim : oldHook!.anim });
  const label = labelText(style, project.day);
  const oldLabel = kept.find((x) => x.kind === "label");
  if (label || oldLabel) texts.push({ id: oldLabel?.id ?? uid(), kind: "label", text: oldLabel?.text || label, start: 0, end: L, x: oldLabel?.x ?? 0.5, y: oldLabel?.y ?? 0.075, size: oldLabel?.size ?? 0.04, anim: "none" });
  for (const x of kept) {
    if (x.kind === "hook" || x.kind === "label" || x.start >= L) continue;
    const re = opts.restyle && x.kind === "caption" ? { y: style.caption.y, size: style.caption.size, anim: style.caption.anim, x: 0.5 } : {};
    texts.push({ ...x, ...re, end: Math.min(x.end, L) });
  }
  // the words first; a song, if any, stays low under them
  return { segments, voice, texts, clipVolume: 1, musicVolume: music ? 0.14 : 0.9 };
}

/** Spans sorted and joined when they touch or are closer than `gap`. */
function mergeSpans(spans: [number, number][], gap: number): [number, number][] {
  const out: [number, number][] = [];
  for (const s of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && s[0] - last[1] < gap) last[1] = Math.max(last[1], s[1]);
    else out.push([...s]);
  }
  return out;
}

/** Where each voice clip sits on the montage's timeline. */
export function voiceTimeline(edit: Edit): { clip: VoiceClip; start: number; end: number }[] {
  const out: { clip: VoiceClip; start: number; end: number }[] = [];
  let t = 0;
  for (const clip of edit.voice ?? []) { const len = clip.out - clip.in; out.push({ clip, start: t, end: t + len }); t += len; }
  return out;
}

/** The speaker in sync with his words over [a, b] of the timeline (one shot per phrase it crosses). */
export function faceFor(edit: Edit, a: number, b: number): Segment[] {
  const out: Segment[] = [];
  voiceTimeline(edit).forEach(({ clip, start, end }, i) => {
    const x = Math.max(a, start), y = Math.min(b, end);
    if (y - x < 0.02) return;
    const z = i % 2 === 1 ? 1.06 : 1;
    out.push({ id: uid(), rushId: clip.rushId, in: round(clip.in + (x - start)), out: round(clip.in + (y - start)), zoomFrom: z, zoomTo: z, focusX: 0.5, enter: "cut", why: `Parole, phrase ${i + 1}` });
  });
  return out;
}

/** A B-roll shot of `len` seconds, the best moment not yet on screen (another one for each `variant`). */
export function brollFor(project: Project, edit: Edit, len: number, variant = 0): Segment | null {
  const taken = new Map<string, [number, number][]>();
  for (const s of edit.segments) (taken.get(s.rushId) ?? taken.set(s.rushId, []).get(s.rushId)!).push([s.in - 0.3, s.out + 0.3]);
  const options = scoreRushes(project.rushes)
    .filter((sc) => roleOf(sc.rush) === "broll" && sc.rush.duration >= len)
    .map((sc) => ({ sc, w: bestWindow(sc, len, taken.get(sc.rush.id) ?? [], "quality", 0.35) }))
    .filter((o): o is { sc: Scored; w: NonNullable<typeof o.w> } => !!o.w)
    .sort((x, y) => y.w.score - x.w.score);
  const pick = options[variant % Math.max(1, options.length)];
  if (!pick) return null;
  return { id: uid(), rushId: pick.sc.rush.id, in: round(pick.w.start), out: round(pick.w.start + len), zoomFrom: 1, zoomTo: 1 + 0.05, focusX: 0.5, enter: "cut", why: "B-roll sur ta voix" };
}
