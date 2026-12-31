// Day 8's scenes (31 December 2026): three huts in one day, lost, a river for a path, Christmas Eve.
//  - palettes: the day's title on a split-flap board hung in the sky, he walks in front of it (MotionLayer.mask)
//  - compteur: a car's trip meter that hesitates with him, then stops on the real number
//  - biome: a game's "new biome", the block of ground turning in 3D (toys8.ts)
//  - carnet: the card of the day's huts, one rubber stamp each time he reaches one
//  - boussole: a compass gone mad until he finds the path (toys8.ts)
//  - recharge: a battery that fills with the river's water
//  - choix: a game's dialogue box, the cursor hesitates, then chooses
//  - equilibre: the balance gauge of a skateboard game, over the slippery stones
//  - grandit: his own mountain that grows, one range behind the other
//  - guirlande: a string of lights hung across the picture
//  - etoiles: a picture with black bars gets its sky back, the day's profile is a constellation in it

import type { MotionLayer } from "../types";
import { C, clamp, lerp, easeOut, easeOutExpo, easeIn, easeInOut, spring, ring, hash, exitOf, mark, parts, font, shadow, flat, rr, tri, cascade, block, burst, units, track as spread } from "./motion3";
import { biome as ground, compass } from "./toy3d";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];
const VW = 1080;
export const KINDS8 = ["palettes", "compteur", "biome", "carnet", "boussole", "recharge", "choix", "equilibre", "grandit", "guirlande", "etoiles"] as const;
/** these need the bare picture: they are drawn before the others */
export const first8 = (m: MotionLayer) => m.kind === "grandit" || m.kind === "etoiles" || m.kind === "palettes";

const canvases: (HTMLCanvasElement | undefined)[] = [];
/** a canvas kept from one picture to the next, at least this big */
function sheet(i: number, w: number, h: number): [HTMLCanvasElement, Ctx] | null {
  if (typeof document === "undefined") return null; const k = (canvases[i] ??= document.createElement("canvas")); if (k.width !== w || k.height !== h) { k.width = w; k.height = h; } const g = k.getContext("2d", { willReadFrequently: i > 0 }); return g ? [k, g] : null;
}
/** the whole picture as it is now */
function whole(c: Ctx, U: number, VH: number): HTMLCanvasElement | null { const W = Math.round(VW * U), H = Math.round(VH * U), s = sheet(0, W, H); if (!s) return null; s[1].globalCompositeOperation = "copy"; s[1].drawImage(c.canvas, 0, 0, W, H, 0, 0, W, H); return s[0]; }
/** nothing is drawn over who walks in front */
export function behind(c: Ctx, m: MotionLayer, t: number, VH: number) {
  const q = m.mask?.[Math.min(m.mask.length - 1, Math.max(0, Math.floor(t * 30 + 0.01)))]; if (!q || q.length < 8) return;
  const n = q.length / 2; c.beginPath(); c.rect(-20, -20, VW + 40, VH + 40); for (let i = 0; i <= n; i++) { const a = i % n, b = (i + 1) % n, x = (q[a * 2] + q[b * 2]) / 2, y = (q[a * 2 + 1] + q[b * 2 + 1]) / 2; if (i) c.quadraticCurveTo(q[a * 2], q[a * 2 + 1], x, y); else c.moveTo(x, y); } c.closePath(); c.clip("evenodd");
}

// ------------------------------------------------------------------ palettes
/** one flap: `a` gives way to `b`, k 0..1 */
function flap(c: Ctx, a: string, b: string, k: number, x: number, y: number, w: number, h: number, px: number, col = "#F6F9FF") {
  const r = h * 0.075, half = (s: string, top: boolean, sy: number, shade: number) => {
    if (sy <= 0.01) return; c.save(); c.translate(x, y + h / 2); c.scale(1, sy); c.beginPath(); if (top) c.rect(0, -h / 2, w, h / 2 - h * 0.006); else c.rect(0, h * 0.006, w, h / 2); c.clip();
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#323A49"); g.addColorStop(0.49, "#20262F"); g.addColorStop(0.51, "#2B323E"); g.addColorStop(1, "#171B22"); c.fillStyle = g; rr(c, 0, -h / 2, w, h, r); c.fill();
    if (s.trim()) { font(c, px, 900, 96); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = col; c.fillText(s, w / 2, px * 0.352); }
    if (shade > 0) { c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(0, -h / 2, w, h); } c.restore();
  };
  half(b, true, 1, 0); half(a, false, 1, 0);
  if (k < 0.5) half(a, true, Math.cos(k * Math.PI), k * 0.9); else half(b, false, Math.sin((k - 0.5) * Math.PI), (1 - k) * 0.7);
  if (k >= 1) half(b, false, 1, 0);
  c.fillStyle = "rgba(0,0,0,0.6)"; c.fillRect(x, y + h / 2 - h * 0.009, w, h * 0.018); c.fillStyle = "#0C0F14"; for (const q of [0, w - w * 0.035]) c.fillRect(x + q, y + h / 2 - h * 0.05, w * 0.035, h * 0.1);
}
const WHEEL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function palettes(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, big = [...(m.items?.[0] ?? "JOUR 8").toUpperCase()], small = [...(m.text ?? "").toUpperCase()], W = 968 * S, H = 398 * S, out = easeIn(exitOf(t, len, 0.34)), Y = m.y * VH, a = 0.02 * ring(t + 0.05, 5.5, 1.6) + 0.006 * Math.sin(t * 2.2);
  c.save(); behind(c, m, t, VH); c.translate(540, -60); c.rotate(a); c.translate(0, 60 - out * (Y + H));
  // it hangs from two chains
  for (const x of [-W * 0.4, W * 0.4]) for (let i = 0; i < 9; i++) { const y = Y - H / 2 - 12 - i * 26; if (y < -80) break; c.strokeStyle = i % 2 ? "#AEB8C8" : "#7C8798"; c.lineWidth = 5; c.beginPath(); if (i % 2) c.ellipse(x, y, 7, 15, 0, 0, 7); else { c.moveTo(x, y - 14); c.lineTo(x, y + 14); } c.stroke(); }
  c.translate(0, Y); shadow(c, "rgba(3,7,16,0.6)", 50, 22); rr(c, -W / 2, -H / 2, W, H, 30 * S); let g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#3B4454"); g.addColorStop(0.08, "#1C222C"); g.addColorStop(1, "#0D1117"); c.fillStyle = g; c.fill(); flat(c); c.strokeStyle = "rgba(255,255,255,0.2)"; c.lineWidth = 3; c.stroke();
  // the strip above: a station's board
  const [d1, d2] = parts(m.items?.[1] ?? "DÉPARTS|DEPARTURES"); c.save(); c.translate(-W / 2 + 62 * S, -H / 2 + 50 * S); tri(c, 40 * S); c.fillStyle = C.orange; c.fill(); c.restore(); font(c, 32 * S, 850, 116); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFC63D"; c.fillText(d1, -W / 2 + 98 * S, -H / 2 + 60 * S); const w1 = c.measureText(d1).width; font(c, 26 * S, 650, 108); c.fillStyle = "rgba(220,230,245,0.75)"; if (d2) c.fillText(d2, -W / 2 + 98 * S + w1 + 18 * S, -H / 2 + 60 * S); if (m.sub) { c.textAlign = "right"; font(c, 32 * S, 850, 116); c.fillStyle = "#FFFFFF"; c.fillText(m.sub.toUpperCase(), W / 2 - 40 * S, -H / 2 + 60 * S); }
  // the day: there from the first picture, each flap turned once more
  const n = big.length, gap = 10 * S, cw = (W - 72 * S - gap * (n - 1)) / n, ch = 190 * S, y1 = -H / 2 + 82 * S; big.forEach((k, i) => { const q = clamp((t - 0.32 - i * 0.055) / 0.2); flap(c, k, k, q <= 0 || q >= 1 ? 1 : q, -W / 2 + 36 * S + i * (cw + gap), y1, cw, ch, 176 * S, i === n - 1 ? "#FF8A3A" : "#F6F9FF"); });
  // the small line: three turns before the right letter
  const N = small.length, g2 = 4 * S, sw = (W - 72 * S - g2 * (N - 1)) / Math.max(1, N), y2 = y1 + ch + 16 * S, hh = 78 * S; small.forEach((k, i) => { const u = (t - 0.06 - i * 0.018) / 0.085, TURN = 3, j = Math.floor(u), pick = (q: number) => (q >= TURN ? k : q < 0 ? " " : k === " " && q > 1 ? " " : WHEEL[Math.floor(hash(i, q + 2) * WHEEL.length)]); flap(c, pick(j - 1), pick(j), u < 0 || j > TURN ? 1 : u - j, -W / 2 + 36 * S + i * (sw + g2), y2, sw, hh, Math.min(60 * S, sw * 1.24), "#FFD98A"); });
  c.restore();
}

