// Day 7's scenes (31 December 2026): bridges, an x-ray, a wall counted in Eiffel towers, a fight, a plan.
//  - scan: an x-ray machine laid on his own leg while he shows it (it follows the picture, MotionLayer.track)
//  - radio: the x-ray film on its light box: the whole leg, where it hurts lights up when he says it
//  - passerelle: the day's title standing on a swing bridge that bends under each letter
//  - ponts: the day's bridges, thrown one after the other
//  - vertige: his own picture turning, ring by ring
//  - eiffel: a climb counted in Eiffel towers, stacked on the side (toy3d.ts), a hut at the top
//  - combat: a fighting game's life bars; the climb hits, he loses
//  - plan: his picture shrinks into a window, tomorrow is drawn under it on the real elevation profile

import type { MotionLayer } from "../types";
import { C, clamp, lerp, easeOut, easeOutExpo, easeIn, easeInOut, spring, ring, hash, exitOf, mark, parts, font, shadow, flat, rr, tri, cascade, block, burst, units, track as spread } from "./motion3";
import { towers } from "./toy3d";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];
const VW = 1080;
export const KINDS7 = ["scan", "radio", "passerelle", "ponts", "vertige", "eiffel", "combat", "plan"] as const;
/** these need the bare picture: they are drawn before the others */
export const first7 = (m: MotionLayer) => m.kind === "vertige" || m.kind === "plan" || m.kind === "combat";

function hold(m: MotionLayer, t: number): [number, number, number, number] {
  const k = m.track, n = k ? Math.floor(k.length / 4) : 0; if (!k || !n) return [m.x * VW, NaN, 1, 0];
  const f = clamp(t * 30, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), q = f - i; return [0, 1, 2, 3].map((d) => lerp(k[i * 4 + d], k[j * 4 + d], q)) as [number, number, number, number];
}
let spare: HTMLCanvasElement | null = null;
/** the whole picture as it is now, to be drawn again otherwise */
function whole(c: Ctx, U: number, VH: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null; spare ??= document.createElement("canvas"); const W = Math.round(VW * U), H = Math.round(VH * U); if (spare.width !== W || spare.height !== H) { spare.width = W; spare.height = H; }
  const g = spare.getContext("2d"); if (!g) return null; g.globalCompositeOperation = "copy"; g.drawImage(c.canvas, 0, 0, W, H, 0, 0, W, H); return spare;
}
const km = (v: number) => v.toFixed(1).replace(".", ",");

