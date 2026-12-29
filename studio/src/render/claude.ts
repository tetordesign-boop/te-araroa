// Claude on the screen: the little chibi (bot.ts) comes in, answers Ewan in a speech bubble (French, the English under
// it), acts, and leaves. One motion layer of kind "bot" is one appearance: `beats` are his acts, `lines` what he says.
// Units of a 1080-wide frame, like motion3.ts.

import type { BotLine, MotionLayer } from "../types";
import { archivo, setFace as face } from "./faces";
import { drawBot, FLOOR, poseAt, type Act, type Beat } from "./bot";

type Ctx = CanvasRenderingContext2D;
const VW = 1080;
/** device pixels per unit (a canvas' shadows don't follow its scale) */
let U = 1;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeIn = (x: number) => Math.pow(clamp(x), 3);
function spring(t: number, w = 15, z = 0.45): number {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}

/** the words of a line; a « ? » or a « ! » stays with its word */
const wordsIn = (s: string) => s.trim().replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").split(/ +/).filter(Boolean);

/** When each syllable of a line is said, s from the line's start (his mouth, his voice's little sounds and the words
 * coming up all follow it). About 9 syllables a second, a breath at the commas, more at the full stops. */
export function syllables(text: string, speed = 1): { t: number; w: number; v: string }[] {
  const out: { t: number; w: number; v: string }[] = [];
  let t = 0.1;
  wordsIn(text).forEach((word, w) => {
    const vs = word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[aeiouy]+/g) ?? (/[\d]/.test(word) ? ["o", "a"] : ["e"]);
    const n = Math.min(vs.length, 5);
    for (let i = 0; i < n; i++) { out.push({ t, w, v: vs[i][0] }); t += 0.108 / speed; }
    t += (/[.!?…]$/.test(word) ? 0.24 : /[,;:]$/.test(word) ? 0.13 : 0.018) / speed;
  });
  return out;
}
/** how long he takes to say it */
export const sayTime = (text: string, speed = 1) => { const s = syllables(text, speed); return s.length ? s[s.length - 1].t + 0.16 : 0; };

/** how open his mouth is at `t` s of a line */
function voiceAt(text: string, t: number, speed: number): number {
  let v = 0;
  // (one syllable in two: at 30 frames a second, all of them would flicker)
  syllables(text, speed).forEach((s, i) => { if (i % 2) return; const d = t - s.t + 0.05; if (d > 0 && d < 0.27) v = Math.max(v, Math.sin((d / 0.27) * Math.PI) * ("ao".includes(s.v) ? 1 : "eu".includes(s.v) ? 0.75 : 0.55)); });
  return v;
}

interface Row { words: { s: string; x: number; i: number }[]; w: number }
function wrap(c: Ctx, text: string, max: number): Row[] {
  const sp = c.measureText("n n").width - c.measureText("nn").width, rows: Row[] = [{ words: [], w: 0 }];
  wordsIn(text).forEach((s, i) => {
    const w = c.measureText(s).width; let r = rows[rows.length - 1];
    if (r.words.length && r.w + sp + w > max) { r = { words: [], w: 0 }; rows.push(r); }
    const x = r.words.length ? r.w + sp : 0; r.words.push({ s, x, i }); r.w = x + w;
  });
  return rows;
}
/** the narrowest width that keeps the same number of rows: lines of even length, no orphan word */
function balance(c: Ctx, text: string, max: number): Row[] {
  const n = wrap(c, text, max).length; let lo = max * 0.35, hi = max;
  for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (wrap(c, text, mid).length <= n) hi = mid; else lo = mid; }
  return wrap(c, text, hi);
}

const PAPER = "#FFF8EA", INK = "#3B2317";
/**
 * His bubble: cream paper with his own brown outline, the English in rust under the French; it swells in softly, its tail points at him,
 * words come up as he says them. (hx, hy): his head's top; the bubble stands above, or beside him when there is no room.
 */