// ------------------------------------------------------------------ compteur
function compteur(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, a = m.from ?? 10, b = a + 1, end = m.to ?? 10.6, T1 = mark(m, 0, 1), T2 = mark(m, 1, 2), T3 = mark(m, 2, 3), out = easeIn(exitOf(t, len, 0.26)), inn = spring(t, 12, 0.62), H = 232 * S, one = 156 * S, W = one * 3 + 330 * S;
  // what it shows: up to ten, up to eleven, back and forth while he doesn't know, then the truth
  const doubt = t > T2 + 0.25 ? 0.5 * Math.sin((t - T2 - 0.25) * 9.5) * Math.min(1, (t - T2 - 0.25) * 3) : 0, v0 = t < T1 ? lerp(a - 3.4, a, easeInOut(t / Math.max(0.2, T1))) : t < T2 ? lerp(a, b, easeInOut((t - T2 + 0.4) / 0.4)) : b - 0.5 * clamp((t - T2 - 0.25) * 3) + doubt, k = easeOutExpo((t - T3) / 0.5), v = t < T3 ? v0 : lerp(v0, end, k), hit = t - T3 - 0.16, x0 = -W / 2;
  c.save(); c.translate(m.x * VW, m.y * VH + (1 - inn) * 640 + out * 700); c.rotate(-0.02 + 0.03 * ring(hit, 24, 7)); const z = 1 + 0.07 * ring(hit, 17, 5); c.scale(z, z);
  shadow(c, "rgba(3,7,16,0.6)", 46, 20); rr(c, x0 - 22 * S, -H / 2 - 22 * S, W + 44 * S, H + 44 * S, 44 * S); let g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#E9EEF5"); g.addColorStop(0.5, "#98A4B6"); g.addColorStop(1, "#D5DCE6"); c.fillStyle = g; c.fill(); flat(c); rr(c, x0 - 8 * S, -H / 2 - 8 * S, W + 16 * S, H + 16 * S, 32 * S); c.fillStyle = "#0B0E13"; c.fill();
  /** a drum: its digits go round */
  const drum = (x: number, pos: number, last: boolean) => { c.save(); rr(c, x, -H / 2 + 4 * S, one - 10 * S, H - 8 * S, 12 * S); c.clip(); g = c.createLinearGradient(0, -H / 2, 0, H / 2); (last ? ["#5E1E02", "#FF6B12", "#FF7F2E", "#5E1E02"] : ["#0A0D12", "#2B323E", "#343C4A", "#0A0D12"]).forEach((q, i) => g.addColorStop([0, 0.42, 0.58, 1][i], q)); c.fillStyle = g; c.fillRect(x, -H / 2, one, H); font(c, 178 * S, 900, 92); c.textAlign = "center"; c.textBaseline = "alphabetic"; for (let d = -2; d <= 2; d++) { const q = Math.floor(pos) + d, f = q - pos, an = f * 1.02; if (Math.abs(an) > 1.45) continue; c.save(); c.translate(x + (one - 10 * S) / 2, Math.sin(an) * H * 0.62); c.scale(1, Math.cos(an)); c.globalAlpha *= 0.25 + 0.75 * Math.cos(an); c.fillStyle = "#FFFFFF"; c.fillText(String(((q % 10) + 10) % 10), 0, 62 * S); c.restore(); } g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "rgba(0,0,0,0.75)"); g.addColorStop(0.3, "rgba(0,0,0,0)"); g.addColorStop(0.7, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.75)"); c.fillStyle = g; c.fillRect(x, -H / 2, one, H); c.restore(); };
  const carry = (p: number, unit: number) => { const q = p / unit, f = q - Math.floor(q), last = 1 - 1 / 10; return Math.floor(q) + (f > last ? (f - last) * 10 : 0); }; const X = x0 + 16 * S; drum(X, carry(v, 10), false); drum(X + one, carry(v, 1), false); drum(X + one * 2 + 34 * S, v * 10, true);
  c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(X + one * 2 + 12 * S, 58 * S, 14 * S, 0, 7); c.fill(); c.beginPath(); c.moveTo(X + one * 2 + 26 * S, 58 * S); c.quadraticCurveTo(X + one * 2 + 25 * S, 86 * S, X + one * 2 - 2 * S, 96 * S); c.lineTo(X + one * 2 + 6 * S, 66 * S); c.closePath(); c.fill(); font(c, 108 * S, 900, 112); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFFFFF"; c.fillText("km", X + one * 3 + 48 * S, 62 * S);
  // the window's glass
  g = c.createLinearGradient(0, -H / 2, 0, 0); g.addColorStop(0, "rgba(255,255,255,0.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; rr(c, x0 - 8 * S, -H / 2 - 8 * S, W + 16 * S, H * 0.42, 32 * S); c.fill();
  if (m.text) { const q = t - T3; if (q > 0) cascade(c, m.text.toUpperCase(), 0, H / 2 + 78 * S, 38 * S, 5 * S, "#FFC63D", t, T3 + 0.1, 0, 900); }
  if (hit > 0) burst(c, X + one * 2.6, 0, hit, 14, 3, { v: 820, g: 900, life: 0.55, size: 8, colors: ["#FFFFFF", "#FF8A3A", "#FFC63D"], streak: true });
  c.restore();
}

// ------------------------------------------------------------------ biome
function biome(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, W = 948 * S, H = 250 * S, inn = easeOutExpo(t / 0.55), out = easeIn(exitOf(t, len, 0.28)), x = 540 + (1 - inn) * 1100 + out * 1150, y = m.y * VH, [k1, k2] = parts(m.items?.[0] ?? "NOUVEAU BIOME|NEW BIOME"), [n1, n2] = parts(m.text ?? ""), [l1, l2] = parts(m.sub ?? "");
  c.save(); c.translate(x, y); shadow(c, "rgba(3,7,16,0.55)", 44, 18); rr(c, -W / 2, -H / 2, W, H, 20 * S); let g = c.createLinearGradient(-W / 2, 0, W / 2, 0); g.addColorStop(0, "#2B1A12"); g.addColorStop(0.5, "#1A1613"); g.addColorStop(1, "#12141A"); c.fillStyle = g; c.fill(); flat(c); c.lineWidth = 6 * S; c.strokeStyle = "#FFC63D"; c.stroke(); c.lineWidth = 2; c.strokeStyle = "rgba(255,255,255,0.35)"; rr(c, -W / 2 + 9 * S, -H / 2 + 9 * S, W - 18 * S, H - 18 * S, 14 * S); c.stroke();
  // a glint runs over the frame
  { const q = clamp((t - 0.5) / 0.7); if (q > 0 && q < 1) { c.save(); rr(c, -W / 2, -H / 2, W, H, 20 * S); c.clip(); const gx = lerp(-W * 0.7, W * 0.7, q); g = c.createLinearGradient(gx - 90, -30, gx + 90, 30); g.addColorStop(0, "rgba(255,220,140,0)"); g.addColorStop(0.5, "rgba(255,226,160,0.4)"); g.addColorStop(1, "rgba(255,220,140,0)"); c.fillStyle = g; c.fillRect(-W / 2, -H / 2, W, H); c.restore(); } }
  // the block of ground, too big for its frame
  const D = 396 * S, px = Math.round(D * U), at = ground({ t }, px, px); if (at) { shadow(c, "rgba(0,0,0,0.5)", 26, 14); c.drawImage(at, 0, 0, px, px, -W / 2 + 156 * S - D / 2, -D / 2 - 26 * S, D, D); flat(c); }
  const X = -W / 2 + 372 * S, room = W / 2 - 34 * S - X, line = (s: string, yy: number, size: number, col: string, t0: number, wd = 900, wi = 112, gap = 0) => { if (!s) return 0; font(c, size, wd, wi); const w = spread(c, s, 0, 0, gap, false), f = Math.min(1, room / w), q = easeOut((t - t0) / 0.3); if (q <= 0) return w * f; c.save(); c.globalAlpha *= q; c.translate(X + (1 - q) * 40, yy); c.scale(f, f); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = col; spread(c, s, 0, 0, gap); c.restore(); return w * f; };
  const w = line(k1, -60 * S, 32 * S, "#FFC63D", 0.35, 850, 114, 2); if (k2) { font(c, 26 * S, 650, 106); c.save(); c.globalAlpha *= easeOut((t - 0.42) / 0.3); c.fillStyle = "rgba(255,240,210,0.75)"; c.textAlign = "left"; c.fillText(k2, X + w + 16 * S, -60 * S); c.restore(); }
  line(n1, 8 * S, 62 * S, "#FFFFFF", 0.5); const lw = line(l1, 58 * S, 32 * S, "#FFB27A", 0.75, 750, 106); void lw; line([n2, l2].filter(Boolean).join(". "), 96 * S, 25 * S, "rgba(230,236,246,0.82)", 0.9, 600, 102);
  c.restore();
}

// ------------------------------------------------------------------ carnet
/** letters round a circle, from the angle `mid` outwards */
function round(c: Ctx, s: string, r: number, mid: number, gap: number, under = false) {
  const ch = [...s], w = ch.map((k) => c.measureText(k).width + gap), sum = w.reduce((a, b) => a + b, 0) - gap; let a = mid - ((under ? -1 : 1) * sum) / 2 / r;
  c.textAlign = "center"; c.textBaseline = "alphabetic"; ch.forEach((k, i) => { const q = a + ((under ? -1 : 1) * (w[i] - gap)) / 2 / r; c.save(); c.rotate(q); c.translate(0, under ? r : -r); if (under) c.translate(0, 0); c.fillText(k, 0, 0); c.restore(); a += ((under ? -1 : 1) * w[i]) / r; });
}
/** the ink of one stamp: a hut in a double ring, the name round it */
function stamp(c: Ctx, r: number, name: string, date: string, seed: number, col: string) {
  c.save(); c.strokeStyle = c.fillStyle = col; c.lineWidth = r * 0.055; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.lineWidth = r * 0.025; c.beginPath(); c.arc(0, 0, r * 0.68, 0, 7); c.stroke();
  let px = r * 0.235; font(c, px, 900, 112); const w = [...name].reduce((a, k) => a + c.measureText(k).width + r * 0.02, 0), most = r * 0.76 * 3.9; if (w > most) px *= most / w; font(c, px, 900, 112); round(c, name, r * 0.765, 0, r * 0.02); font(c, r * 0.165, 850, 108); round(c, date, r * 0.895, 0, r * 0.015, true);
  // the hut, its door, its chimney
  c.beginPath(); c.moveTo(-r * 0.47, -r * 0.02); c.lineTo(0, -r * 0.4); c.lineTo(r * 0.47, -r * 0.02); c.lineTo(r * 0.36, -r * 0.02); c.lineTo(r * 0.36, r * 0.36); c.lineTo(-r * 0.36, r * 0.36); c.lineTo(-r * 0.36, -r * 0.02); c.closePath(); c.fill(); c.fillRect(r * 0.17, -r * 0.42, r * 0.11, r * 0.24);
  c.globalCompositeOperation = "destination-out"; c.fillRect(-r * 0.09, r * 0.09, r * 0.18, r * 0.28); c.fillRect(-r * 0.27, r * 0.08, r * 0.12, r * 0.12); c.fillRect(r * 0.15, r * 0.08, r * 0.12, r * 0.12);
  // worn rubber: a few holes in the ink
  for (let i = 0; i < 70; i++) { const a = hash(i, seed) * 6.283, q = Math.sqrt(hash(i, seed + 1)) * r * 1.03; c.globalAlpha = 0.35 + 0.6 * hash(i, seed + 2); c.beginPath(); c.arc(Math.cos(a) * q, Math.sin(a) * q, r * (0.008 + 0.028 * hash(i, seed + 3)), 0, 7); c.fill(); }
  c.restore();
}
function carnet(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, names = (m.items ?? []).slice(0, 3), n = names.length, now = Math.round(m.to ?? 1), hitAt = mark(m, 0, 0.6), hit = t - hitAt, inn = spring(t, 11, 0.66), out = easeIn(exitOf(t, len, 0.28)), W = 960 * S, H = 356 * S, [t1, t2] = parts(m.text ?? ""), shake = 1 + (now === n ? 0.5 : 0);
  c.save(); c.translate(m.x * VW, m.y * VH + (1 - inn) * 720 + out * 760 + 13 * shake * ring(hit, 48, 11)); c.rotate(-0.022 + (1 - inn) * 0.1 + 0.018 * shake * ring(hit, 40, 9));
  // the card: old paper, a hole for its string
  shadow(c, "rgba(3,7,16,0.55)", 46, 20); rr(c, -W / 2, -H / 2, W, H, 26 * S); let g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#FBF4E2"); g.addColorStop(1, "#EADDBF"); c.fillStyle = g; c.fill(); flat(c); c.save(); rr(c, -W / 2, -H / 2, W, H, 26 * S); c.clip(); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(130,96,44,${0.05 + 0.07 * hash(i, 4)})`; c.fillRect((hash(i, 1) - 0.5) * W, (hash(i, 2) - 0.5) * H, 3 + 46 * hash(i, 3), 2); } c.fillStyle = C.orange; c.fillRect(-W / 2, -H / 2, W, 60 * S); c.restore();
  font(c, 34 * S, 900, 114); c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = "#FFFFFF"; c.fillText(t1, -W / 2 + 34 * S, -H / 2 + 43 * S); const tw = c.measureText(t1).width; font(c, 26 * S, 650, 104); c.fillStyle = "rgba(255,255,255,0.86)"; if (t2) c.fillText(t2, -W / 2 + 34 * S + tw + 16 * S, -H / 2 + 42 * S); font(c, 38 * S, 900, 114); c.textAlign = "right"; c.fillStyle = "#FFFFFF"; c.fillText(`${hit > 0 ? now : now - 1}/${n}`, W / 2 - 34 * S, -H / 2 + 44 * S);
  const r = 122 * S, y0 = 32 * S;
  names.forEach((s, i) => {
    const x = (i - (n - 1) / 2) * 304 * S, [name, date = ""] = parts(s); c.save(); c.translate(x, y0);
    // where the stamp goes
    c.strokeStyle = "rgba(110,84,44,0.4)"; c.lineWidth = 4 * S; c.setLineDash([12 * S, 11 * S]); c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.setLineDash([]); font(c, 92 * S, 900, 110); c.textAlign = "center"; c.fillStyle = "rgba(110,84,44,0.22)"; if (i >= now || (i === now - 1 && hit <= 0)) c.fillText(String(i + 1), 0, 33 * S);
    if (i < now - 1 || (i === now - 1 && hit > 0)) { const R = Math.ceil(r * 1.12 * U), k = sheet(3 + i, R * 2, R * 2); if (k) { const [kc, kg] = k; kg.setTransform(1, 0, 0, 1, 0, 0); kg.clearRect(0, 0, R * 2, R * 2); kg.setTransform(U, 0, 0, U, R, R); stamp(kg, r * 0.98, name, date, 11 + i * 7, i === 2 ? "#D8480A" : i ? "#2A5FA8" : "#1E7A55"); c.save(); c.rotate([-0.2, 0.14, -0.1][i]); c.globalCompositeOperation = "multiply"; c.globalAlpha *= 0.94; c.drawImage(kc, -R / U, -R / U, (R * 2) / U, (R * 2) / U); c.restore(); } }
    c.restore();
  });
  // the stamp itself: down hard, then away
  { const x = (now - 1 - (n - 1) / 2) * 304 * S, down = clamp((t - hitAt + 0.2) / 0.2), up = easeInOut((hit - 0.13) / 0.34); if (t > hitAt - 0.5 && up < 1) { const lift = (1 - down * down) * 330 * S + up * 620 * S, ap = easeOut((t - hitAt + 0.5) / 0.2); c.save(); c.globalAlpha *= ap * (1 - clamp(up * 1.3 - 0.3)); c.translate(x + up * 180 * S, y0 - lift); c.rotate(0.1 + up * 0.5 - (1 - down) * 0.16); shadow(c, "rgba(3,7,16,0.45)", 30, 24); g = c.createLinearGradient(-120 * S, 0, 120 * S, 0); g.addColorStop(0, "#3A1C0B"); g.addColorStop(0.35, "#A65A26"); g.addColorStop(0.6, "#7C3E17"); g.addColorStop(1, "#2C1407"); c.fillStyle = g; c.beginPath(); c.roundRect(-126 * S, -58 * S, 252 * S, 74 * S, 18 * S); c.fill(); flat(c); c.beginPath(); c.moveTo(-60 * S, -56 * S); c.bezierCurveTo(-30 * S, -120 * S, -26 * S, -150 * S, -34 * S, -196 * S); c.bezierCurveTo(-92 * S, -250 * S, -52 * S, -330 * S, 0, -330 * S); c.bezierCurveTo(52 * S, -330 * S, 92 * S, -250 * S, 34 * S, -196 * S); c.bezierCurveTo(26 * S, -150 * S, 30 * S, -120 * S, 60 * S, -56 * S); c.closePath(); c.fillStyle = g; c.fill(); c.fillStyle = "rgba(255,226,190,0.4)"; c.beginPath(); c.ellipse(-22 * S, -268 * S, 13 * S, 34 * S, 0.35, 0, 7); c.fill(); c.fillStyle = "#14171E"; c.fillRect(-120 * S, 14 * S, 240 * S, 12 * S); c.restore(); } if (hit > 0) burst(c, x, y0, hit, now === n ? 34 : 14, 8 + now, { v: now === n ? 1500 : 800, g: 1300, life: now === n ? 0.95 : 0.5, size: now === n ? 15 : 8, colors: now === n ? ["#FF6B12", "#FFC63D", "#FFFFFF", "#1E9E6A"] : ["#C9B07A", "#FFFFFF"], streak: now !== n }); }
  c.restore();
}

// ------------------------------------------------------------------ boussole
function boussole(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, D = 460 * S, px = Math.round(D * U), F = mark(m, 0, len - 1), f = t - F, out = easeIn(exitOf(t, len, 0.28));
  // it turns one way, stops, turns the other: nothing it says is true. Then the north, a last swing, still
  const mad = 5.4 * t + 2.6 * Math.sin(t * 1.55) + 1.5 * Math.sin(t * 3.7 + 1), at0 = 5.4 * F + 2.6 * Math.sin(F * 1.55) + 1.5 * Math.sin(F * 3.7 + 1), home = Math.round(at0 / (Math.PI * 2)) * Math.PI * 2, needle = f <= 0 ? mad : home + (at0 - home) * Math.exp(-7 * f) * Math.cos(11 * f), found = clamp(f / 0.25), k = compass({ t, needle, found }, px, px); if (!k) return;
  const z = 1 + 0.1 * ring(f, 15, 5), x = m.x * VW, y = m.y * VH + out * 620; c.save(); c.translate(x, y);
  if (f > 0) for (let i = 0; i < 2; i++) { const q = clamp(f / 0.7 - i * 0.18); if (q <= 0 || q >= 1) continue; c.strokeStyle = `rgba(88,240,122,${0.9 * (1 - q)})`; c.lineWidth = 12 * (1 - q) + 2; c.beginPath(); c.ellipse(0, 0, D * (0.36 + 0.4 * easeOut(q)), D * (0.31 + 0.35 * easeOut(q)), 0, 0, 7); c.stroke(); }
  c.scale(z, z); shadow(c, "rgba(3,7,16,0.6)", 36, 22); c.drawImage(k, 0, 0, px, px, -D / 2, -D / 2, D, D); flat(c); c.restore();
}

// ------------------------------------------------------------------ recharge
function recharge(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, W = 236 * S, H = 400 * S, T0 = mark(m, 0, 0.5), T1 = mark(m, 1, len - 0.8), from = m.from ?? 3, v = from + (100 - from) * easeInOut((t - T0) / Math.max(0.3, T1 - T0)), inn = spring(t, 12, 0.58), out = easeIn(exitOf(t, len, 0.26)), low = v < 22, full = t - T1, x = m.x * VW, y = m.y * VH, z = 1 + 0.08 * ring(full, 16, 5);
  c.save(); c.translate(x, y - (1 - inn) * 700 - out * 760); c.rotate(-0.05 + 0.03 * Math.sin(t * 2)); c.scale(z, z);
  // its cap, its glass
  shadow(c, "rgba(3,7,16,0.5)", 34, 14); rr(c, -54 * S, -H / 2 - 40 * S, 108 * S, 60 * S, 16 * S); c.fillStyle = "#F4F8FC"; c.fill(); rr(c, -W / 2, -H / 2, W, H, 46 * S); c.fillStyle = "rgba(8,18,32,0.72)"; c.fill(); flat(c); c.save(); rr(c, -W / 2 + 15 * S, -H / 2 + 15 * S, W - 30 * S, H - 30 * S, 34 * S); c.clip();
  const h = H - 30 * S, top = H / 2 - 15 * S - (h * v) / 100, wave = (ph: number, amp: number) => { c.beginPath(); c.moveTo(-W / 2, H / 2); for (let i = 0; i <= 26; i++) { const q = -W / 2 + (W * i) / 26; c.lineTo(q, top + amp * S * (Math.sin(q * 0.032 / S + t * 5.2 + ph) + 0.5 * Math.sin(q * 0.06 / S - t * 7 + ph))); } c.lineTo(W / 2, H / 2); c.closePath(); };
  const rise = clamp((t - T0) / 0.3) * (1 - clamp(full / 0.8)); if (low && t < T0 + 0.5) { c.fillStyle = `rgba(255,60,40,${0.75 + 0.25 * Math.sin(t * 14)})`; c.fillRect(-W / 2, H / 2 - 15 * S - Math.max(26 * S, (h * v) / 100), W, 200 * S); } else { wave(1.8, 9 + 10 * rise); c.fillStyle = "rgba(120,215,255,0.55)"; c.fill(); wave(0, 8 + 9 * rise); const g = c.createLinearGradient(0, top, 0, H / 2); g.addColorStop(0, "#7BE0FF"); g.addColorStop(0.25, "#2FA9F0"); g.addColorStop(1, "#0B5CC0"); c.fillStyle = g; c.fill(); for (let i = 0; i < 16; i++) { const q = (t * (0.5 + 0.6 * hash(i, 1)) + hash(i, 2)) % 1, by = lerp(H / 2, top, q); c.fillStyle = `rgba(255,255,255,${0.55 * (1 - q)})`; c.beginPath(); c.arc((hash(i, 3) - 0.5) * W * 0.8 + 8 * Math.sin(t * 6 + i), by, (4 + 8 * hash(i, 4)) * S, 0, 7); c.fill(); }
    // the river pours in
    if (rise > 0) { const g2 = c.createLinearGradient(-20, 0, 20, 0); g2.addColorStop(0, "rgba(150,230,255,0.9)"); g2.addColorStop(0.5, "rgba(255,255,255,0.95)"); g2.addColorStop(1, "rgba(90,190,250,0.9)"); c.fillStyle = g2; c.fillRect((-17 + 4 * Math.sin(t * 21)) * S * rise, -H / 2, 34 * S * rise, top + H / 2 + 12 * S); } }
  c.restore(); c.lineWidth = 13 * S; c.strokeStyle = "#F4F8FC"; rr(c, -W / 2 + 6 * S, -H / 2 + 6 * S, W - 12 * S, H - 12 * S, 42 * S); c.stroke(); c.lineWidth = 9 * S; c.lineCap = "round"; c.strokeStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.moveTo(-W / 2 + 42 * S, -H / 2 + 60 * S); c.lineTo(-W / 2 + 42 * S, H * 0.1); c.stroke();
  font(c, 84 * S, 900, 108); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.lineWidth = 12 * S; c.strokeStyle = "rgba(6,20,40,0.75)"; const s = `${Math.round(v)}%`; c.strokeText(s, 0, 30 * S); c.fillStyle = "#FFFFFF"; c.fillText(s, 0, 30 * S);
  if (full > 0) burst(c, 0, -H / 2, full, 22, 6, { v: 1000, g: 1700, life: 0.8, size: 11, colors: ["#FFFFFF", "#7BE0FF", "#2FA9F0"] });
  c.restore();
}

// ------------------------------------------------------------------ choix
function choix(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, L = m.items ?? [], T0 = mark(m, 0, 0.6), T1 = mark(m, 1, 1.4), T2 = mark(m, 2, 2.6), W = 900 * S, one = 104 * S, H = one * L.length + 58 * S, open = easeOutExpo(t / 0.35), out = easeIn(exitOf(t, len, 0.24)), done = t - T2, pick = Math.round(m.to ?? L.length - 1), [n1, n2] = parts(m.text ?? "");
  c.save(); c.translate(m.x * VW, m.y * VH); c.scale(1, open * (1 - out)); shadow(c, "rgba(3,7,16,0.55)", 44, 18); rr(c, -W / 2, -H / 2, W, H, 26 * S); const g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "rgba(20,38,82,0.96)"); g.addColorStop(1, "rgba(8,14,36,0.96)"); c.fillStyle = g; c.fill(); flat(c); c.lineWidth = 8 * S; c.strokeStyle = "#F6F9FF"; c.stroke(); c.lineWidth = 3 * S; c.strokeStyle = "rgba(246,249,255,0.5)"; rr(c, -W / 2 + 13 * S, -H / 2 + 13 * S, W - 26 * S, H - 26 * S, 16 * S); c.stroke();
  // where he is
  if (n1) { font(c, 34 * S, 900, 112); const w = c.measureText(n1).width; rr(c, -W / 2 + 40 * S, -H / 2 - 36 * S, w + 48 * S, 62 * S, 16 * S); c.fillStyle = C.orange; c.fill(); c.lineWidth = 6 * S; c.strokeStyle = "#F6F9FF"; c.stroke(); c.fillStyle = "#FFFFFF"; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(n1, -W / 2 + 64 * S, -H / 2 + 7 * S); void n2; }
  // the cursor hesitates: down, up, down
  const other = pick ? 0 : 1, pos = t < T1 ? other + (pick - other) * (t > T1 - 0.75 && t < T1 - 0.42 ? 1 : 0) : pick, yOf = (i: number) => -H / 2 + 29 * S + one * (i + 0.5);
  L.forEach((s, i) => {
    const [f, e] = parts(s), y = yOf(i), a = clamp((t - 0.2 - i * 0.12) / 0.2), win = i === pick && done > 0, blink = win && done < 0.55 ? Math.floor(done / 0.09) % 2 === 0 : false, k = win ? 1 + 0.05 * ring(done, 20, 6) : 1; if (a <= 0) return;
    c.save(); c.globalAlpha *= a * (done > 0 && i !== pick ? 1 - 0.72 * clamp(done / 0.25) : 1); if (win) { c.save(); rr(c, -W / 2 + 28 * S, y - one * 0.43, W - 56 * S, one * 0.86, 14 * S); c.fillStyle = blink ? "#FFFFFF" : C.orange; c.fill(); c.restore(); }
    c.translate(-W / 2 + 122 * S, y); c.scale(k, k); font(c, 54 * S, 900, 110); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = blink ? C.orange : "#FFFFFF"; c.fillText(f, 0, 19 * S); const w = c.measureText(f).width; if (e) { font(c, 30 * S, 600, 102); c.fillStyle = blink ? C.orange : "rgba(230,238,250,0.78)"; c.fillText(e, w + 22 * S, 17 * S); } c.restore();
  });
  if (t > T0 - 0.35) { c.save(); c.translate(-W / 2 + 76 * S + 7 * S * Math.sin(t * 9), yOf(pos)); c.rotate(Math.PI / 2); tri(c, 48 * S); c.fillStyle = done > 0 ? "#FFFFFF" : C.orange2; c.fill(); c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ equilibre
function equilibre(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, R = 372 * S, slip = mark(m, 0, 4), calm = mark(m, 1, 8), inn = spring(t, 12, 0.62), out = easeIn(exitOf(t, len, 0.26)), wob = Math.min(1, t / 1.2), still = easeInOut((t - calm) / 0.5), A = 0.98;
  // it swings more and more, nearly goes over when he slips, then he looks where he puts his feet
  const free = (0.34 + 0.2 * Math.sin(t * 0.9)) * Math.sin(t * 3.1) + 0.2 * Math.sin(t * 7.3 + 1), fall = 0.86 * Math.exp(-Math.pow((t - slip - 0.25) / 0.42, 2)), a = clamp(lerp(free * wob + fall, 0.03 * Math.sin(t * 3), still), -A, A), danger = clamp((Math.abs(a) - 0.5) / 0.35), near = clamp(1 - Math.abs(t - slip - 0.25) / 0.6);
  c.save(); c.translate(m.x * VW + 9 * near * Math.sin(t * 70), m.y * VH + (1 - inn) * 640 + out * 700);
  const arc = (r: number, w: number, a0: number, a1: number, col: string | CanvasGradient) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, a0 - Math.PI / 2, a1 - Math.PI / 2); c.stroke(); };
  c.lineCap = "round"; shadow(c, "rgba(3,7,16,0.6)", 30, 12); arc(R, 78 * S, -A - 0.06, A + 0.06, "#0C1322"); flat(c); arc(R, 66 * S, -A - 0.06, A + 0.06, "#F6F9FF"); c.lineCap = "butt";
  const Z: [number, number, string][] = [[-A, -0.62, "#F0341E"], [-0.62, -0.26, "#FFB21E"], [-0.26, 0.26, "#35D26B"], [0.26, 0.62, "#FFB21E"], [0.62, A, "#F0341E"]]; for (const [p, q, col] of Z) arc(R, 50 * S, p + 0.008, q - 0.008, col); c.save(); c.globalCompositeOperation = "source-over"; arc(R + 14 * S, 12 * S, -A, A, "rgba(255,255,255,0.35)"); c.restore();
  if (danger > 0) { c.globalAlpha = danger * (0.5 + 0.5 * Math.sin(t * 30)); arc(R, 50 * S, a > 0 ? 0.62 : -A, a > 0 ? A : -0.62, "#FFFFFF"); c.globalAlpha = 1 - 0; }
  // the needle, he on top of it with his sticks
  c.save(); c.rotate(a); shadow(c, "rgba(3,7,16,0.5)", 14, 6); c.fillStyle = "#F6F9FF"; c.beginPath(); c.moveTo(-13 * S, 0); c.lineTo(0, -R + 30 * S); c.lineTo(13 * S, 0); c.closePath(); c.fill(); c.translate(0, -R); c.rotate(-a * 0.25); tri(c, 74 * S); c.fillStyle = still > 0.5 ? "#35D26B" : C.orange; c.fill(); flat(c); c.lineWidth = 6 * S; c.strokeStyle = "#FFFFFF"; c.stroke(); c.restore();
  shadow(c, "rgba(3,7,16,0.5)", 14, 6); c.fillStyle = "#0C1322"; c.beginPath(); c.arc(0, 0, 40 * S, 0, 7); c.fill(); flat(c); c.lineWidth = 8 * S; c.strokeStyle = "#F6F9FF"; c.stroke();
  // him, leaning the other way
  c.save(); c.translate(0, -34 * S); c.rotate(-a * 0.75); c.strokeStyle = "#0C1322"; for (const [w, col] of [[30 * S, "rgba(8,14,28,0.9)"], [17 * S, "#FFFFFF"]] as [number, string][]) { c.lineWidth = w; c.strokeStyle = c.fillStyle = col; c.lineCap = c.lineJoin = "round"; const st = 16 * Math.sin(t * 6) * (1 - still); c.beginPath(); c.moveTo((-22 - st) * S, 0); c.lineTo(0, -58 * S); c.lineTo((22 + st) * S, 0); c.moveTo(0, -58 * S); c.lineTo(0, -128 * S); c.moveTo(0, -116 * S); c.lineTo((-66 - 10 * a) * S, (-96 - 60 * a) * S); c.moveTo(0, -116 * S); c.lineTo((66 - 10 * a) * S, (-96 + 60 * a) * S); c.stroke(); c.beginPath(); c.arc(0, -160 * S, (w > 20 * S ? 27 : 20) * S, 0, 7); c.fill(); } c.restore();
  const [e1, e2] = parts(m.text ?? ""), [k1, k2] = parts(m.sub ?? ""), ok = t > calm + 0.25; font(c, 44 * S, 900, 114); if (e1) { cascade(c, ok ? k1 : e1, 0, 96 * S, 46 * S, 4 * S, ok ? "#58F07A" : "#FFFFFF", ok ? t : 9, ok ? calm + 0.25 : 0); cascade(c, ok ? k2 : e2, 0, 136 * S, 28 * S, 3 * S, "#FFC63D", ok ? t : 9, ok ? calm + 0.35 : 0); }
  c.restore();
}

