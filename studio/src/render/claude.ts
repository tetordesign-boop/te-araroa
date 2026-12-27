// Claude on the screen: the little robot (bot.ts) comes in, answers Ewan in a speech bubble (French, the English under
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

/** When each syllable of a line is said, s from the line's start (his mouth, his voice's little sounds and the words
 * coming up all follow it). About 9 syllables a second, a breath at the commas, more at the full stops. */
export function syllables(text: string, speed = 1): { t: number; w: number; v: string }[] {
  const out: { t: number; w: number; v: string }[] = [];
  let t = 0.1;
  text.split(/\s+/).filter(Boolean).forEach((word, w) => {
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
  for (const s of syllables(text, speed)) { const d = t - s.t; if (d > -0.02 && d < 0.12) v = Math.max(v, Math.sin(clamp((d + 0.02) / 0.14) * Math.PI) * ("ao".includes(s.v) ? 1 : "eu".includes(s.v) ? 0.75 : 0.55)); }
  return v;
}

interface Row { words: { s: string; x: number; i: number }[]; w: number }
function wrap(c: Ctx, text: string, max: number): Row[] {
  const sp = c.measureText("n n").width - c.measureText("nn").width, rows: Row[] = [{ words: [], w: 0 }];
  text.split(/\s+/).filter(Boolean).forEach((s, i) => {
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

const PAPER = "#FFF8EA", INK = "#14213A";
/**
 * His bubble: cream paper, navy words, the English in rust under them; it swells in on a spring, its tail points at him,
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
  const k = spring(t, 21, 0.52), out = clamp((t - (len - 0.14)) / 0.14), z = lerp(0.3, 1, k) * (1 - 0.25 * easeIn(out));
  c.globalAlpha *= clamp(t / 0.06) * (1 - out);
  c.translate(tail[2], tail[3]); c.scale(z, z * (1 + 0.05 * Math.sin(t * 24) * Math.exp(-7 * t))); c.rotate((side > 0 ? 1 : -1) * 0.05 * (1 - k)); c.translate(-tail[2], -tail[3]);
  const shape = new Path2D(); shape.roundRect(x0, y0, w, h, Math.min(34 * size, h / 2.2));
  const tl = new Path2D(); tl.moveTo(tail[0], tail[1]); tl.quadraticCurveTo((tail[0] + tail[2]) / 2, (tail[1] + tail[3]) / 2 + (above ? 4 : 0), tail[2], tail[3]); tl.quadraticCurveTo((tail[4] + tail[2]) / 2, (tail[5] + tail[3]) / 2, tail[4], tail[5]); tl.closePath();
  const all = new Path2D(); all.addPath(shape); all.addPath(tl);
  c.shadowColor = "rgba(5,10,22,0.42)"; c.shadowBlur = 34 * U; c.shadowOffsetY = 12 * U; c.fillStyle = PAPER; c.fill(all); c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
  // an orange lip under the paper: the trail's colour
  c.save(); c.clip(shape); const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, "#FFFDF6"); g.addColorStop(1, "#FBEBD0"); c.fillStyle = g; c.fillRect(x0, y0, w, h); c.fillStyle = "#FF6B12"; c.fillRect(x0, y0 + h - 7 * size, w, 8 * size); c.restore();
  c.fillStyle = above ? "#FF6B12" : PAPER; c.fill(tl);
  // the words, as he says them
  const sy = syllables(l.fr, l.speed ?? 1), at = new Map<number, number>(); for (const s of sy) if (!at.has(s.w)) at.set(s.w, s.t);
  const nf = l.fr.split(/\s+/).filter(Boolean).length, ne = l.en ? l.en.split(/\s+/).filter(Boolean).length : 1;
  const word = (s: string, x: number, y: number, t0: number, big: number) => { const q = easeOut((t - t0) / 0.13); if (q <= 0) return; c.save(); c.globalAlpha *= q; c.translate(0, (1 - q) * big * 0.35); c.fillText(s, x, y); c.restore(); };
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
function appear(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  const z = 1.25 * m.size, r = 100 * z, lines = m.lines ?? [], beats: Beat[] = (m.beats ?? []).map((b) => ({ t: b.t, act: b.act as Act, dir: b.dir }));
  const X = m.x * VW, Y = m.y * VH, way = m.enter ?? "bottom", bye = m.leave ?? way, dirX = way === "left" ? -1 : 1;
  // what he says now
  let voice = 0, now: BotLine | undefined, t0 = 0, dur = 0;
  lines.forEach((l, i) => { const e = Math.min(l.end ?? (lines[i + 1]?.t ?? len - 0.2), len); if (t >= l.t && t < e) { now = l; t0 = l.t; dur = e - l.t; } });
  if (now) voice = voiceAt(now.fr, t - t0, now.speed ?? 1);
  // coming in, going out
  const IN = way === "left" || way === "right" ? 0.62 : way === "fall" ? 0.42 : 0.4, OUT = 0.34, a = clamp(t / IN), o = clamp((t - (len - OUT)) / OUT);
  let dx = 0, dy = 0, rot = 0, sq = 0, act: Beat[] = beats, k = 1;
  const far = (w: string) => (w === "left" ? -(X + r * 1.7) : w === "right" ? VW - X + r * 1.7 : 0), below = VH - Y + r * 2.9;
  if (way === "left" || way === "right") { dx = far(way) * (1 - easeOut(a) * 0.35 - a * 0.65); if (a < 1) act = [{ t: 0, act: "run", dir: -dirX }]; }
  else if (way === "fall") { dy = -(Y + r) * (1 - a * a); const q = t - IN; if (q > 0) sq = 0.3 * Math.exp(-9 * q) * Math.cos(26 * q); if (a < 1) act = [{ t: 0, act: "shock" }]; }
  else if (way === "pop") { k = spring(t, 18, 0.5); }
  else if (way === "peek") { dy = (r * 2.7) * (1 - spring(t, 13, 0.62)); }
  else { dy = below * (1 - spring(t, 12, 0.66)); }
  if (o > 0) {
    if (bye === "left" || bye === "right") { dx = far(bye) * easeIn(o) ; act = [{ t: len - OUT, act: "run", dir: bye === "left" ? -1 : 1 }]; }
    else if (bye === "fall") dy = -(Y + r) * easeIn(o);
    else if (bye === "pop") k = 1 - easeIn(o);
    else dy = (bye === "peek" ? r * 2.7 : below) * easeIn(o);
  }
  rot += (m.tilt ?? 0);
  c.save();
  if (way === "peek" && m.edge !== undefined) { c.beginPath(); c.rect(0, 0, VW, m.edge * VH); c.clip(); }
  c.translate(X + dx, Y + dy); c.rotate(rot); c.scale(z * Math.max(0.001, k) * (1 + sq * 0.6), z * Math.max(0.001, k) * (1 - sq)); c.translate(0, -FLOOR);
  const p = poseAt(act.length ? act : [{ t: 0, act: "idle" }], t, voice);
  drawBot(c, p, t, { sign: m.text, bust: m.bust, shadow: way === "peek" ? 0 : 1 });
  c.restore();
  if (now) bubble(c, now, t - t0, dur, X + dx, Y + dy - (FLOOR + 100 + (m.bust ? 40 : 62)) * z, r, VH, m.bubble ?? 1, X < VW / 2 ? 1 : -1, m.y > 0.79);
}
