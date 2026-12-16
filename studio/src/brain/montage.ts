// The montage brain: from the rushes and their measurements to a short of the wished length.
// The rules are the ones a short-form editor follows:
//   · the hook first: the most striking second and a half of all the rushes, with a big title;
//   · then the story in the order it was shot, each rush giving its best moments;
//   · cuts that get shorter where the picture moves, on the beat when there is music;
//   · a slow zoom on every shot (in, out, in…), a flash on the drop right after the hook;
//   · nothing shaky, blurred, too dark or burnt if something better exists.

import type { Edit, Music, Project, Rush, Segment, Style, TextLayer } from "../types";
import { labelText, pacing } from "../style";
import { buildTalk } from "./derush";

export const uid = () =>
  (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).slice(0, 12);

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const EDGE = 0.25; // seconds left out at the start and end of each rush (the shaky tap on the button)

/** Normalise a list of numbers to 0..1 using its 5th and 95th percentiles (robust to a few extreme values). */
export function norm(values: number[]): (v: number) => number {
  if (!values.length) return () => 0.5;
  const s = [...values].sort((a, b) => a - b);
  const lo = s[Math.floor(s.length * 0.05)];
  let hi = s[Math.min(s.length - 1, Math.floor(s.length * 0.98))];
  // a strong moment can be rare (one second out of minutes): then the top value is the scale
  if (hi - lo < 1e-6) hi = s[s.length - 1];
  const span = hi - lo;
  return span > 1e-9 ? (v) => clamp((v - lo) / span, 0, 1) : () => 0.5;
}

export interface Scored {
  rush: Rush;
  step: number;
  /** quality of each sample: sharp, well exposed, moving a bit, steady */
  quality: number[];
  /** how striking each sample is: movement, sound */
  strike: number[];
}

/** Score every sample of every rush, with the same scale across the project. */
export function scoreRushes(rushes: Rush[]): Scored[] {
  const all = (k: "sharp" | "motion" | "loud") => rushes.flatMap((r) => r.analysis?.[k] ?? []);
  const nSharp = norm(all("sharp"));
  const nMotion = norm(all("motion"));
  const nLoud = norm(all("loud"));
  return rushes.map((rush) => {
    const a = rush.analysis;
    const step = a?.step ?? 0.5;
    const n = Math.max(1, Math.ceil(rush.duration / step));
    const quality: number[] = [];
    const strike: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!a) { quality.push(0.5); strike.push(0.5); continue; }
      const sharp = nSharp(a.sharp[i] ?? 0);
      const motion = nMotion(a.motion[i] ?? 0);
      const loud = nLoud(a.loud[i] ?? 0);
      const b = a.bright[i] ?? 0.5;
      const exposure = b < 0.08 ? 0 : b < 0.16 ? (b - 0.08) / 0.08 : b > 0.95 ? 0 : b > 0.88 ? (0.95 - b) / 0.07 : 1;
      // some movement is life, a lot of it with a soft picture is a shaky camera
      const lively = 1 - Math.abs(motion - 0.4) / 0.6;
      const shaky = motion > 0.7 && sharp < 0.35 ? (motion - 0.7) * 2 : 0;
      quality.push(clamp(0.5 * sharp + 0.25 * lively + 0.25 * exposure - shaky, 0, 1));
      strike.push(clamp(0.45 * motion + 0.3 * loud + 0.25 * sharp, 0, 1) * (0.4 + 0.6 * exposure) * (1 - Math.min(0.8, shaky)));
    }
    return { rush, step, quality, strike };
  });
}

/** Mean of a curve over [t, t + len]. */
function meanOver(curve: number[], step: number, t: number, len: number): number {
  const a = Math.max(0, Math.floor(t / step));
  const b = Math.min(curve.length, Math.max(a + 1, Math.ceil((t + len) / step)));
  let s = 0;
  for (let i = a; i < b; i++) s += curve[i];
  return b > a ? s / (b - a) : 0;
}