function bubble(c: Ctx, l: BotLine, t: number, len: number, hx: number, hy: number, r: number, VH: number, size: number, side: number, beside: boolean) {
  const shout = l.fr === l.fr.toUpperCase() && /\p{L}{3}/u.test(l.fr), px = (shout ? 56 : 45) * size, pe = 31 * size, max = Math.min((l.w ?? 640) * size, beside ? Math.max(260, (hx < VW / 2 ? 960 - hx : hx - 60) - r - 48 - 60 * size) : 1e9);
  c.save(); c.textBaseline = "alphabetic"; c.textAlign = "left";
  const ff = () => face(c, `${shout ? 900 : 800} ${px.toFixed(1)}px ${archivo(112)}`), fe = () => face(c, `650 ${pe.toFixed(1)}px ${archivo(104)}`);
  ff(); const A = balance(c, l.fr, max); fe(); const B = l.en ? balance(c, l.en, max) : [];
  const la = px * 1.12, le = pe * 1.2, pad = 30 * size, gap = B.length ? 13 * size : 0;
  const w = Math.max(...A.map((q) => q.w), ...B.map((q) => q.w), 90) + pad * 2, h = A.length * la + gap + B.length * le + pad * 1.55;
  // where: above his head, kept inside the frame; else beside his face
  const top = VH * 0.055, above = !beside && hy - 26 * size - h >= top;
  let x0: number, y0: number, tail: [number, number, number, number, number, number];
  if (above) {
    x0 = clamp(hx - w * (side > 0 ? 0.26 : 0.74), 44, VW - 44 - w); y0 = hy - 30 * size - h;
    const bx = clamp(hx, x0 + 58, x0 + w - 58); tail = [bx - 21 * size, y0 + h - 2, lerp(bx, hx, 0.7), hy - 2, bx + 21 * size, y0 + h - 2];
  } else {
    const s = hx < VW / 2 ? 1 : -1; x0 = s > 0 ? hx + r + 48 : hx - r - 48 - w; y0 = Math.max(hy + r * 1.35 - h * 0.62, VH * 0.674);
    const by = clamp(hy + r * 1.35, y0 + 46, y0 + h - 46), ex = s > 0 ? x0 + 2 : x0 + w - 2; tail = [ex, by - 19 * size, hx + s * (r + 12), by + 8, ex, by + 19 * size];
  }
  const k = spring(t, 15, 0.68), out = clamp((t - (len - 0.2)) / 0.2), z = lerp(0.12, 1, k) * (1 - 0.9 * easeIn(out));
  c.globalAlpha *= clamp(t / 0.04) * (1 - clamp((out - 0.8) / 0.2));
  c.translate(tail[2], tail[3]); c.scale(z, z); c.rotate((side > 0 ? 1 : -1) * 0.05 * (1 - k)); c.translate(-tail[2], -tail[3]);
  const shape = new Path2D(); shape.roundRect(x0, y0, w, h, Math.min(44 * size, h / 2.2));
  const tl = new Path2D(); tl.moveTo(tail[0], tail[1]); tl.quadraticCurveTo((tail[0] + tail[2]) / 2, (tail[1] + tail[3]) / 2 + (above ? 4 : 0), tail[2], tail[3]); tl.quadraticCurveTo((tail[4] + tail[2]) / 2, (tail[5] + tail[3]) / 2, tail[4], tail[5]); tl.closePath();
  const all = new Path2D(); all.addPath(shape); all.addPath(tl);
  c.lineJoin = "round"; c.strokeStyle = "#4A2A1C"; c.lineWidth = 11 * size;
  c.shadowColor = "rgba(20,8,2,0.32)"; c.shadowBlur = 26 * U; c.shadowOffsetY = 9 * U; c.stroke(all); c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
  { const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, "#FFFDF6"); g.addColorStop(1, PAPER); c.fillStyle = g; c.fill(shape); c.fillStyle = above ? PAPER : "#FFFAF0"; c.fill(tl); }
  // the words, as he says them
  const sy = syllables(l.fr, l.speed ?? 1), at = new Map<number, number>(); for (const s of sy) if (!at.has(s.w)) at.set(s.w, s.t);
  const nf = wordsIn(l.fr).length, ne = l.en ? wordsIn(l.en).length : 1;
  const word = (s: string, x: number, y: number, t0: number, big: number) => { const q = easeOut((t - t0) / 0.2); if (q <= 0) return; c.save(); c.globalAlpha *= q; c.translate(0, (1 - q) * big * 0.35); c.fillText(s, x, y); c.restore(); };
  const hot = new Set((l.hot ?? "").toLowerCase().split(/\s+/).filter(Boolean)), bare = (s: string) => s.toLowerCase().replace(/^[^\p{L}\d+-]+|[^\p{L}\d%]+$/gu, "");
  let y = y0 + pad * 0.72 + px * 0.86;
  ff(); for (const q of A) { for (const o of q.words) { c.fillStyle = hot.has(bare(o.s)) ? "#E9530A" : INK; word(o.s, x0 + pad + o.x, y, at.get(o.i) ?? 0, px); } y += la; }
  y += gap - la + le * 0.98 + px * 0.1;
  fe(); c.fillStyle = "#A2592B"; for (const q of B) { for (const o of q.words) word(o.s, x0 + pad + o.x, y, (at.get(Math.min(nf - 1, Math.floor((o.i / ne) * nf))) ?? 0) + 0.03, pe); y += le; }
  c.restore();
}