// ------------------------------------------------------------------ bones: a leg lying down, seen from its side. The hip at (0, 0), the knee at
// (1000, 0), the ankle at (1900, 0), the foot up. x-rays: light through light.
function limb(c: Ctx, p: [number, number, number][]) {
  const P: [number, number, number][] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], d = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8; P.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t * t * t)) as [number, number, number]); } } P.push(p[p.length - 1]);
  const L: V2[] = [], R: V2[] = []; P.forEach(([x, y, w], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]); });
  const O = [...L, ...R.reverse()]; c.beginPath(); O.forEach(([x, y], i) => { const [q, r] = O[(i + 1) % O.length]; if (i) c.quadraticCurveTo(x, y, (x + q) / 2, (y + r) / 2); else c.moveTo((x + q) / 2, (y + r) / 2); }); c.closePath();
}
const BONES: [number, number, number][][] = [
  [[-62, -8, 30], [-20, -14, 66], [30, -8, 58], [80, 10, 46], [150, 22, 60], [250, 16, 44], [460, 0, 36], [680, -4, 38], [820, 4, 54], [905, 14, 88], [968, 20, 74]],
  [[1010, 6, 66], [1050, 6, 92], [1110, 12, 66], [1220, 14, 44], [1450, 12, 36], [1680, 18, 38], [1800, 22, 54], [1846, 24, 50]],
  [[1070, 84, 22], [1120, 82, 20], [1300, 78, 14], [1600, 76, 14], [1780, 78, 20], [1880, 74, 26]],
  [[1872, -34, 30], [1900, 0, 58], [1916, 44, 46]],
  [[1896, 78, 36], [1948, 92, 52], [2010, 116, 40]],
  [[1960, -6, 40], [1976, -66, 44], [1980, -110, 34]],
  [[2004, -120, 24], [2000, -200, 17], [2008, -300, 17], [2014, -352, 26]],
  [[1974, -124, 20], [1964, -210, 13], [1970, -300, 13], [1980, -340, 20]],
  [[2040, -104, 20], [2042, -200, 12], [2046, -290, 12], [2048, -334, 19]],
  [[2016, -372, 24], [2018, -410, 17], [2020, -446, 21]],
  [[2020, -464, 21], [2022, -494, 15], [2016, -528, 17]],
  [[1984, -356, 15], [1986, -396, 11], [1984, -430, 13]], [[1984, -444, 12], [1982, -470, 9], [1978, -492, 10]],
  [[2050, -350, 14], [2054, -386, 10], [2056, -416, 12]], [[2056, -430, 11], [2058, -452, 8], [2056, -472, 9]],
];
const KNEE: V2 = [985, 8], TOE: V2 = [2018, -470];
function bones(c: Ctx, glow = 1) {
  c.save(); c.globalCompositeOperation = "lighter"; c.lineJoin = "round";
  // (no outline: the edge of a bone is where the rays cross the most of it)
  const draw = (path: () => void) => { c.save(); path(); c.fillStyle = `rgba(150,186,220,${0.4 * glow})`; c.fill(); c.clip(); for (const [w, k] of [[84, 0.1], [56, 0.13], [34, 0.17], [16, 0.2]]) { c.strokeStyle = `rgba(222,238,252,${k * glow})`; c.lineWidth = w; c.stroke(); } c.restore(); };
  for (const b of BONES) draw(() => limb(c, b)); draw(() => { c.beginPath(); c.ellipse(946, -104, 62, 27, 0.12, 0, 7); });
  c.restore();
}
/** the flesh round them, a little lighter than the night */
function flesh(c: Ctx) {
  c.save(); c.globalCompositeOperation = "lighter"; limb(c, [[-140, 10, 180], [120, 30, 200], [500, 10, 168], [860, 10, 124], [1000, -8, 128], [1240, 34, 128], [1600, 26, 84], [1850, 24, 78], [1960, 40, 100], [2030, 60, 70]]); c.fillStyle = "rgba(70,120,170,0.2)"; c.fill(); limb(c, [[1960, 30, 100], [1996, -120, 72], [2010, -330, 66], [2018, -480, 44], [2018, -560, 20]]); c.fill(); c.restore();
}
/** where it hurts: a red heart beating in the bone */
function ache(c: Ctx, [x, y]: V2, r: number, t: number) {
  if (t <= 0) return; const inn = spring(t, 14, 0.55), beat = 1 + 0.16 * Math.pow(Math.max(0, Math.sin(t * 6.6)), 3);
  c.save(); c.translate(x, y); c.globalCompositeOperation = "lighter"; const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2.1 * beat * inn + 1); g.addColorStop(0, "rgba(255,70,40,1)"); g.addColorStop(0.35, "rgba(255,40,20,0.75)"); g.addColorStop(1, "rgba(255,20,0,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.2 * beat * inn + 1, 0, 7); c.fill(); c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 2; i++) { const k = ((t * 1.05 + i * 0.5) % 1), q = t - i * 0.47; if (q <= 0) continue; c.globalAlpha = (1 - k) * 0.95; c.strokeStyle = i ? "#FFFFFF" : "#FF5A36"; c.lineWidth = r * 0.16 * (1 - k) + 2; c.beginPath(); c.arc(0, 0, r * (0.9 + 1.9 * easeOut(k)), 0, 7); c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ scan
function scan(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const [x, y, s, a] = hold(m, t); if (!Number.isFinite(y)) return; void VH; void U; const inn = easeOutExpo(t / 0.4), out = easeIn(exitOf(t, len, 0.2)), k = s, sweep = easeInOut((t - 0.12) / 0.75), x0 = 150, x1 = lerp(150, 1290, sweep), w = 215;
  c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); c.globalAlpha *= 1 - out;
  // the plate: his leg behind it goes dark and blue
  c.save(); c.beginPath(); c.rect(x0, -w, Math.max(1, x1 - x0), 2 * w); c.clip(); c.fillStyle = "rgba(3,14,34,0.8)"; c.fillRect(x0, -w, 1300, 2 * w); const g = c.createLinearGradient(0, -w, 0, w); g.addColorStop(0, "rgba(40,120,190,0.05)"); g.addColorStop(0.5, "rgba(60,150,220,0.32)"); g.addColorStop(1, "rgba(40,120,190,0.05)"); c.fillStyle = g; c.fillRect(x0, -w, 1300, 2 * w);
  flesh(c); bones(c, 1); ache(c, [mark(m, 1, 0.6) * 1000, 0], 74, t - mark(m, 0, 0.75)); c.fillStyle = "rgba(180,220,255,0.05)"; for (let i = 0; i < 34; i++) c.fillRect(x0 + i * 36, -w, 12, 2 * w); c.restore();
  // its corners, and the bar of light
  c.strokeStyle = "#FFFFFF"; c.lineWidth = 15; c.lineCap = "round"; c.lineJoin = "round"; shadow(c, "rgba(5,10,22,0.6)", 16, 4); const L = 92, W = w + 26 * (1 - inn) + 12, X0 = x0 - 12, X1 = Math.max(x0 + 200, x1) + 12;
  for (const [cx, cy, dx, dy] of [[X0, -W, 1, 1], [X1, -W, -1, 1], [X0, W, 1, -1], [X1, W, -1, -1]]) { c.beginPath(); c.moveTo(cx + dx * L * inn, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + dy * L * inn); c.stroke(); } flat(c);
  if (sweep < 1 && sweep > 0) { const b = c.createLinearGradient(x1 - 130, 0, x1 + 14, 0); b.addColorStop(0, "rgba(120,215,255,0)"); b.addColorStop(0.86, "rgba(150,225,255,0.8)"); b.addColorStop(1, "#FFFFFF"); c.fillStyle = b; c.fillRect(x1 - 130, -W, 140, 2 * W); }
  c.restore();
}

// ------------------------------------------------------------------ radio
function radio(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, W = 930 * S, H = 372 * S, inn = spring(t, 12, 0.62), out = easeIn(exitOf(t, len, 0.26)), y = m.y * VH + (1 - inn) * 620 + out * 760, on = t - 0.34, lit = on <= 0 ? 0 : on < 0.07 ? 0.7 : on < 0.12 ? 0.12 : on < 0.2 ? 0.9 : on < 0.24 ? 0.4 : 1;
  c.save(); c.translate(m.x * VW, y); c.rotate(-0.018 + (1 - inn) * 0.12);
  // the light box
  shadow(c, "rgba(3,8,20,0.6)", 46, 20); rr(c, -W / 2 - 20 * S, -H / 2 - 20 * S, W + 40 * S, H + 40 * S, 30 * S); let g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#E9EEF5"); g.addColorStop(1, "#AEB9C9"); c.fillStyle = g; c.fill(); flat(c);
  rr(c, -W / 2, -H / 2, W, H, 16 * S); c.save(); c.clip(); g = c.createRadialGradient(0, 0, 40, 0, 0, W * 0.62); g.addColorStop(0, `rgba(${Math.round(18 + 22 * lit)},${Math.round(34 + 52 * lit)},${Math.round(58 + 76 * lit)},1)`); g.addColorStop(1, "#050D1C"); c.fillStyle = g; c.fillRect(-W / 2, -H / 2, W, H);
  // the film
  const k = 0.398 * S; c.save(); c.translate(-W / 2 + 62 * S, 100 * S); c.scale(k, k); c.globalAlpha *= 0.16 + 0.84 * lit; flesh(c); bones(c, 0.95 + 0.1 * Math.sin(t * 40) * (lit < 1 ? 1 : 0)); if (lit > 0.5) { ache(c, KNEE, 92, t - mark(m, 0, 1)); ache(c, TOE, 92, t - mark(m, 1, 2)); } c.restore();
  // a glint on the plastic
  const gl = (t - 0.5) / 0.7; if (gl > 0 && gl < 1) { const gx = lerp(-W * 0.7, W * 0.7, gl); g = c.createLinearGradient(gx - 90, -40, gx + 90, 40); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-W / 2, -H / 2, W, H); }
  const [a] = parts(m.text); if (a) { font(c, 30 * S, 800, 112); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = "rgba(225,240,255,0.86)"; c.fillText(a, -W / 2 + 26 * S, -H / 2 + 46 * S); }
  c.restore();
  // two clips hold it
  for (const x of [-0.3, 0.3]) { shadow(c, "rgba(3,8,20,0.5)", 12, 5); rr(c, x * W - 46 * S, -H / 2 - 34 * S, 92 * S, 40 * S, 10 * S); c.fillStyle = "#28303F"; c.fill(); flat(c); rr(c, x * W - 38 * S, -H / 2 - 30 * S, 76 * S, 10 * S, 5 * S); c.fillStyle = "rgba(255,255,255,0.28)"; c.fill(); }
  c.restore();
}