interface Window { start: number; len: number; score: number }

/** The best place for a window of `len` seconds in a rush, avoiding the ranges already taken. */
export function bestWindow(sc: Scored, len: number, taken: [number, number][], curve: "quality" | "strike" = "quality", motionWeight = 0): Window | null {
  const dur = sc.rush.duration;
  const lo = Math.min(EDGE, Math.max(0, (dur - len) / 2));
  const hi = dur - len - Math.min(EDGE, Math.max(0, (dur - len) / 2));
  if (hi < lo - 1e-6) return null;
  let best: Window | null = null;
  const step = Math.max(0.1, sc.step / 2);
  for (let t = lo; t <= hi + 1e-6; t += step) {
    if (taken.some(([a, b]) => t < b && t + len > a)) continue;
    let s = meanOver(sc[curve], sc.step, t, len);
    if (motionWeight) s += motionWeight * meanOver(sc.strike, sc.step, t, len);
    if (!best || s > best.score + 1e-9) best = { start: t, len, score: s };
  }
  return best;
}

/** Lengths of the cuts after the hook, on the beat grid when there is music. */
export function cutPlan(total: number, hookLen: number, p: ReturnType<typeof pacing>, beat?: number): number[] {
  const out: number[] = [];
  let left = total - hookLen;
  if (left <= 0.3) return out;
  if (beat) {
    let n = Math.max(1, Math.round(p.beatsPerCut));
    while (n * beat < p.minCut) n *= 2;
    while (n > 1 && n * beat > p.maxCut) n = Math.max(1, Math.floor(n / 2));
    // a longer breath every fourth shot keeps the rhythm from being mechanical
    const pattern = [n, n, n, n * 2];
    let i = 0;
    while (left > 1e-6) {
      let len = pattern[i % pattern.length] * beat;
      if (len > left + 1e-6) len = Math.max(beat, Math.floor(left / beat + 1e-6) * beat);
      if (len < 0.2 || left - len < -1e-6) break;
      out.push(len);
      left -= len;
      i++;
      if (left < beat - 1e-6) break;
    }
    return out;
  }
  const mid = (p.minCut + p.maxCut) / 2;
  const pattern = [mid, p.minCut * 1.1, mid * 1.15, p.maxCut * 0.9, p.minCut];
  let i = 0;
  while (left > 0.4) {
    let len = pattern[i % pattern.length];
    if (left - len < p.minCut * 0.6) len = left; // the last one takes what is left
    out.push(Math.round(len * 100) / 100);
    left -= len;
    i++;
  }
  return out;
}

/** Where to start the song so the video sits on its strongest part, on a bar (4 beats). */
export function chooseMusicStart(music: Pick<Music, "bpm" | "phase" | "energy" | "duration">, total: number): number {
  const beat = 60 / music.bpm;
  const bar = 4 * beat;
  let best = music.phase;
  let bestE = -1;
  for (let s = music.phase; s + total <= music.duration + 0.01; s += bar) {
    const a = Math.floor(s / 0.5);
    const b = Math.min(music.energy.length, Math.ceil((s + total) / 0.5));
    let e = 0;
    for (let i = a; i < b; i++) e += music.energy[i];
    e /= Math.max(1, b - a);
    // a little favour for the first half of the song (choruses come back; intros fade in slowly)
    e *= 1 - 0.1 * (s / Math.max(1, music.duration));
    if (e > bestE) { bestE = e; best = s; }
  }
  return Math.round(best * 1000) / 1000;
}

export interface BuildOptions {
  /** keep these texts (Ewan's captions) instead of starting over */
  keepTexts?: TextLayer[];
  /** a new version of the style: kept texts take its sizes, places and animations (their words and timing stay) */
  restyle?: boolean;
  /** a different take: 0 = the best, 1, 2… = other choices */
  variant?: number;
}

