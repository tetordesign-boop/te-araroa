// Claude on the screen: the little figurine (bot.ts, figurine.ts) comes in, says something to Ewan (the subtitles' letters, in his violet, the
// English under it), acts, and leaves. One motion layer of kind "bot" is one appearance: `beats` are his acts, `lines` what he says.
// Units of a 1080-wide frame, like motion3.ts.

import type { BotLine, MotionLayer } from "../types";
import { archivo, setFace as face } from "./faces";
import { drawBot, FLOOR, poseAt, type Act, type Beat } from "./bot";
import { behind } from "./motion8";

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
const wordsIn = (s: string) => s.replace(/\n/g, " ").trim().replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").split(/ +/).filter(Boolean);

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
  let i = -1;
  // ("\n": a line that starts there whatever its length)
  text.trim().split("\n").forEach((part, k) => wordsIn(part).forEach((s, j) => {
    i++; const w = c.measureText(s).width; let r = rows[rows.length - 1]; if (k && !j) { r = { words: [], w: 0 }; rows.push(r); }
    if (r.words.length && r.w + sp + w > max) { r = { words: [], w: 0 }; rows.push(r); }
    const x = r.words.length ? r.w + sp : 0; r.words.push({ s, x, i }); r.w = x + w;
  }));
  return rows;
}
/** the narrowest width that keeps the same number of rows: lines of even length, no orphan word */
function balance(c: Ctx, text: string, max: number): Row[] {
  const n = wrap(c, text, max).length; let lo = max * 0.35, hi = max;
  for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (wrap(c, text, mid).length <= n) hi = mid; else lo = mid; }
  return wrap(c, text, hi);
}

/** his colour: his strip slides from word to word, as the orange one does under Ewan's */
const VIOLET = "#7C46F0", VIOLET2 = "#5B25D6", SOFT = "#CDB6FF", DARK = "rgba(8,14,28,0.8)";
/**
 * What he says, beside him: the subtitles' letters, smaller, his name on a tag first so that anyone knows who talks, the
 * English under it. With `name`, he introduces himself: his name comes down in thick letters instead of the tag.
 * (hx, hy): the middle of his head; `r` half its width.
 */