// ------------------------------------------------------------------ swing bridges
interface Bridge { xa: number; xb: number; y: number; h: number; sag: number; dip: number; planks: number; wide: number; k: number; bend?: (x: number) => number; fall?: number }
/** posts, two cables, the ropes between, the planks; `k` 0..1: thrown from the left to the right. Returns the height of the deck at x */
function bridge(c: Ctx, b: Bridge): (x: number) => number {
  const { xa, xb, y, h, k } = b, w = xb - xa, u = (x: number) => (x - xa) / w, bend = b.bend ?? (() => 0), deck = (x: number) => y + b.dip * 4 * u(x) * (1 - u(x)) + bend(x), cable = (x: number) => y - h + b.sag * 4 * u(x) * (1 - u(x)) + bend(x) * 0.8, end = xa + w * clamp(k), th = b.wide, F = b.fall ?? 0;
  const rope = (f: (x: number) => number, lw: number, dy = 0) => { for (const [col, l, o] of [["rgba(8,14,28,0.72)", lw + 5, 2], ["#F1F4FA", lw, 0]] as [string, number, number][]) { c.strokeStyle = col; c.lineWidth = l; c.beginPath(); for (let i = 0; i <= 40; i++) { const x = lerp(xa, end, i / 40); if (i) c.lineTo(x, f(x) + dy + o); else c.moveTo(x, f(x) + dy + o); } c.stroke(); } };
  c.save(); c.lineCap = "round"; c.lineJoin = "round"; const gone = 1 - clamp(F * 1.6); c.globalAlpha *= gone;
  const n = b.planks; for (let i = 0; i < n; i += 2) { const x = lerp(xa, xb, (i + 0.5) / n); if (x > end) break; c.strokeStyle = "rgba(8,14,28,0.6)"; c.lineWidth = th * 0.2; c.beginPath(); c.moveTo(x, cable(x)); c.lineTo(x, deck(x)); c.stroke(); c.strokeStyle = "rgba(241,244,250,0.92)"; c.lineWidth = th * 0.11; c.stroke(); }
  rope(cable, th * 0.24); c.globalAlpha /= Math.max(0.001, gone);
  // the planks
  for (let i = 0; i < n; i++) { const x = lerp(xa, xb, (i + 0.5) / n), q = clamp((end - x) / (w * 0.09)); if (q <= 0) continue; const a = Math.atan2(deck(x + 4) - deck(x - 4), 8), pw = (w / n) * 0.8, f = Math.max(0, F * 1.5 - 0.35 * hash(i, 5)); c.save(); c.translate(x, deck(x) - (1 - q) * 60 + 2600 * f * f); c.rotate(a + (1 - q) * 0.8 + f * 6 * (hash(i, 3) - 0.5)); c.globalAlpha *= q; const g = c.createLinearGradient(0, -th / 2, 0, th / 2); g.addColorStop(0, i % 3 ? "#F0C27C" : "#E3AD62"); g.addColorStop(1, "#A66A2A"); if (i % 4 === 0) shadow(c, "rgba(5,10,22,0.45)", 14, 8); c.fillStyle = g; rr(c, -pw / 2, -th / 2, pw, th, th * 0.16); c.fill(); flat(c); c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(-pw / 2 + 2, -th / 2 + 1, pw - 4, th * 0.12); c.restore(); }
  // the posts
  for (const [i, x] of [xa, xb].entries()) { const q = i ? clamp((k - 0.86) / 0.14) : clamp(k / 0.12), ph = (h + th * 1.7) * easeOut(q); if (q <= 0) continue; c.save(); c.globalAlpha *= gone; const pw = th * 0.82, g = c.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0); g.addColorStop(0, "#7A4E22"); g.addColorStop(0.45, "#B9803F"); g.addColorStop(1, "#5E3A17"); shadow(c, "rgba(5,10,22,0.5)", 16, 8); c.fillStyle = g; rr(c, x - pw / 2, y + th * 1.2 - ph, pw, ph, pw * 0.2); c.fill(); flat(c); c.fillStyle = "#FF7A22"; c.fillRect(x - pw / 2, y + th * 1.2 - ph + pw * 0.5, pw, pw * 0.36); c.restore(); }
  c.restore(); return deck;
}