/** Total length of the short: the wish, but no longer than the material (or the song). */
export function plannedLength(project: Project): number {
  const usable = project.rushes.reduce((s, r) => s + Math.max(0, r.duration - 2 * EDGE), 0);
  let total = Math.min(project.target, usable);
  if (project.music) {
    const beat = 60 / project.music.bpm;
    total = Math.min(total, project.music.duration - project.music.start);
    total = Math.max(beat * 2, Math.floor(total / beat + 1e-6) * beat);
  }
  return Math.round(total * 1000) / 1000;
}

export function buildMontage(project: Project, style: Style, opts: BuildOptions = {}): Edit {
  const rushes = [...project.rushes].sort((a, b) => a.shotAt - b.shotAt);
  const music = project.music;
  const total = plannedLength(project);
  const p = pacing(style, project.pace);
  const beat = music ? 60 / music.bpm : undefined;
  const variant = opts.variant ?? 0;
  // someone speaks in the rushs: the montage is built around the words (brain/derush.ts)
  const talk = rushes.length ? buildTalk(project, style, opts) : null;
  if (talk) return talk;
  if (!rushes.length || total <= 0.2) return { segments: [], texts: [], clipVolume: music ? 0.3 : 1, musicVolume: 0.9 };

  const scored = scoreRushes(rushes);
  // ranges already used in each rush: with a little air around them (taken), and exactly (exact)
  const taken = new Map<string, [number, number][]>(rushes.map((r) => [r.id, []]));
  const exact = new Map<string, [number, number][]>(rushes.map((r) => [r.id, []]));
  const use = (id: string, a: number, b: number, air: number) => { taken.get(id)!.push([a - air, b + air]); exact.get(id)!.push([a, b]); };

  // 1. the hook: the most striking moment of all (another one for a different take)
  let hookLen = beat ? Math.max(2, Math.round(p.hookLen / beat)) * beat : p.hookLen;
  hookLen = Math.min(hookLen, total);
  const hookCandidates = scored
    .map((sc) => ({ sc, w: bestWindow(sc, Math.min(hookLen, sc.rush.duration), [], "strike") }))
    .filter((c): c is { sc: Scored; w: Window } => !!c.w)
    // a rush long enough for the whole hook first (so the cuts after it stay on the beat)
    .sort((a, b) => Number(b.w.len >= hookLen - 1e-6) - Number(a.w.len >= hookLen - 1e-6) || b.w.score - a.w.score);
  const hook = hookCandidates[Math.min(variant, hookCandidates.length - 1)];
  const segments: Segment[] = [];
  if (hook) {
    const len = Math.min(hook.w.len, hookLen);
    segments.push(seg(hook.sc.rush.id, hook.w.start, hook.w.start + len, "cut", "Le hook : le moment le plus fort de tous les rushs"));
    use(hook.sc.rush.id, hook.w.start, hook.w.start + len, 0.5);
  }
  const used = segments.reduce((s, x) => s + (x.out - x.in), 0);

  // 2. the story: cuts shared out between the rushes in the order they were shot
  const plan = cutPlan(total, used, p, beat);
  if (plan.length) {
    // each rush's share follows its length and its quality; the weakest are left out if there are too many
    const worth = scored.map((sc) => {
      const q = sc.quality.length ? [...sc.quality].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(sc.quality.length / 3))) : [0.5];
      return { sc, value: (q.reduce((s, v) => s + v, 0) / q.length) * Math.sqrt(Math.max(0.5, sc.rush.duration)) };
    });
    let pool = worth;
    if (pool.length > plan.length) {
      const keep = new Set([...pool].sort((a, b) => b.value - a.value).slice(0, plan.length).map((w) => w.sc.rush.id));
      pool = pool.filter((w) => keep.has(w.sc.rush.id));
    }
    // how many cuts each rush gets (at least one), proportional to its worth
    const counts = pool.map(() => 1);
    let extra = plan.length - pool.length;
    const totalWorth = pool.reduce((s, w) => s + w.value, 0) || 1;
    while (extra > 0) {
      let bi = 0, bd = -Infinity;
      pool.forEach((w, i) => {
        const room = Math.floor((w.sc.rush.duration - 2 * EDGE) / Math.max(0.5, p.minCut)) - counts[i];
        if (room <= 0) return;
        const d = (w.value / totalWorth) * plan.length - counts[i];
        if (d > bd) { bd = d; bi = i; }
      });
      if (bd === -Infinity) break;
      counts[bi]++;
      extra--;
    }
    let k = 0;
    const lens = [...plan];
    const body: { rush: number; win: Window; rushId: string; why: string }[] = [];
    const order = new Map(rushes.map((r, i) => [r.id, i]));
    pool.forEach((w, i) => {
      const mine: Window[] = [];
      for (let c = 0; c < counts[i] && k < lens.length; c++, k++) {
        const len = Math.min(lens[k], w.sc.rush.duration);
        const t = taken.get(w.sc.rush.id)!;
        // a different take moves every choice a little: the 2nd, 3rd best place in the rush
        const win = variant > 0 && c === 0 ? altWindow(w.sc, len, t, variant) : bestWindow(w.sc, len, t, "quality", 0.35);
        if (!win) break;
        use(w.sc.rush.id, win.start, win.start + len, 0.3);
        mine.push({ ...win, len });
      }
      for (const m of mine) body.push({ rush: order.get(w.sc.rush.id)!, win: m, rushId: w.sc.rush.id, why: "Un des meilleurs moments de ce rush" });
    });
    // cuts that found no room (short rushs): taken wherever there is still room, right next to the moments already
    // used if needed, and shorter if nothing that long is left (the rest of the length becomes another cut)
    const minLen = beat ? beat : 0.4;
    while (k < lens.length) {
      const len = lens[k];
      let best: { sc: Scored; w: Window } | null = null;
      for (let L = len; L >= minLen - 1e-6 && !best; L = beat ? L - beat : Math.round((L - 0.3) * 100) / 100) {
        for (const sc of scored) {
          if (sc.rush.duration < L) continue;
          const w = bestWindow(sc, L, exact.get(sc.rush.id)!, "quality", 0.35);
          if (w && (!best || w.score > best.w.score)) best = { sc, w };
        }
      }
      if (!best) break;
      use(best.sc.rush.id, best.w.start, best.w.start + best.w.len, 0);
      body.push({ rush: order.get(best.sc.rush.id)!, win: best.w, rushId: best.sc.rush.id, why: "Un moment de plus pour tenir la durée" });
      const rest = Math.round((len - best.w.len) * 1000) / 1000;
      if (rest >= minLen - 1e-6) lens.splice(k + 1, 0, rest);
      k++;
    }
    // the story in the order it was shot: rush by rush, and inside a rush, in time order. Every length is a
    // whole number of beats, so the cuts stay on the beat whatever the order.
    body.sort((a, b) => a.rush - b.rush || a.win.start - b.win.start);
    for (const b of body) segments.push(seg(b.rushId, b.win.start, b.win.start + b.win.len, style.motion.transition, b.why));
  }

  // 3. movement: a slow zoom on every shot, alternating, a little stronger on the hook; a flash on the drop
  const z = style.motion.zoom;
  segments.forEach((s, i) => {
    const strength = i === 0 ? z * 1.4 : z;
    const zin = i % 2 === 0;
    s.zoomFrom = zin ? 1 : 1 + strength;
    s.zoomTo = zin ? 1 + strength : 1;
    if (i === 1 && music && style.motion.flashOnDrop) s.enter = "flash";
  });

  // 4. texts: the hook title, the day label, and Ewan's own captions kept where they were
  const length = segments.reduce((s, x) => s + (x.out - x.in), 0);
  const texts: TextLayer[] = [];
  const kept = opts.keepTexts ?? [];
  const oldHook = kept.find((t) => t.kind === "hook");
  const hookText = oldHook?.text || defaultHook(project, style);
  const fresh = opts.restyle || !oldHook;
  texts.push({ id: oldHook?.id ?? uid(), kind: "hook", text: hookText, start: 0, end: Math.min(style.hook.hold, length), x: fresh ? 0.5 : oldHook!.x, y: fresh ? style.hook.y : oldHook!.y, size: fresh ? style.hook.size : oldHook!.size, anim: fresh ? style.hook.anim : oldHook!.anim });
  const label = labelText(style, project.day);
  const oldLabel = kept.find((t) => t.kind === "label");
  if (label || oldLabel) {
    texts.push({ id: oldLabel?.id ?? uid(), kind: "label", text: oldLabel?.text || label, start: 0, end: length, x: oldLabel?.x ?? 0.5, y: oldLabel?.y ?? 0.075, size: oldLabel?.size ?? 0.04, anim: "none" });
  }
  for (const t of kept) {
    if (t.kind === "hook" || t.kind === "label") continue;
    if (t.start >= length) continue;
    const re = opts.restyle && t.kind === "caption" ? { y: style.caption.y, size: style.caption.size, anim: style.caption.anim, x: 0.5 } : {};
    texts.push({ ...t, ...re, end: Math.min(t.end, length) });
  }
  return { segments, texts, clipVolume: music ? 0.3 : 1, musicVolume: 0.9 };
}