function words(c: Ctx, l: BotLine, t: number, len: number, hx: number, hy: number, r: number, VH: number, size: number, prop = 0) {
  const s = hx < VW / 2 ? 1 : -1, px = 45 * size, pe = 29 * size, gap = 40 + (s > 0 ? prop : 0), room = l.over ? VW - 72 : (s > 0 ? VW - 48 - hx : hx - 48) - r - gap, max = Math.min((l.w ?? 580) * size, room);
  c.save(); c.textBaseline = "alphabetic"; c.textAlign = "left"; c.lineJoin = c.lineCap = "round";
  const ff = (k = 1) => face(c, `900 ${(px * k).toFixed(1)}px ${archivo(112)}`), fe = () => face(c, `600 ${pe.toFixed(1)}px ${archivo(100)}`), ft = (q: number) => face(c, l.name ? `italic 900 ${q.toFixed(1)}px ${archivo(122)}` : `900 ${q.toFixed(1)}px ${archivo(118)}`);
  ff(); const A = balance(c, l.fr, max); fe(); const B = l.en ? balance(c, l.en, max * 0.94) : [];
  let pt = (l.name ? 104 : 25) * size; ft(pt); const who = l.name ? "CLAUDE" : l.tag ?? "CLAUDE"; let wt = c.measureText(who).width; if (wt > max) { pt *= max / wt; ft(pt); wt = c.measureText(who).width; }
  const la = px * 1.2, le = pe * 1.22, tag = l.name ? pt * 1.06 : pt * 1.52 + 12 * size, h = tag + A.length * la + (B.length ? 8 * size + B.length * le : 0), w = Math.max(wt, ...A.map((q) => q.w), ...B.map((q) => q.w));
  const x0 = l.over ? clamp(hx - w / 2, 36, VW - 36 - w) : s > 0 ? hx + r + gap : hx - r - gap - w, y0 = l.over ? hy - r * 1.24 - 26 - h : clamp(hy - h / 2, VH * 0.05, VH * 0.83 - h), out = clamp((t - (len - 0.16)) / 0.16);
  c.globalAlpha *= 1 - out;
  const shadow = (col: string, blur: number, dy: number) => { c.shadowColor = col; c.shadowBlur = blur * U; c.shadowOffsetY = dy * U; }, none = () => shadow("transparent", 0, 0);
  // the tape, cut a little askew
  const strip = (x: number, y: number, sw: number, q: number, k: number) => { const pw = sw + q * 0.3, ph = q * 1.06, g = c.createLinearGradient(0, -ph / 2, 0, ph / 2); g.addColorStop(0, VIOLET); g.addColorStop(1, VIOLET2); c.save(); shadow("rgba(5,10,22,0.4)", 16, 5); c.translate(x + sw / 2, y - q * 0.345); c.scale(k, lerp(0.6, 1, k)); c.transform(1, 0, -0.09, 1, 0, 0); c.fillStyle = g; c.beginPath(); c.roundRect(-pw / 2, -ph / 2, pw, ph, q * 0.16); c.fill(); c.restore(); };
  // his name
  if (l.name) {
    [..."CLAUDE"].reduce((x, ch, i) => {
      const a = t - i * 0.035, k = spring(a, 18, 0.5), cw = c.measureText(ch).width; if (a <= 0) return x + cw;
      c.save(); c.globalAlpha *= clamp(a / 0.05); c.translate(x + cw / 2, y0 + pt * 0.78 - (1 - k) * 90 * size); c.scale(lerp(1.5, 1, k), lerp(1.5, 1, k)); c.translate(-cw / 2, 0); ft(pt);
      const D = pt * 0.12, n = Math.max(3, Math.ceil(D * U / 1.3)); for (let q = n; q > 0; q--) { if (q === n) shadow("rgba(0,0,0,0.5)", 26, 12); else none(); c.fillStyle = q > n * 0.55 ? "#3A1690" : VIOLET2; c.fillText(ch, (q / n) * D * 0.32, (q / n) * D); }
      none(); const g = c.createLinearGradient(0, -pt * 0.74, 0, 0); g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#DCCBFF"); c.fillStyle = g; c.fillText(ch, 0, 0); c.restore(); return x + cw;
    }, x0);
  } else { const k = spring(t + 0.02, 20, 0.6); if (k > 0.01) { strip(x0 + pt * 0.2, y0 + pt * 1.02, wt, pt, k); c.save(); c.globalAlpha *= clamp(k * 1.5); ft(pt); c.fillStyle = "#FFFFFF"; c.fillText(who, x0 + pt * 0.2, y0 + pt * 1.02); c.restore(); } }
  const lag = l.name ? 0.42 : 0.06, sy = syllables(l.fr, l.speed ?? 1), at = new Map<number, number>(); for (const q of sy) if (!at.has(q.w)) at.set(q.w, q.t + lag);
  const nf = wordsIn(l.fr).length, ne = l.en ? wordsIn(l.en).length : 1, hot = new Set(wordsIn((l.hot ?? "").toLowerCase()).map((q) => q.replace(/\u00a0/g, " "))), bare = (q: string) => q.toLowerCase().replace(/^[^\p{L}\d+-]+|[^\p{L}\d%€]+$/gu, "").replace(/\u00a0/g, " ");
  let now = -1; for (const [i, q] of at) if (t >= q) now = Math.max(now, i);
  const said = sy.length ? sy[sy.length - 1].t + lag + 0.3 : 0;
  let y = y0 + tag + px * 0.86;
  for (const q of A) {
    for (const o of q.words) {
      const t0 = at.get(o.i) ?? 0, a = t - t0, k = spring(a, 23, 0.55); if (a <= 0) continue;
      ff(); const cw = c.measureText(o.s).width, on = o.i === now && t < said, hotone = hot.has(bare(o.s));
      if (on) strip(x0 + o.x, y, cw, px, clamp(spring(a, 26, 0.66), 0, 1.06));
      c.save(); c.globalAlpha *= clamp(a / 0.05); c.translate(x0 + o.x + cw / 2, y - px * 0.35 + (1 - k) * px * 0.3); c.scale(lerp(0.8, 1, k), lerp(0.8, 1, k)); c.translate(-cw / 2, px * 0.35); ff();
      if (!on) { shadow("rgba(5,10,22,0.55)", 14, 4); c.strokeStyle = DARK; c.lineWidth = px * 0.11; c.strokeText(o.s, 0, 0); none(); }
      c.fillStyle = hotone && !on ? SOFT : "#FFFFFF"; c.fillText(o.s, 0, 0); c.restore();
    }
    y += la;
  }
  y += -la + px * 0.2 + 8 * size + le;
  for (const q of B) {
    for (const o of q.words) { const k = easeOut((t - (at.get(Math.min(nf - 1, Math.floor((o.i / ne) * nf))) ?? 0) - 0.03) / 0.18); if (k <= 0) continue; c.save(); c.globalAlpha *= k; fe(); shadow("rgba(5,10,22,0.8)", 9, 2); c.strokeStyle = "rgba(8,14,28,0.6)"; c.lineWidth = 4.5; c.strokeText(o.s, x0 + o.x, y); none(); c.fillStyle = "#FFFFFF"; c.fillText(o.s, x0 + o.x, y); c.restore(); }
    y += le;
  }
  c.restore();
}