// ------------------------------------------------------------------ passerelle
function passerelle(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, word = (m.items?.[0] ?? "JOUR").toUpperCase(), num = m.items?.[1] ?? "", px = 206 * S, T = 268 * S, xa = 540 - 466 * S, xb = 540 + 466 * S, Y = m.y * VH + 96 * S, OUT = 0.5, F = clamp((t - (len - OUT)) / OUT), last = mark(m, 0, 1.1);
  font(c, px, 900, 118); const ch = [...word], ws = ch.map((k) => c.measureText(k).width), W = ws.reduce((a, b) => a + b, 0) + T * 0.98, load: { x: number; at: number; w: number }[] = []; let x = 540 - W / 2;
  ch.forEach((_, i) => { load.push({ x: x + ws[i] / 2, at: 0.42 + i * 0.1, w: 1 }); x += ws[i]; }); load.push({ x: x + T * 0.5, at: last, w: 2.1 });
  // each letter that lands pulls the bridge down where it stands, then the bridge throws them all about
  const bend = (q: number) => load.reduce((v, l) => { const a = t - l.at; if (a <= 0) return v; const g = q < l.x ? (q - xa) / (l.x - xa) : (xb - q) / (xb - l.x); return v + l.w * S * Math.sin((clamp(g) * Math.PI) / 2) * (7 + 34 * Math.exp(-3.4 * a) * Math.sin(12.5 * a)); }, 0) + 3.5 * S * Math.sin(t * 2.6 + q * 0.006);
  c.save(); const deck = bridge(c, { xa, xb, y: Y, h: 262 * S, sag: 176 * S, dip: 30 * S, planks: 27, wide: 31 * S, k: easeOut(t / 0.42), bend, fall: F });
  ch.forEach((k, i) => { const l = load[i], a = t - l.at + 0.17; if (a <= 0) return; const q = clamp(a / 0.17), hit = a - 0.17, sq = hit > 0 ? 0.12 * Math.exp(-9 * hit) * Math.cos(22 * hit) : 0, slope = Math.atan2(deck(l.x + 9) - deck(l.x - 9), 18), f = Math.max(0, F * 1.5 - 0.09 * i); c.save(); c.translate(l.x, deck(l.x) - 15 * S - (1 - q * q) * (Y + 60) + 2500 * f * f); c.rotate(slope + f * (i % 2 ? 1.1 : -0.9)); c.scale(1 + sq * 0.7, 1 - sq); font(c, px, 900, 118); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, k, 0, 0, px, 23 * S); c.restore(); });
  // the marker, the heaviest: the number of the day
  { const l = load[load.length - 1], a = t - l.at + 0.2; if (a > 0) { const q = clamp(a / 0.2), hit = a - 0.2, slope = Math.atan2(deck(l.x + 9) - deck(l.x - 9), 18), f = Math.max(0, F * 1.5 - 0.4); c.save(); c.translate(l.x, deck(l.x) - 14 * S - T * 0.33 - (1 - q * q) * (Y + 200) + 2500 * f * f); c.rotate(slope + 0.05 * ring(hit, 17, 4) + (1 - q) * 0.7 + f * 1.4); for (let i = 9; i >= 0; i--) { c.save(); c.translate(i * 1.1 * S, i * 2 * S); if (i === 9) shadow(c, "rgba(0,0,0,0.5)", 30, 14); tri(c, T); if (i) c.fillStyle = C.rust; else { const g = c.createLinearGradient(0, -T * 0.55, 0, T * 0.35); g.addColorStop(0, "#FF8A3A"); g.addColorStop(1, C.orange); c.fillStyle = g; } c.fill(); flat(c); c.restore(); } c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 4; tri(c, T, T * 0.08, 0.9); c.stroke(); font(c, T * 0.58, 900, 112); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "rgba(90,30,0,0.55)"; c.fillText(num, 3 * S, T * 0.22 + 6 * S); c.fillStyle = C.white; c.fillText(num, 0, T * 0.22); c.restore(); if (hit > 0) burst(c, l.x, deck(l.x), hit, 16, 5, { v: 760, g: 1100, life: 0.6, size: 9, colors: [C.orange, C.white, "#F0C27C"], streak: true }); } }
  if (m.sub) cascade(c, m.sub.toUpperCase(), 540, Y + 112 * S, 40 * S, 8 * S, "#FFC63D", t, last + 0.02, F); if (m.text) cascade(c, m.text.toUpperCase(), 540, Y + 162 * S, 40 * S, 5 * S, C.white, t, 0.5, F);
  c.restore();
}

// ------------------------------------------------------------------ ponts
function ponts(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const n = Math.min(6, Math.round(m.to ?? 4)), S = m.size, wide = 730 * S, one = wide / n, x0 = m.x * VW - wide / 2, y = m.y * VH, out = easeIn(exitOf(t, len, 0.22)), beat = mark(m, 0, 0.32);
  c.save(); c.globalAlpha *= 1 - out;
  for (let i = 0; i < n; i++) {
    const a = t - 0.1 - i * beat, k = easeOut(a / 0.3), xa = x0 + i * one + 9 * S, xb = x0 + (i + 1) * one - 9 * S; if (a <= 0) continue;
    bridge(c, { xa, xb, y, h: 74 * S, sag: 52 * S, dip: 12 * S, planks: 11, wide: 13 * S, k, bend: (x) => 9 * S * ring(a - 0.26, 15, 3) * Math.sin((Math.PI * (x - xa)) / (xb - xa)), fall: 0 });
    const q = spring(a - 0.2, 17, 0.5); if (q > 0.01) { c.save(); c.translate((xa + xb) / 2, y - 92 * S); c.scale(q, q); font(c, 104 * S, 900, 116); c.textAlign = "center"; c.textBaseline = "alphabetic"; if (i === n - 1) block(c, String(i + 1), 0, 0, 104 * S, 12 * S, "#FFB066", "#FF6B12", "#8A2E00", "#3B1200"); else block(c, String(i + 1), 0, 0, 104 * S, 12 * S); c.restore(); }
  }
  c.restore();
}