/** One appearance of Claude. x, y: his boots on the frame (0..1); size 1: his body is 250 wide. Low in the frame
 * (y > 0.79, the full-screen explanations), his bubble is beside him rather than over his head. */
export function drawClaude(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number) {
  c.save(); c.scale(u, u); U = u; appear(c, H / u, m, t, len); c.restore();
}
/** where he is at `t` of his appearance (px of the 1080 frame), his size and his squash */
interface Spot { dx: number; dy: number; k: number; sq: number }
function appear(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  const z = 1.12 * m.size, r = 104 * z, lines = m.lines ?? [], X = m.x * VW, Y = m.y * VH, way = m.enter ?? "bottom", bye = m.leave ?? way;
  // what he says now
  let voice = 0, now: BotLine | undefined, t0 = 0, dur = 0;
  lines.forEach((l, i) => { const e = Math.min(l.end ?? (lines[i + 1]?.t ?? len - 0.2), len); if (t >= l.t && t < e) { now = l; t0 = l.t; dur = e - l.t; } });
  if (now) voice = voiceAt(now.fr, t - t0, now.speed ?? 1);
  // coming in, going out: he trots in and slows down, he goes with a little run-up
  const side = (w: string) => w === "left" || w === "right", IN = side(way) ? 0.85 : way === "fall" ? 0.46 : 0.5, OUT = side(bye) ? 0.62 : 0.42;
  const far = (w: string) => (w === "left" ? -(X + r * 1.8) : VW - X + r * 1.8), below = VH - Y + r * 3.1, hidden = r * 2.9;
  const spot = (q: number): Spot => {
    const p: Spot = { dx: 0, dy: 0, k: 1, sq: 0 }, a = clamp(q / IN), o = clamp((q - (len - OUT)) / OUT);
    if (side(way)) p.dx = far(way) * Math.pow(1 - a, 1.9);
    else if (way === "fall") { p.dy = -(Y + r) * (1 - a * a); const g = q - IN; if (g > 0) p.sq = 0.2 * Math.exp(-7 * g) * Math.cos(17 * g) * clamp(g / 0.03); }
    else if (way === "pop") p.k = spring(q, 13, 0.62);
    else p.dy = (way === "peek" ? hidden : below) * (1 - spring(q, 10, 0.74));
    if (o > 0) {
      const back = (x: number) => x * x * (2.4 * x - 1.4);   // (a touch the other way first)
      if (side(bye)) p.dx = far(bye) * Math.pow(o, 1.9);
      else if (bye === "fall") p.dy = -(Y + r) * back(o);
      else if (bye === "pop") p.k = 1 - back(o);
      else p.dy = (bye === "peek" ? hidden : below) * back(o);
    }
    return p;
  };
  const s = spot(t);
  // what he does: his acts, with the trot in before them and the trot out after, one running into the next
  let acts: Beat[] = (m.beats ?? []).map((b) => ({ t: b.t, act: b.act as Act, dir: b.dir }));
  if (!acts.length) acts = [{ t: 0, act: "idle" }];
  if (side(way) || way === "fall") {
    const end = side(way) ? IN * 0.82 : IN * 0.9; let first: Beat | undefined; const rest: Beat[] = [];
    for (const b of acts) { if (b.t <= end) first = { ...b, t: end }; else rest.push(b); }
    acts = [{ t: 0, act: way === "fall" ? "cheer" : "run", dir: way === "right" ? -1 : 1 }, first ?? { t: end, act: "idle" }, ...rest];
  }
  if (side(bye)) acts = [...acts.filter((b) => b.t < len - OUT - 0.05), { t: len - OUT - 0.05, act: "run", dir: bye === "left" ? -1 : 1 }];
  c.save();
  if (way === "peek" && m.edge !== undefined) { c.beginPath(); c.rect(0, 0, VW, m.edge * VH); c.clip(); }
  const k = z * Math.max(0.001, s.k);
  c.translate(X + s.dx, Y + s.dy); c.rotate(m.tilt ?? 0); c.scale(k * (1 + s.sq * 0.6), k * (1 - s.sq)); c.translate(0, -FLOOR);
  drawBot(c, poseAt(acts, t, voice, (q) => { const p = spot(q); return [p.dx / z, p.dy / z]; }), t, { sign: m.text, bust: m.bust, shadow: way === "peek" ? 0 : 1 });
  c.restore();
  if (now) bubble(c, now, t - t0, dur, X + s.dx, Y + s.dy - (FLOOR + 100 + (m.bust ? 40 : 66)) * z, r, VH, m.bubble ?? 1, X < VW / 2 ? 1 : -1, m.y > 0.79);
}