/** One appearance of Claude. x, y: his boots on the frame (0..1); size 1: his head is 160 wide. He stays small: one more
 * thing on the picture, never the picture. */
export function drawClaude(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number) {
  c.save(); c.scale(u, u); U = u; appear(c, H / u, m, t, len); c.restore();
}
/** where he is at `t` of his appearance (px of the 1080 frame), his size and his squash */
interface Spot { dx: number; dy: number; k: number; sq: number }
/** He slides along a cable of the picture, hanging from a pulley (the track says where it is on the cable and how he swings). */
function zipline(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  const k = m.track!, n = Math.floor(k.length / 4), at = (q: number) => { const f = clamp(q * 30, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1); return [0, 1, 2, 3].map((d) => lerp(k[i * 4 + d], k[j * 4 + d], f - i)); }, [x, y, s, a] = at(t), z = 0.84 * m.size * s, r = 108 * z, TOP = -262, BAR = -112;
  let now: BotLine | undefined, t0 = 0, dur = 0; const L = m.lines ?? []; L.forEach((l, i) => { const e = Math.min(l.end ?? (L[i + 1]?.t ?? len - 0.2), len); if (t >= l.t && t < e) { now = l; t0 = l.t; dur = e - l.t; } });
  const slope = m.data?.length ? m.data[Math.min(m.data.length - 1, Math.round(t * 30))] : 0;
  c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z); c.translate(0, -TOP); c.lineCap = c.lineJoin = "round";
  // the straps and the bar: behind his mittens
  const line = (p: [number, number][], w: number, col: string) => { c.beginPath(); p.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  c.shadowColor = "rgba(5,10,22,0.5)"; c.shadowBlur = 14 * U; c.shadowOffsetY = 6 * U; for (const q of [-1, 1]) line([[0, TOP + 34], [q * 98, BAR]], 15, "#FF7A22"); c.shadowColor = "transparent"; for (const q of [-1, 1]) line([[0, TOP + 34], [q * 98, BAR]], 4, "#FFC08A"); line([[-124, BAR], [124, BAR]], 25, "#171C27"); line([[-118, BAR - 5], [118, BAR - 5]], 6, "#5C6880");
  drawBot(c, poseAt((m.beats ?? [{ t: 0, act: "hang" }]) as Beat[], t, now ? voiceAt(now.fr, t - t0, now.speed ?? 1) : 0, (q) => { const p = at(q); return [p[0] / z, p[1] / z]; }), t, { sign: m.text, bust: m.bust, shadow: 0 });
  c.restore();
  // the pulley, riding on the cable
  c.save(); c.translate(x, y); c.rotate(slope); c.scale(z, z); c.shadowColor = "rgba(5,10,22,0.5)"; c.shadowBlur = 12 * U; c.shadowOffsetY = 5 * U; c.fillStyle = "#28303F"; c.beginPath(); c.roundRect(-54, -34, 108, 74, 20); c.fill(); c.shadowColor = "transparent"; c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 4; c.stroke(); for (const q of [-1, 1]) { c.save(); c.translate(q * 27, -6); c.rotate(x / 14); c.fillStyle = "#DDE4EE"; c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fill(); c.fillStyle = "#28303F"; c.fillRect(-16, -2.5, 32, 5); c.fillRect(-2.5, -16, 5, 32); c.fillStyle = "#FF7A22"; c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.restore(); } c.restore();
  if (now) { const d = (FLOOR - 9 - 158 - TOP) * z, hx = x - Math.sin(a) * d, hy = y + Math.cos(a) * d; words(c, now, t - t0, dur, hx, hy, r, VH, m.bubble ?? 1); }
}
/** where the thing he stands on went: [x, y, scale, angle] */
function trackAt(m: MotionLayer, t: number): number[] | null {
  const k = m.track, n = k ? Math.floor(k.length / 4) : 0; if (!k || n < 2) return null; const f = clamp(t * 30, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1); return [0, 1, 2, 3].map((d) => lerp(k[i * 4 + d], k[j * 4 + d], f - i));
}
function appear(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  if (m.enter === "zip" && m.track && m.track.length >= 8) { zipline(c, VH, m, t, len); return; }
  const z = 0.84 * m.size, r = 108 * z, lines = m.lines ?? [], held = trackAt(m, t), X = held ? held[0] : m.x * VW, Y = held ? held[1] : m.y * VH, way = m.enter ?? "bottom", bye = m.leave ?? way;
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
    else p.dy = (way === "peek" || way === "sac" ? hidden : below) * (1 - spring(q, way === "sac" ? 8.5 : 10, way === "sac" ? 0.6 : 0.74));
    if (o > 0) {
      const back = (x: number) => x * x * (2.4 * x - 1.4);   // (a touch the other way first)
      if (side(bye)) p.dx = far(bye) * Math.pow(o, 1.9);
      else if (bye === "fall") p.dy = -(Y + r) * back(o);
      else if (bye === "pop") p.k = 1 - back(o);
      else p.dy = (bye === "peek" || bye === "sac" ? hidden : below) * back(o);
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
  if (way === "sac") { c.save(); behind(c, m, t, VH); }
  const k = z * Math.max(0.001, s.k) * (held ? held[2] : 1);
  const lean = (m.tilt ?? 0) + (held ? held[3] : 0); c.translate(X + s.dx, Y + s.dy); c.rotate(lean); c.scale(k * (1 + s.sq * 0.6), k * (1 - s.sq)); c.translate(0, -FLOOR);
  drawBot(c, poseAt(acts, t, voice, (q) => { const p = spot(q); return [p.dx / z, p.dy / z]; }), t, { sign: m.text, bust: m.bust, shadow: way === "peek" || way === "sac" ? 0 : 1 });
  if (way === "sac") c.restore(); c.restore();
  if (now) words(c, now, t - t0, dur, X + s.dx + Math.sin(held ? held[3] : 0) * (FLOOR + 9) * z, Y + s.dy - Math.cos(held ? held[3] : 0) * (FLOOR + 9) * z, r, VH, m.bubble ?? 1, (m.beats ?? []).some((q) => q.act === "sign") ? 128 * z : 0);   // (his words go round the sign he holds)
}