// ------------------------------------------------------------------ vertige
function vertige(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return; const peak = mark(m, 0, len * 0.45), env = Math.min(easeInOut(t / Math.max(0.15, peak)), 1 - easeInOut((t - peak) / Math.max(0.15, len - peak))) * m.size, [ox, oy] = [(m.at?.[0] ?? 0.5) * VW, (m.at?.[1] ?? 0.5) * VH], R = Math.hypot(Math.max(ox, VW - ox), Math.max(oy, VH - oy)), n = 20; if (env < 0.01) return;
  c.save();
  for (let i = 0; i < n; i++) { const r = R * Math.pow(1 - i / n, 1.15), f = i / n, a = env * (0.8 * f * Math.sin(t * 2.7) + 0.1 * Math.sin(t * 5 - i * 0.55)), z = 1 + env * (0.05 + 0.34 * f + 0.05 * Math.sin(t * 4 - i * 0.6)); c.save(); c.beginPath(); c.arc(ox, oy, r, 0, 7); c.clip(); c.translate(ox, oy); c.rotate(a); c.scale(z, z); c.translate(-ox, -oy); c.drawImage(src, 0, 0, src.width, src.height, 0, 0, VW, VH); c.restore(); if (i) { c.globalAlpha = 0.11 * env; c.strokeStyle = i % 2 ? "#0C1526" : "#FFFFFF"; c.lineWidth = 3; c.beginPath(); c.arc(ox, oy, r, 0, 7); c.stroke(); c.globalAlpha = 1; } }
  c.restore();
}

// ------------------------------------------------------------------ eiffel
function eiffel(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const W = 330, H = 1510, w = Math.round(W * U), h = Math.round(H * U), out = easeIn(exitOf(t, len, 0.3)), at = towers({ t, marks: [mark(m, 0, 0.1), mark(m, 1, 0.5), mark(m, 2, 0.9)], half: m.to ?? 0.5, hut: mark(m, 3, 99), out }, w, h), x = m.x * VW, y = m.y * VH; if (!at) return;
  c.save(); c.translate(0, 26 * ring(t - mark(m, 2, 0.9) - 0.16, 40, 9) * 0.3); shadow(c, "rgba(5,10,22,0.5)", 22, 8, 6); c.drawImage(at.canvas, 0, 0, w, h, x - W / 2, y - H, W, H); flat(c);
  // how high, at each foot
  at.feet.forEach(([fy, k, v0], i) => { const end = i === at.feet.length - 1 && i > 2, v = end && m.gain ? m.gain : v0, next = at.feet[i + 1]?.[1] ?? 0, q = easeOutExpo(k) * (1 - out) * (1 - easeOut(next * 1.4)); if (q <= 0.01 || v <= 0) return; const Y = y - H + fy * H, s = `${v} m`; c.save(); c.globalAlpha *= clamp(q * 1.4); font(c, 38, 900, 114); c.textAlign = "left"; c.textBaseline = "alphabetic"; const tw = c.measureText(s).width, X = x + 70 - (1 - q) * 60; shadow(c, "rgba(5,10,22,0.4)", 14, 5); const g = c.createLinearGradient(0, Y - 26, 0, Y + 26); g.addColorStop(0, "#FF8A3A"); g.addColorStop(1, "#FF6B12"); c.fillStyle = g; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + 24, Y - 27); c.lineTo(X + 40 + tw + 14, Y - 27); c.lineTo(X + 40 + tw + 14, Y + 27); c.lineTo(X + 24, Y + 27); c.closePath(); c.fill(); flat(c); c.fillStyle = "#FFFFFF"; c.fillText(s, X + 38, Y + 14); c.restore(); });
  c.restore();
}