function altWindow(sc: Scored, len: number, taken: [number, number][], variant: number): Window | null {
  const t = [...taken];
  let w: Window | null = null;
  for (let i = 0; i <= variant; i++) {
    w = bestWindow(sc, len, t, "quality", 0.35);
    if (!w) return null;
    t.push([w.start - 0.3, w.start + len + 0.3]);
  }
  return w;
}

function seg(rushId: string, a: number, b: number, enter: Segment["enter"], why: string): Segment {
  return { id: uid(), rushId, in: round(a), out: round(b), zoomFrom: 1, zoomTo: 1, focusX: 0.5, enter, why };
}
const round = (v: number) => Math.round(v * 1000) / 1000;

function defaultHook(project: Project, style: Style): string {
  if (project.name && !/^Montage\b/.test(project.name)) return project.name;
  // the site's look: the big italic line, then after "/" the small spaced-out one (Ma patte v3)
  if (style.text.mode === "ecran") return project.day ? `Jour ${project.day} / sur le Te Araroa` : "Ce que personne / ne te montre";
  // the words between stars come out in the serif italic, orange and glowing (Ma patte v2)
  return project.day ? `Jour ${project.day} sur le *Te Araroa*` : "Ce que *personne* ne te montre";
}

/** Another moment of the same rush for one shot (same length), avoiding the ones already used. */
export function swapMoment(project: Project, edit: Edit, segId: string, style: Style): Segment | null {
  const s = edit.segments.find((x) => x.id === segId);
  if (!s) return null;
  const rush = project.rushes.find((r) => r.id === s.rushId);
  if (!rush) return null;
  const sc = scoreRushes(project.rushes).find((x) => x.rush.id === rush.id)!;
  const len = s.out - s.in;
  const taken: [number, number][] = edit.segments.filter((x) => x.rushId === rush.id).map((x) => [x.in - 0.2, x.out + 0.2]);
  const w = bestWindow(sc, len, taken, "quality", 0.35);
  if (!w) return null;
  void style;
  return { ...s, in: round(w.start), out: round(w.start + len), why: "Un autre moment du même rush" };
}

/** Timeline helpers shared by the player, the editor and the export. */
export function timeline(edit: Edit): { seg: Segment; start: number; end: number }[] {
  let t = 0;
  return edit.segments.map((seg) => {
    const start = t;
    t += Math.max(0.04, seg.out - seg.in);
    return { seg, start, end: t };
  });
}

export function editLength(edit: Edit): number {
  return edit.segments.reduce((s, x) => s + Math.max(0.04, x.out - x.in), 0);
}