// ------------------------------------------------------------------ grandit
function grandit(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return; const out = easeIn(exitOf(t, len, 0.22)), W = 432, top = 0, base = (m.at?.[1] ?? 0.5) * VH, H = Math.round((W * base) / VW), a = sheet(1, W, H), b = sheet(2, W, H); if (!a || !b) return; const [ac, ag] = a, [bc, bg] = b;
  // the sky is the only blue thing up there: new mountains go in it, behind the trees
  ag.globalCompositeOperation = "copy"; ag.drawImage(src, 0, top, src.width, Math.round(base * U), 0, 0, W, H); const px = ag.getImageData(0, 0, W, H), d = px.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], q = d[i + 2]; d[i + 3] = 255 * clamp((q - Math.max(r * 1.02, g * 0.9) - 6) / 24); } ag.putImageData(px, 0, 0);
  const n = m.marks?.length ?? 3; c.save(); let jump = 0; for (let i = 0; i < n; i++) jump += 12 * ring(t - mark(m, i, 1) - 0.1, 46, 9);
  bg.globalCompositeOperation = "source-over"; bg.clearRect(0, 0, W, H); const k = W / VW, ridge = (m.at?.[0] ?? 0.45) * VH, cut = (base - ridge) * k;
  for (let i = n - 1; i >= 0; i--) {
    const q = t - mark(m, i, 1), rise = q <= 0 ? 0 : (1 - Math.exp(-6 * q) * Math.cos(9 * q)) * (1 - out); if (rise <= 0.001) continue; const high = (m.data?.[i] ?? 260 + i * 230) * k * rise, z = 1.25 + i * 0.4, y0 = ridge * k;
    // a range: a ridge of broken lines, made of his own hillside, bluer the farther
    const far = i / Math.max(1, n - 1), N = 72, pts: V2[] = []; void z; const noise = (u: number, o: number) => { const f = u * o, j = Math.floor(f), w = f - j, v = w * w * (3 - 2 * w); return lerp(hash(j, 60 + i * 7 + o), hash(j + 1, 60 + i * 7 + o), v); };
    for (let j = 0; j <= N; j++) { const u = j / N, hump = Math.pow(Math.sin(Math.PI * clamp(u * 0.86 + 0.07 + 0.05 * i)), 0.75), e = 0.55 * noise(u, 5) + 0.27 * noise(u, 11) + 0.12 * noise(u, 25) + 0.06 * noise(u, 60); pts.push([W * (u * 1.06 - 0.03), y0 - high * (0.18 + 0.82 * hump * (0.42 + 0.78 * e))]); }
    const shape = () => { bg.beginPath(); bg.moveTo(-10, H); for (const [x, y] of pts) bg.lineTo(x, y); bg.lineTo(W + 10, H); bg.closePath(); }, peak = Math.min(...pts.map((v) => v[1]));
    bg.save(); shape(); bg.clip(); const sy = (ridge + 100) * U, sh = Math.max(8, (base - ridge - 104) * U); bg.drawImage(src, 0.42 * src.width, sy, 0.5 * src.width, sh, -10, peak, W + 20, H - peak);
    // its flanks: spurs going down from each top, one side in the shade
    bg.lineJoin = "round"; for (let j = 2; j < N - 2; j++) { const [x, y] = pts[j]; if (y > pts[j - 1][1] || y > pts[j + 1][1] || y > pts[j - 2][1] + 1) continue; const L = (H - y) * 0.75, w = 26 + 30 * hash(j, i + 70), sl = (hash(j, i + 71) - 0.35) * 40; for (const [k1, al] of [[1, 0.13], [0.6, 0.09], [0.3, 0.07]]) { bg.beginPath(); bg.moveTo(x, y); bg.quadraticCurveTo(x + sl * 0.3 - 4, y + L * 0.4, x + sl, y + L); bg.lineTo(x + sl + w * k1 * 1.5, y + L); bg.quadraticCurveTo(x + w * k1, y + L * 0.35, x, y); bg.closePath(); const sg = bg.createLinearGradient(0, y, 0, y + L); sg.addColorStop(0, `rgba(8,20,40,${al * 1.7})`); sg.addColorStop(1, "rgba(8,20,40,0)"); bg.fillStyle = sg; bg.fill(); } }
    if (i) { const g0 = bg.createLinearGradient(0, peak, 0, peak + high * 0.5); g0.addColorStop(0, `rgba(248,251,255,${0.5 + 0.45 * far})`); g0.addColorStop(0.45, `rgba(248,251,255,${0.25 + 0.3 * far})`); g0.addColorStop(1, "rgba(248,251,255,0)"); bg.globalCompositeOperation = "soft-light"; bg.fillStyle = g0; bg.fillRect(0, peak, W, high * 0.5); bg.globalCompositeOperation = "source-over"; bg.beginPath(); for (let j = 0; j <= N; j++) { const [x, y] = pts[j]; if (j) bg.lineTo(x, y); else bg.moveTo(x, y); } for (let j = N; j >= 0; j--) { const [x, y] = pts[j], d0 = clamp(1 - (y - peak) / (high * 0.42)); bg.lineTo(x, y + d0 * high * (0.05 + 0.13 * hash(j, i + 77))); } bg.closePath(); bg.fillStyle = `rgba(246,250,255,${0.55 + 0.4 * far})`; bg.fill(); }
    // the air between
    const haze = bg.createLinearGradient(0, peak, 0, y0 + cut); haze.addColorStop(0, `rgba(92,140,200,${0.12 + 0.34 * far})`); haze.addColorStop(1, `rgba(140,184,226,${0.22 + 0.42 * far})`); bg.fillStyle = haze; bg.fillRect(0, peak - 4, W, H); bg.restore();
  }
  bg.globalCompositeOperation = "destination-in"; bg.drawImage(ac, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; if (Math.abs(jump) > 0.3) c.drawImage(src, 0, 0, src.width, src.height, -10, jump - 12, VW + 20, VH + 24); c.drawImage(bc, 0, 0, W, H, 0, top + jump, VW, base);
  // how much there is left to climb
  const [f, e] = parts(m.text ?? ""), last = mark(m, n - 1, 2), q = t - last - 0.12; if (f && q > 0) { const p = spring(q, 13, 0.5); c.save(); c.translate(540, (m.y || 0.12) * VH); c.scale(p, p); c.globalAlpha *= 1 - out; font(c, 190 * m.size, 900, 116); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, f, 0, 0, 190 * m.size, 24); if (e) { font(c, 44, 850, 112); c.lineJoin = "round"; c.lineWidth = 9; c.strokeStyle = "rgba(8,14,28,0.8)"; c.strokeText(e, 0, 78); c.fillStyle = "#FFC63D"; c.fillText(e, 0, 78); } c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ guirlande
function guirlande(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, n = Math.round(m.to ?? 13), T0 = mark(m, 0, 0.6), down = spring(t, 6.5, 0.5), out = easeIn(exitOf(t, len, 0.45)), Y = m.y * VH - (1 - down) * 520 - out * 560, cols = ["#FFC24A", "#FF4B3A", "#4BE38A", "#57B7FF", "#FF8A2A"], sway = (x: number) => 9 * Math.sin(t * 1.5 + x * 0.004);
  // two swags, held at the corners and in the middle
  const f = (u: number) => { const k = u < 0.52 ? u / 0.52 : (u - 0.52) / 0.48, sag = u < 0.52 ? 128 : 104; return Y - 44 + 4 * sag * S * k * (1 - k) + (u < 0.52 ? lerp(-26, -8, k) : lerp(-8, -40, k)) + sway(u * VW) * 4 * k * (1 - k); }, P = (u: number): V2 => [lerp(-30, VW + 30, u), f(u)];
  c.save(); c.lineCap = "round"; for (const [w, col, o] of [[10, "rgba(5,10,20,0.45)", 5], [7, "#123B2A", 0], [2.5, "rgba(130,220,170,0.5)", -1.5]] as [number, string, number][]) { c.strokeStyle = col; c.lineWidth = w * S; c.beginPath(); for (let i = 0; i <= 70; i++) { const [x, y] = P(i / 70); if (i) c.lineTo(x, y + o); else c.moveTo(x, y + o); } c.stroke(); }
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, [x, y] = P(u), a = t - T0 - i * 0.075, on = a <= 0 ? 0 : a < 0.05 ? 1.5 : a < 0.09 ? 0.2 : 1, tw = on * (a > 1.2 ? 0.78 + 0.22 * Math.sin(t * 3.1 + i * 2.4) : 1), col = cols[i % cols.length], r = 25 * S, sw = 0.1 * Math.sin(t * 2.2 + i) + 0.35 * ring(t - 0.35 - i * 0.02, 6, 1.7);
    c.save(); c.translate(x, y); c.rotate(sw); c.fillStyle = "#1B2230"; rr(c, -10 * S, -4 * S, 20 * S, 28 * S, 5 * S); c.fill(); c.fillStyle = "rgba(255,255,255,0.25)"; c.fillRect(-10 * S, 6 * S, 20 * S, 3 * S);
    c.translate(0, 24 * S); const bulb = () => { c.beginPath(); c.moveTo(-r * 0.42, 0); c.bezierCurveTo(-r * 1.15, r * 0.65, -r * 0.8, r * 1.9, 0, r * 2.35); c.bezierCurveTo(r * 0.8, r * 1.9, r * 1.15, r * 0.65, r * 0.42, 0); c.closePath(); };
    if (tw > 0) { c.save(); c.globalCompositeOperation = "lighter"; const R = r * 6.4, g = c.createRadialGradient(0, r, 0, 0, r, R); g.addColorStop(0, col); g.addColorStop(0.25, `${col}66`); g.addColorStop(1, `${col}00`); c.globalAlpha *= clamp(0.55 * tw); c.fillStyle = g; c.beginPath(); c.arc(0, r, R, 0, 7); c.fill(); c.restore(); }
    bulb(); const g = c.createRadialGradient(-r * 0.2, r * 1.1, 1, 0, r * 1.1, r * 1.5); if (tw > 0) { g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.35, col); g.addColorStop(1, col); } else { g.addColorStop(0, "rgba(90,100,120,0.95)"); g.addColorStop(1, "rgba(40,48,64,0.95)"); } c.globalAlpha *= 0.96; c.fillStyle = g; c.fill(); c.fillStyle = `rgba(255,255,255,${tw > 0 ? 0.75 : 0.3})`; c.beginPath(); c.ellipse(-r * 0.32, r * 0.85, r * 0.13, r * 0.42, 0.2, 0, 7); c.fill(); c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ etoiles
function etoiles(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return; const y0 = (m.at?.[0] ?? 0.342) * VH, y1 = (m.at?.[1] ?? 0.658) * VH, k = easeInOut(t / 1.1), T0 = mark(m, 0, 0.8), T1 = mark(m, 1, 3.6), T2 = mark(m, 2, 3.2), E = m.elev ?? [], D = m.data ?? [], names = m.items ?? [], total = m.km ?? 1, band = y1 - y0; void len;
  c.save(); c.globalAlpha *= k;
  // its sky goes on upwards into the night; the ground is mirrored underneath, darker, like still water
  const s = sheet(1, 5, 1), s2 = sheet(2, 90, 200); if (s && s2) { const [kc, kg] = s, [hc, hg] = s2; kg.imageSmoothingEnabled = true; kg.imageSmoothingQuality = "high"; kg.globalCompositeOperation = "copy"; kg.drawImage(src, 0, Math.round((y0 + 8) * U), src.width, Math.max(1, Math.round(30 * U)), 0, 0, 5, 1); hg.globalCompositeOperation = "copy"; hg.imageSmoothingEnabled = true; hg.drawImage(kc, 0.5, 0, 4, 1, 0, 0, 90, 200); hg.globalCompositeOperation = "destination-in"; const f = hg.createLinearGradient(0, (200 * (y0 + 14)) / (y0 + 76), 0, 200); f.addColorStop(0, "#000"); f.addColorStop(1, "rgba(0,0,0,0)"); hg.fillStyle = f; hg.fillRect(0, 0, 90, 200); c.imageSmoothingEnabled = true; c.drawImage(hc, 0, 0, 90, 200, 0, 0, VW, y0 + 76); }
  let g = c.createLinearGradient(0, 0, 0, y0 + 4); g.addColorStop(0, "#030713"); g.addColorStop(0.45, "rgba(6,13,33,0.93)"); g.addColorStop(0.8, "rgba(10,24,56,0.5)"); g.addColorStop(1, "rgba(10,24,56,0)"); c.fillStyle = g; c.fillRect(0, 0, VW, y0 + 5);
  const n = 120, low = VH - y1; for (let i = 0; i < n; i++) { const a = i / n, h = low / n, sy = y1 - 3 - (a * low * band) / low - (h * band) / low, dx = (2 + 20 * a) * Math.sin(i * 0.33 + t * 2.1) + 4 * a * Math.sin(i * 1.1 - t * 3); c.drawImage(src, 0, clamp(sy, y0 + 3, y1 - 3) * U, src.width, Math.max(1, ((h * band) / low) * U), dx - 26, y1 - 3 + i * h, VW + 52, h + 1.5); }
  g = c.createLinearGradient(0, y1 - 3, 0, VH); g.addColorStop(0, "rgba(4,9,20,0.38)"); g.addColorStop(0.35, "rgba(4,9,20,0.72)"); g.addColorStop(1, "#04070F"); c.fillStyle = g; c.fillRect(0, y1 - 3, VW, VH - y1 + 3);
  // the stars, more of them higher up
  for (let i = 0; i < 120; i++) { const u = Math.pow(hash(i, 1), 1.35), y = u * y0 * 0.98, a = clamp((t - 0.25 - 1.1 * hash(i, 3)) / 0.5) * (1 - 0.85 * u) * (0.55 + 0.45 * Math.sin(t * (1.4 + 2 * hash(i, 5)) + i)); if (a <= 0) continue; c.fillStyle = `rgba(${hash(i, 6) > 0.7 ? "255,232,196" : "226,238,255"},${a})`; c.beginPath(); c.arc(hash(i, 2) * VW, y, 1.1 + 2.3 * Math.pow(hash(i, 4), 3), 0, 7); c.fill(); }
  { const q = (t - mark(m, 3, 4.4)) / 0.75; if (q > 0 && q < 1) { const x = lerp(1010, 420, q), y = lerp(70, 300, q), L = 190 * Math.sin(q * Math.PI); g = c.createLinearGradient(x, y, x + L, y - L * 0.39); g.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - q * 0.4)})`); g.addColorStop(1, "rgba(255,255,255,0)"); c.strokeStyle = g; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(x + L, y - L * 0.39); c.stroke(); } }
  // the constellation: where he went up and down today, a bright star for each hut
  if (E.length > 2) {
    const X0 = 96, X1 = 984, hi = Math.max(...E), lo = Math.min(...E), top = 0.142 * VH, bot = 0.262 * VH, at = (q: number): V2 => { const f = clamp(q / total) * (E.length - 1), i = Math.floor(f), e = lerp(E[i], E[Math.min(E.length - 1, i + 1)], f - i); return [lerp(X0, X1, q / total), lerp(bot, top, (e - lo) / (hi - lo))]; }, N = 22, go = clamp((t - T0) / (T1 - T0)) * total, knots = Array.from({ length: N + 1 }, (_, i) => (i / N) * total).filter((q) => !D.some((d) => Math.abs(d - q) < total / N * 0.6)).concat(D).sort((a, b) => a - b);
    c.lineCap = "round"; c.lineJoin = "round"; const path = () => { c.beginPath(); let on = false; for (let i = 0; i < knots.length; i++) { const q = knots[i]; if (q > go) { if (i) { const p = at(knots[i - 1]), e = at(q), f = (go - knots[i - 1]) / (q - knots[i - 1]); c.lineTo(lerp(p[0], e[0], f), lerp(p[1], e[1], f)); } break; } const p = at(q); if (on) c.lineTo(...p); else c.moveTo(...p); on = true; } }; if (go > 0) { path(); c.strokeStyle = "rgba(150,190,255,0.28)"; c.lineWidth = 13; c.stroke(); path(); c.strokeStyle = "rgba(226,238,255,0.92)"; c.lineWidth = 3.5; c.stroke(); }
    knots.forEach((q, i) => { if (q > go) return; const [x, y] = at(q), hut = D.indexOf(q), a = t - (T0 + (q / total) * (T1 - T0)), p = spring(a, 16, 0.45), tw = 0.85 + 0.15 * Math.sin(t * 4 + i); if (hut < 0) { c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(x, y, 5.5 * p * tw, 0, 7); c.fill(); return; }
      const R = (hut === D.length - 1 ? 40 : 28) * p * tw; c.save(); c.translate(x, y); g = c.createRadialGradient(0, 0, 0, 0, 0, R * 2.2); g.addColorStop(0, "rgba(255,170,90,0.85)"); g.addColorStop(1, "rgba(255,107,18,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 2.2, 0, 7); c.fill(); c.fillStyle = "#FFFFFF"; c.beginPath(); for (let j = 0; j < 8; j++) { const an = (j / 8) * Math.PI * 2 - Math.PI / 2, r = j % 2 ? R * 0.2 : R; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.closePath(); c.fill(); c.restore();
      const nm = names[hut]; if (nm) { font(c, 28, 850, 110); const w = c.measureText(nm).width, mid = hut > 0 && hut < D.length - 1 && at(q)[1] < at(D[hut + 1])[1], lx = clamp(x, 40 + w / 2, VW - 40 - w / 2), up = hut === 0 || hut === D.length - 1; c.save(); c.globalAlpha *= easeOut(a / 0.3); c.textAlign = "center"; c.textBaseline = "alphabetic"; shadow(c, "rgba(3,7,16,0.9)", 12, 2); c.fillStyle = "#FFE3C8"; if (mid) { c.textAlign = "left"; c.fillText(nm, x + 26, y - 26); } else c.fillText(nm, lx, up ? y - 52 : y + 62); flat(c); c.restore(); } });
  }
  // the day, in two numbers
  const [a1, b1] = parts(m.text ?? ""); if (a1) { const q = t - T2; if (q > 0) { cascade(c, a1, 540, 0.078 * VH, 66, 2, C.white, t, T2, 0, 940); if (b1) cascade(c, b1, 540, 0.078 * VH + 46, 30, 3, "#FFC63D", t, T2 + 0.15, 0, 900); } }
  c.restore();
}

export function drawMotion8(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  if (!(KINDS8 as readonly string[]).includes(m.kind)) return false;
  const VH = H / u; units(u, VH); c.save(); c.scale(u, u);
  switch (m.kind) {
    case "palettes": palettes(c, m, VH, t, len); break; case "compteur": compteur(c, m, VH, t, len); break; case "biome": biome(c, u, m, VH, t, len); break; case "carnet": carnet(c, u, m, VH, t, len); break;
    case "boussole": boussole(c, u, m, VH, t, len); break; case "recharge": recharge(c, m, VH, t, len); break; case "choix": choix(c, m, VH, t, len); break; case "equilibre": equilibre(c, m, VH, t, len); break;
    case "grandit": grandit(c, VH, u, m, t, len); break; case "guirlande": guirlande(c, m, VH, t, len); break; case "etoiles": etoiles(c, VH, u, m, t, len); break;
  }
  c.restore(); return true;
}