// ------------------------------------------------------------------ combat
function combat(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const hits = m.marks ?? [], S = m.size, inn = easeOutExpo(t / 0.4), out = easeIn(exitOf(t, len, 0.24)), y = m.y * VH, [n1, n2 = ""] = m.items ?? ["EWAN"];
  // each blow: the picture itself jumps
  { let z = 0, dx = 0, dy = 0; hits.forEach((h, i) => { const a = t - h, k = i === hits.length - 1 ? 1.9 : 0.8; if (a > 0 && a < 0.6) { z += 0.045 * k * Math.exp(-9 * a); dx += 17 * k * ring(a, 62, 10) * (i % 2 ? 1 : -1); dy += 13 * k * ring(a, 51, 10); } }); if (z > 0.002) { const src = whole(c, U, VH); if (src) { c.save(); c.translate(540 + dx, VH / 2 + dy); c.scale(1 + z + 0.02, 1 + z + 0.02); c.translate(-540, -VH / 2); c.drawImage(src, 0, 0, src.width, src.height, 0, 0, VW, VH); c.restore(); } } }
  hits.forEach((h, i) => { const a = t - h, k = i === hits.length - 1 ? 1.7 : 1, [x, q] = [[0.63, 0.66], [0.2, 0.73], [0.66, 0.5], [0.66, 0.6]][i % 4]; if (a <= 0 || a > 0.42) return; c.save(); c.translate(x * VW, q * VH); c.rotate(i * 1.3); const r = 150 * k * easeOut(a / 0.13), f = 1 - clamp((a - 0.1) / 0.3); for (const [w, col] of [[1, "#FF6B12"], [0.72, "#FFD23E"], [0.42, "#FFFFFF"]] as [number, string][]) { c.beginPath(); for (let j = 0; j < 22; j++) { const an = (j / 22) * Math.PI * 2, e = r * w * f * (j % 2 ? 0.44 : 0.8 + 0.35 * hash(j, i)); c.lineTo(Math.cos(an) * e, Math.sin(an) * e); } c.closePath(); c.fillStyle = col; c.fill(); } c.restore(); burst(c, x * VW, q * VH, a, 12, 20 + i, { v: 1100 * k, g: 500, life: 0.42, size: 10, colors: ["#FFFFFF", "#FFD23E", "#FF6B12"], streak: true }); });
  // the two bars
  const life = (q: number) => hits.reduce((v, h, i) => (q > h ? v - (i === hits.length - 1 ? 0.42 : 0.46 / Math.max(1, hits.length - 1)) : v), 1), now = Math.max(0.09, life(t)), lag = (() => { let v = now; hits.forEach((h, i) => { const a = t - h; if (a > 0) v = Math.max(v, lerp(Math.max(0.09, life(h)), Math.max(0.09, life(h + 0.001)), easeInOut((a - 0.28) / 0.35))); void i; }); return v; })();
  const bw = 418 * S, bh = 50 * S, gap = 66 * S, sh = hits.reduce((v, h) => v + 11 * ring(t - h, 55, 9), 0);
  c.save(); c.translate(540, y - (1 - inn) * 420 - out * 420);
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); if (s < 0) c.translate(sh, sh * 0.5); c.transform(1, 0, -0.22, 1, 0, 0); const X = gap;
    shadow(c, "rgba(4,9,20,0.6)", 22, 9); c.fillStyle = "#FFFFFF"; rr(c, X - 7 * S, -bh / 2 - 7 * S, bw + 14 * S, bh + 14 * S, 8 * S); c.fill(); flat(c); c.fillStyle = "#0B1220"; rr(c, X, -bh / 2, bw, bh, 4 * S); c.fill();
    const v = s < 0 ? now : 1, low = s < 0 && now < 0.2; if (s < 0) { c.fillStyle = "#FFFFFF"; c.fillRect(X, -bh / 2, bw * lag, bh); }
    const g = c.createLinearGradient(0, -bh / 2, 0, bh / 2); (low ? ["#FF7A66", "#E31B12"] : s < 0 ? ["#FFE06A", "#FF9A12"] : ["#FF9A52", "#E9460A"]).forEach((q, i) => g.addColorStop(i, q)); c.globalAlpha *= low ? 0.55 + 0.45 * Math.sin(t * 17) : 1; c.fillStyle = g; c.fillRect(X, -bh / 2, bw * v * (s > 0 ? easeOutExpo((t - 0.15) / 0.5) : easeOutExpo((t - 0.1) / 0.5)), bh); c.globalAlpha = 1; c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(X, -bh / 2, bw * v, bh * 0.24); c.restore();
  }
  const label = (s: string, x: number, al: CanvasTextAlign) => { const [f, e] = parts(s); c.textAlign = al; c.textBaseline = "alphabetic"; c.lineJoin = "round"; font(c, 46 * S, 900, 118, true); c.strokeStyle = "rgba(8,14,28,0.85)"; c.lineWidth = 9 * S; c.strokeText(f, x, bh / 2 + 56 * S); c.fillStyle = C.white; c.fillText(f, x, bh / 2 + 56 * S); if (e) { font(c, 28 * S, 700, 108); c.lineWidth = 6 * S; c.strokeText(e, x, bh / 2 + 92 * S); c.fillStyle = "#FFC63D"; c.fillText(e, x, bh / 2 + 92 * S); } };
  label(n1, -gap - bw, "left"); label(n2, gap + bw, "right");
  c.save(); const p = spring(t - 0.2, 13, 0.5); c.scale(p, p); c.translate(0, 6 * S); shadow(c, "rgba(4,9,20,0.6)", 18, 7); tri(c, 128 * S); c.fillStyle = C.orange; c.fill(); flat(c); c.strokeStyle = C.white; c.lineWidth = 7 * S; c.stroke(); font(c, 42 * S, 900, 108, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = C.white; c.fillText("VS", -3 * S, 20 * S); c.restore();
  // the blows are counted: as many as metres climbed
  const [co, ce] = parts(m.text), n = hits.filter((h) => t > h).length, lastHit = n ? hits[n - 1] : 0, a = t - lastHit; if (co && n) { const share = [0, 0.26, 0.55, 0.78, 1], v = Math.round((m.to ?? 0) * lerp(share[Math.max(0, 4 - hits.length + n - 1)] ?? 0, share[Math.min(4, 4 - hits.length + n)] ?? 1, easeOut(a / 0.22))), full = n === hits.length, q = spring(a, 18, 0.45), z = (full ? 1.14 : 0.92) + (1 - q) * 0.5; c.save(); c.translate(0, 206 * S); c.rotate(-0.04); c.scale(z * 0.84, z * 0.84); font(c, 104 * S, 900, 120, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, `${co} ×${v}`, 0, 0, 104 * S, 13 * S, "#FFF3C4", "#FFB21E", "#C24A06", "#4A1A02"); if (ce) { font(c, 42 * S, 850, 112); c.lineJoin = "round"; c.strokeStyle = "rgba(8,14,28,0.85)"; c.lineWidth = 9 * S; c.strokeText(ce, 0, 64 * S); c.fillStyle = C.white; c.fillText(ce, 0, 64 * S); } c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ plan
function plan(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return;
  const OPEN = 0.5, k = easeInOut(t / OPEN) * (1 - easeInOut((t - (len - 0.42)) / 0.42)), E = m.elev ?? [], D = m.data ?? [], total = m.km ?? 20, day = m.from ?? 10, names = m.items ?? [], three = mark(m, 0, 2.7), one = mark(m, 1, 4), two = mark(m, 2, 5.4), sure = mark(m, 3, 7.6), third = mark(m, 4, 9.2), sum = mark(m, 5, 10), twice = mark(m, 6, 12.6);
  // the night behind, with the contour lines of a map
  c.save(); let g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#14213A"); g.addColorStop(0.55, "#0C1526"); g.addColorStop(1, "#070E1B"); c.fillStyle = g; c.fillRect(0, 0, VW, VH); c.strokeStyle = "rgba(92,214,230,0.10)"; c.lineWidth = 2.5; for (let i = 0; i < 13; i++) { c.beginPath(); for (let j = 0; j <= 44; j++) { const a = (j / 44) * Math.PI * 2, r = 120 + i * 92 + 34 * Math.sin(a * 3 + i * 0.5) + 22 * Math.sin(a * 5 - i * 0.8 + 1); const X = 850 + Math.cos(a) * r * 1.1, Y = VH * 0.3 + Math.sin(a) * r; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); c.stroke(); } c.restore();
  const seen = clamp((k - 0.55) / 0.45);
  // ---- tomorrow, on the ground
  const X0 = 70, X1 = 1010, base = VH * 0.828, strip = 62, foot = base - strip, x = (q: number) => lerp(X0, X1, q / total), lo = Math.min(...E), hi = Math.max(...E), y = (q: number) => { const f = clamp(q / total) * (E.length - 1), i = Math.floor(f), e = lerp(E[i] ?? lo, E[Math.min(E.length - 1, i + 1)] ?? lo, f - i); return foot - 34 - ((e - lo) / Math.max(1, hi - lo)) * 262; };
  const n = D.length - 1, join = easeInOut((t - one) / 0.32), flash = t - one - 0.3;
  c.save(); c.globalAlpha *= seen;
  for (let i = 0; i < n; i++) {
    const a = t - three - i * 0.17, q = spring(a, 14, 0.6); if (a <= 0) continue; const x0 = x(D[i]), x1 = x(D[i + 1]), off = (i - (n - 1) / 2) * 22 * (1 - join), lit = i < 2 ? clamp((t - (i ? sure + 0.35 : sure)) / 0.25) : 0, maybe = i === n - 1 ? clamp((t - third) / 0.25) : 0;
    c.save(); c.translate(off, (1 - q) * 460); c.beginPath(); c.moveTo(x0, foot); for (let j = 0; j <= 60; j++) { const d = lerp(D[i], D[i + 1], j / 60); c.lineTo(x(d), y(d)); } c.lineTo(x1, foot); c.closePath();
    g = c.createLinearGradient(0, foot - 300, 0, foot); g.addColorStop(0, "#3A5079"); g.addColorStop(1, "#1A2844"); c.fillStyle = g; c.fill(); if (lit > 0) { c.save(); c.clip(); g = c.createLinearGradient(0, foot - 300, 0, foot); g.addColorStop(0, "#FF9A4C"); g.addColorStop(1, "#D94E05"); c.fillStyle = g; c.fillRect(x0, foot - 320, (x1 - x0) * easeOut(lit), 330); c.restore(); }
    if (maybe > 0) { c.save(); c.clip(); c.strokeStyle = "#FF8A3A"; c.lineWidth = 15; c.globalAlpha *= maybe * (0.75 + 0.25 * Math.sin(t * 6)); for (let j = -14; j < 26; j++) { const h = x0 + j * 38 + ((t * 46) % 38); c.beginPath(); c.moveTo(h, foot + 4); c.lineTo(h + 330, foot - 326); c.stroke(); } c.restore(); }
    c.beginPath(); for (let j = 0; j <= 60; j++) { const d = lerp(D[i], D[i + 1], j / 60); if (j) c.lineTo(x(d), y(d)); else c.moveTo(x(d), y(d)); } c.strokeStyle = "#FFFFFF"; c.lineWidth = 7; c.lineJoin = c.lineCap = "round"; c.stroke();
    // its strip: how far
    c.fillStyle = i % 2 ? "#22314F" : "#1B2843"; c.fillRect(x0, foot, x1 - x0 + 0.5, strip); font(c, 31, 850, 108); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#E7EEFB"; c.fillText(`${km(D[i + 1] - D[i])}${i === 1 ? "" : " km"}`, (x0 + x1) / 2, foot + 42); c.restore();
  }
  // joined: one line of light runs through the three
  if (flash > 0 && flash < 0.5) { c.save(); c.globalAlpha *= 1 - flash / 0.5; for (const d of [D[1], D[2]]) { const h = x(d); g = c.createLinearGradient(h - 60, 0, h + 60, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(h - 60, foot - 320, 120, 320 + strip); } c.restore(); }
  // the huts
  for (let i = 0; i <= n; i++) {
    const a = t - three - 0.12 - Math.max(0, i - 1) * 0.17, q = spring(a, 16, 0.5); if (a <= 0) continue; const off = i === 0 ? -22 * (1 - join) : (i - 1 - (n - 1) / 2 + (i < n ? 0.5 : 0)) * 22 * (1 - join), hx = clamp(x(D[i]) + off, X0 + 4, X1 - 18), hy = y(D[i]) - 8, on = i === 2 ? clamp((t - two) / 0.2) : i === 1 ? clamp((t - sure) / 0.2) : 0, up = i === 2 ? 1 + 0.32 * Math.exp(-3 * Math.max(0, t - two)) * clamp((t - two) / 0.05) : 1;
    c.save(); c.translate(hx, hy); c.scale(q * up, q * up); shadow(c, "rgba(3,8,18,0.6)", 14, 6); c.fillStyle = on ? "#FFFFFF" : "#DCE6F7"; c.fillRect(-21, -34, 42, 34); flat(c); c.fillStyle = on || i === 0 ? "#FF6B12" : "#5CD6E6"; c.beginPath(); c.moveTo(-31, -32); c.lineTo(0, -62); c.lineTo(31, -32); c.closePath(); c.fill(); c.fillStyle = "#1A2844"; c.fillRect(-7, -21, 14, 21); c.restore();
    const [nm] = parts(names[i] ?? ""); if (nm) { const w = (font(c, 27, 850, 106), c.measureText(nm).width), tx = clamp(hx - w / 2, X0 - 18, X1 + 18 - w), ty = hy - 78 - (i === 2 ? 52 : 0) - (i === 1 ? 0 : 0); c.save(); c.globalAlpha *= clamp(q) * (i === 2 && t > two ? 1 : 0.92); c.textAlign = "left"; c.lineJoin = "round"; c.strokeStyle = "rgba(7,14,27,0.85)"; c.lineWidth = 7; c.strokeText(nm, tx, ty); c.fillStyle = i === 2 && t > two ? "#FFB066" : "#FFFFFF"; c.fillText(nm, tx, ty); c.restore(); }
  }
  // him: a point that walks to the second hut, then waits
  { const go = easeInOut((t - (two - 0.75)) / 0.85) * D[2], more = easeInOut((t - third) / 0.9) * (D[n] - D[2]), back = t > sure - 0.6 ? 1 : 1, d = (go + more) * back; if (t > two - 0.9) { const hx = x(d), hy = y(d); c.save(); c.translate(hx, hy); c.scale(1, 1); const r = 13 + 2 * Math.sin(t * 7); c.fillStyle = "rgba(255,107,18,0.35)"; c.beginPath(); c.arc(0, 0, r * 2.1, 0, 7); c.fill(); c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(0, 0, r + 5, 0, 7); c.fill(); c.fillStyle = "#FF6B12"; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore(); } }
  // today laid on it, once, twice: Claude's ruler
  for (let i = 0; i < 2; i++) { const a = t - twice - i * 0.62; if (a <= 0) continue; const q = easeOutExpo(a / 0.45), x0 = x(day * i), w = (x(day) - x(0)) * q; c.save(); shadow(c, "rgba(3,8,18,0.5)", 16, 6); g = c.createLinearGradient(0, foot, 0, foot + strip); g.addColorStop(0, "#8B57FF"); g.addColorStop(1, "#5B25D6"); c.fillStyle = g; rr(c, x0 + 3, foot + 2, w - 6, strip - 4, 12); c.fill(); flat(c); c.save(); rr(c, x0 + 3, foot + 2, w - 6, strip - 4, 12); c.clip(); c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 3; for (let j = 1; j < 10; j++) { const h = x(day * i + j * (day / 10)); c.beginPath(); c.moveTo(h, foot); c.lineTo(h, foot + (j === 5 ? 20 : 12)); c.stroke(); } font(c, 33, 900, 112); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFFFFF"; c.fillText(`${km(day)} km`, x(day * (i + 0.5)), foot + 48); c.restore(); c.restore(); }
  c.restore();
  // ---- beside his window: tomorrow, three, in one; then how far
  { const [d1, d2] = parts(names[n + 5] ?? ""), gone = clamp((t - three + 0.3) / 0.3); if (d1 && gone < 1) { c.save(); c.globalAlpha *= seen; cascade(c, d1, 850, 468, 66, 3, C.white, t, OPEN * 0.8, gone, 370); cascade(c, d2, 850, 520, 32, 4, "#FFC63D", t, OPEN * 0.8 + 0.12, gone, 350); c.restore(); } }
  { const cx = 850, a = t - three + 0.05, gone = easeIn((t - sum + 0.25) / 0.25), S1 = spring(a, 14, 0.5); if (a > 0 && gone < 1) { c.save(); c.globalAlpha *= seen * (1 - gone); c.save(); c.translate(cx, 430); c.scale(S1, S1); font(c, 330, 900, 116); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, String(n), 0, 0, 330, 34); c.restore(); const [e1, e2, e3, e4] = names.slice(n + 1); font(c, 54, 900, 114); cascade(c, e1 ?? "ÉTAPES", cx, 520, 58, 3, C.white, t, three + 0.1, 0, 350); cascade(c, e2 ?? "STAGES", cx, 566, 30, 3, "#FFC63D", t, three + 0.2, 0, 350); const b = t - one; if (b > 0) { const p = spring(b, 16, 0.5); c.save(); c.translate(cx, 690); c.rotate(-0.04); c.scale(p, p); font(c, 74, 900, 116); const w = c.measureText(e3 ?? "EN 1 JOUR").width; const f = Math.min(1, 330 / w); c.scale(f, f); shadow(c, "rgba(3,8,18,0.5)", 20, 8); c.fillStyle = C.orange; rr(c, -w / 2 - 22, -68, w + 44, 92, 14); c.fill(); flat(c); c.textAlign = "center"; c.fillStyle = C.white; c.fillText(e3 ?? "EN 1 JOUR", 0, 4); c.restore(); cascade(c, e4 ?? "IN ONE DAY", cx, 762, 30, 3, "#FFC63D", t, one + 0.12, 0, 350); } c.restore(); }
    const b = t - sum; if (b > 0) { const up = easeInOut((t - twice + 0.5) / 0.4), v = total * easeOutExpo(b / 0.8), p = spring(b, 15, 0.55); c.save(); c.globalAlpha *= seen; c.translate(cx, lerp(500, 262, up)); c.scale(p * lerp(1, 0.86, up), p * lerp(1, 0.86, up)); font(c, 186, 900, 112); c.textAlign = "center"; c.textBaseline = "alphabetic"; const w = c.measureText(km(total)).width, f = Math.min(1, 350 / w); c.scale(f, f); block(c, km(v), 0, 0, 186, 22); font(c, 76, 900, 116); c.fillStyle = "#FF9A4C"; c.fillText("KM", 0, 92); c.restore(); } }
  // ---- his window: the picture, smaller, never cut under his eyes
  const ow = 580, oh = 720, sx = 0, sw = VW, sh = (VW * oh) / ow, sy = clamp((m.at?.[1] ?? 0.5) * VH - sh / 2, 0, VH - sh), q = 1 - k, dx = lerp(60, 0, q), dy = lerp(132, 0, q), dw = lerp(ow, VW, q), dh = lerp(oh, VH, q), cy = lerp(sy, 0, q), ch = lerp(sh, VH, q);
  c.save(); shadow(c, "rgba(0,0,0,0.55)", 50 * k, 22 * k); rr(c, dx - 8 * k, dy - 8 * k, dw + 16 * k, dh + 16 * k, 46 * k); c.fillStyle = "#FFFFFF"; c.fill(); flat(c); rr(c, dx, dy, dw, dh, 40 * k); c.clip(); c.drawImage(src, sx * U, cy * U, sw * U, ch * U, dx, dy, dw, dh); c.restore();
  void spread;
}

export function drawMotion7(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  if (!(KINDS7 as readonly string[]).includes(m.kind)) return false;
  const VH = H / u; units(u, VH); c.save(); c.scale(u, u);
  switch (m.kind) {
    case "scan": scan(c, VH, u, m, t, len); break; case "radio": radio(c, m, VH, t, len); break; case "passerelle": passerelle(c, m, VH, t, len); break; case "ponts": ponts(c, m, VH, t, len); break;
    case "vertige": vertige(c, VH, u, m, t, len); break; case "eiffel": eiffel(c, VH, u, m, t, len); break; case "combat": combat(c, VH, u, m, t, len); break; case "plan": plan(c, VH, u, m, t, len); break;
  }
  c.restore(); return true;
}
