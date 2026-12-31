// Days 2 and 3 done again for TikTok (31 December 2026).
// Day 2:
//  - redresse: his first shot lies on its side; the whole picture tips over and lands the right way up, then the day's climb scrolls by
//  - colis: a parcel of food, labelled, stamped, dropped off along the trail
//  - ami: "we're getting to know each other": his foot's friend request
//  - planche: one more board nailed to the real signpost (MotionLayer.track)
//  - emballe: the wrap filling itself in 3D (toys9.ts), then off into his hand
//  - barre: a high jump, the peanut butter's bar; Claude tries it
//  - fleurs: Tahitian gardenias coming down
//  - regards: eyes opening in the dark of the roof
//  - metre: a tape measure under a possum in 3D
//  - griffes: four claws go through the picture
//  - museau: the possum's nose, one centimetre away
// Day 3:
//  - grains: JOUR 3 in couscous; he shakes the tent, it all comes down in a heap
//  - sommeil: the night as a curve, a paw at each awakening
//  - ferry: a label that follows the ship
//  - aura: his energy burning round him (MotionLayer.mask), until it blows
//  - paupieres: heavy eyelids over the picture
//  - egaliseur: the hills play the song
//  - arrivee: the finish ribbon, broken as he walks
//  - sacs: nine days of food fall behind him (toys9.ts)
//  - avis: the sandflies leave reviews

import type { MotionLayer } from "../types";
import { C, clamp, lerp, easeOut, easeOutExpo, easeIn, easeInOut, spring, ring, hash, exitOf, mark, parts, font, shadow, flat, rr, tri, cascade, block, burst, units, track as spread } from "./motion3";
import { behind } from "./motion8";
import { possum, sacks, wrap } from "./toy3d";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];
const VW = 1080;
export const KINDS9 = ["redresse", "colis", "ami", "planche", "emballe", "barre", "fleurs", "regards", "metre", "griffes", "museau", "grains", "sommeil", "ferry", "aura", "paupieres", "egaliseur", "arrivee", "sacs", "avis"] as const;
/** these need the bare picture, or lie under the others */
export const first9 = (m: MotionLayer) => m.kind === "redresse" || m.kind === "griffes" || m.kind === "egaliseur" || m.kind === "aura" || m.kind === "sacs" || m.kind === "paupieres";

const canvases: (HTMLCanvasElement | undefined)[] = [];
function sheet(i: number, w: number, h: number): [HTMLCanvasElement, Ctx] | null {
  if (typeof document === "undefined") return null; const k = (canvases[i] ??= document.createElement("canvas")); if (k.width !== w || k.height !== h) { k.width = w; k.height = h; } const g = k.getContext("2d"); return g ? [k, g] : null;
}
function whole(c: Ctx, U: number, VH: number): HTMLCanvasElement | null { const W = Math.round(VW * U), H = Math.round(VH * U), s = sheet(0, W, H); if (!s) return null; s[1].globalCompositeOperation = "copy"; s[1].drawImage(c.canvas, 0, 0, W, H, 0, 0, W, H); return s[0]; }
/** where the scenery went: [x, y, scale, angle] */
function held(m: MotionLayer, t: number, VH: number): [number, number, number, number] {
  const k = m.track, n = k ? Math.floor(k.length / 4) : 0; if (!k || !n) return [m.x * VW, m.y * VH, 1, 0];
  const f = clamp(t * 30, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), q = f - i; return [0, 1, 2, 3].map((d) => lerp(k[i * 4 + d], k[j * 4 + d], q)) as [number, number, number, number];
}
/** two lines of text, the English smaller under it */
function pair(c: Ctx, s: string, x: number, y: number, px: number, t: number, t0: number, col: string = C.white, max = 960) { const [f, e] = parts(s); if (f) cascade(c, f, x, y, px, 2, col, t, t0, 0, max); if (e) cascade(c, e, x, y + px * 0.78, px * 0.52, 2, "#FFC63D", t, t0 + 0.08, 0, max); }

// ------------------------------------------------------------------ redresse
/** how far the picture has tipped: 0 on its side, 1 the right way up, a bounce when it lands (the author script does the same sums to keep Claude on it) */
export function tipped(t: number, T0: number, T1: number): number {
  if (t < T0) return t > T0 - 0.45 ? 0.022 * Math.sin((t - T0 + 0.45) * 44) * clamp((t - T0 + 0.45) / 0.2) : 0; const p = (t - T0) / (T1 - T0); return p < 1 ? Math.pow(p, 2.3) : 1 - 0.085 * Math.abs(Math.sin(8.5 * (t - T1))) * Math.exp(-4.2 * (t - T1));
}
function redresse(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return; const T0 = mark(m, 0, 1.6), T1 = mark(m, 1, 2.2), G0 = mark(m, 2, 2.6), G1 = mark(m, 3, 5.6), K1 = mark(m, 4, 2.8), K2 = mark(m, 5, 4), BYE = mark(m, 6, 6), k = tipped(t, T0, T1), pan = easeInOut((t - T1) / Math.max(0.5, len - T1)), Z = 1.2 + 0.13 * easeInOut((t - BYE) / (len - BYE)), z = lerp(1, Z, k), cx = lerp(540, 800 - 868 * pan, clamp(k)), cy = lerp(VH / 2, 170 + 540 * Z, k), jolt = 16 * ring(t - T1, 44, 8);
  c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  if (k !== 0) {
    // what the picture doesn't cover: itself, blurred, the sky going on above, the bush below
    const a = sheet(1, 9, 16), b = sheet(2, 72, 128); if (a && b) { a[1].globalCompositeOperation = "copy"; a[1].imageSmoothingEnabled = true; a[1].imageSmoothingQuality = "high"; a[1].drawImage(src, 0, 0, 9, 16); b[1].globalCompositeOperation = "copy"; b[1].imageSmoothingEnabled = true; b[1].imageSmoothingQuality = "high"; b[1].drawImage(a[0], 0.5, 0.5, 8, 15, 0, 0, 72, 128); c.save(); c.translate(540, VH / 2); c.rotate(-Math.PI / 2); c.drawImage(b[0], -VH / 2 - 20, -760, VH + 40, 1520); c.restore(); }
    const g = c.createLinearGradient(0, VH * 0.62, 0, VH); g.addColorStop(0, "rgba(6,14,14,0)"); g.addColorStop(1, "rgba(6,14,14,0.82)"); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    const f = sheet(3, src.width, src.height); if (f) { const [fc, fg] = f, W = src.width, H = src.height, soft = clamp(k); fg.globalCompositeOperation = "copy"; fg.drawImage(src, 0, 0); fg.globalCompositeOperation = "destination-in"; const q = fg.createLinearGradient(0, 0, W, 0); q.addColorStop(0, `rgba(0,0,0,${1 - soft})`); q.addColorStop(0.11, "#000"); q.addColorStop(0.9, "#000"); q.addColorStop(1, `rgba(0,0,0,${1 - soft})`); fg.fillStyle = q; fg.fillRect(0, 0, W, H); c.save(); c.translate(cx, cy + jolt); c.rotate((-Math.PI / 2) * k); c.scale(z, z); if (k < 0.98) shadow(c, "rgba(0,0,0,0.5)", 60, 20); c.drawImage(fc, 0, 0, W, H, -540, -VH / 2, VW, VH); c.restore(); }
  }
  // dust when it lands
  if (t > T1) burst(c, 540, 170 + 1080 * 1.2 * 0.93, t - T1, 46, 5, { v: 1700, g: 700, life: 0.8, size: 13, colors: ["#FFFFFF", "#DCE8E4", "#A9C3BB"] });
  // the climb of the day goes by under his feet
  const E = m.elev ?? [], bye = easeIn((t - BYE) / 0.4), inn = easeOutExpo((t - G0 + 0.35) / 0.5);
  if (E.length > 2 && inn > 0 && bye < 1) {
    const go = clamp((t - G0) / (G1 - G0)), lo = Math.min(...E), hi = Math.max(...E), X0 = 380, W = 2700, base = 1500, high = 300, y = (q: number) => { const f = clamp(q) * (E.length - 1), i = Math.floor(f); return base - ((lerp(E[i], E[Math.min(E.length - 1, i + 1)], f - i) - lo) / (hi - lo)) * high; }, x = (q: number) => X0 + (q - go) * W;
    c.save(); c.globalAlpha *= (1 - bye) * inn; c.translate(0, (1 - inn) * 200 + bye * 240); const line = (a: number, b: number) => { const n = Math.max(2, Math.ceil(((b - a) * W) / 14)); for (let i = 0; i <= n; i++) { const q = lerp(a, b, i / n); if (i) c.lineTo(x(q), y(q)); else c.moveTo(x(q), y(q)); } }, a = Math.max(0, go - (X0 + 20) / W), b = Math.min(1, go + (VW - X0 + 20) / W);
    c.lineJoin = c.lineCap = "round"; c.beginPath(); line(go, b); c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 8; c.setLineDash([2, 22]); c.stroke(); c.setLineDash([]);
    if (go > a) { c.beginPath(); line(a, go); c.lineTo(x(go), VH); c.lineTo(x(a), VH); c.closePath(); const g = c.createLinearGradient(0, base - high, 0, base + 220); g.addColorStop(0, "rgba(255,107,18,0.62)"); g.addColorStop(1, "rgba(255,107,18,0)"); c.fillStyle = g; c.fill(); c.beginPath(); line(a, go); shadow(c, "rgba(3,7,16,0.55)", 16, 8); c.strokeStyle = "#FF6B12"; c.lineWidth = 17; c.stroke(); flat(c); c.strokeStyle = "#FFD2B0"; c.lineWidth = 4; c.stroke(); }
    c.restore();
  }
  // the title: there from the first picture, it jumps when the picture lands, then makes room
  const [n1, n2] = parts(m.text ?? "JOUR 2"), [s1, s2] = parts(m.sub ?? ""), small = easeInOut((t - K1 + 0.35) / 0.35), ty = lerp(410, 236, small), hop = 34 * Math.abs(ring(t - T1, 11, 5));
  c.save(); c.globalAlpha *= 1 - bye; c.translate(540, ty - hop - bye * 420); c.rotate(-0.03 * (1 - small) + 0.045 * ring(t - T1, 17, 5) + (t < T0 && t > T0 - 0.45 ? 0.008 * Math.sin(t * 60) : 0)); font(c, 100, 900, 118); const px = Math.min(lerp(262, 118, small), 92000 / c.measureText(n1).width); font(c, px, 900, 118); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, n1, 0, 0, px, px * 0.13);
  if (s1 && small < 1) { c.globalAlpha *= 1 - small; font(c, 50, 850, 118); c.lineJoin = "round"; c.lineWidth = 11; c.strokeStyle = "rgba(6,14,28,0.72)"; const w = spread(c, s1, 0, 0, 5, false); c.textAlign = "left"; [...s1].reduce((q, h) => { c.strokeText(h, q, 86); return q + c.measureText(h).width + 5; }, -w / 2); c.fillStyle = "#FFFFFF"; spread(c, s1, -w / 2, 86, 5); if (s2 || n2) { font(c, 36, 700, 108); c.textAlign = "center"; c.lineWidth = 9; c.strokeText(s2 || n2, 0, 138); c.fillStyle = "#FFC63D"; c.fillText(s2 || n2, 0, 138); } }
  c.restore();
  // how far, how high: counted as he says them
  const count = (T: number, to: number, unit: string, label: string, en: string, X: number, plus = "") => { const q = t - T; if (q <= 0) return; const p = spring(q, 14, 0.55), v = Math.round(to * easeOut(q / 0.75)); c.save(); c.globalAlpha *= 1 - bye; c.translate(X, 470 - bye * 420); c.scale(lerp(0.4, 1, p), lerp(0.4, 1, p)); c.textAlign = "center"; c.textBaseline = "alphabetic"; font(c, 136, 900, 108); const s = `${plus}${v}`; block(c, s, -26, 0, 136, 15); const w = c.measureText(s).width; font(c, 58, 900, 112); c.textAlign = "left"; c.lineJoin = "round"; c.lineWidth = 11; c.strokeStyle = "rgba(6,14,28,0.7)"; c.strokeText(unit, w / 2 - 12, 0); c.fillStyle = "#FFC63D"; c.fillText(unit, w / 2 - 12, 0); font(c, 34, 800, 114); c.textAlign = "center"; c.lineWidth = 9; c.strokeText(label, 0, 62); c.fillStyle = "#FFFFFF"; c.fillText(label, 0, 62); font(c, 27, 650, 104); c.lineWidth = 8; c.strokeText(en, 0, 98); c.fillStyle = "rgba(255,255,255,0.88)"; c.fillText(en, 0, 98); c.restore(); };
  count(K1, m.km ?? 19, "km", "AUJOURD'HUI", "today", 262); count(K2, m.gain ?? 782, "m", "DE MONTÉE", "of climbing", 772, "+");
  c.restore();
}

// ------------------------------------------------------------------ colis
function box(c: Ctx, s: number, label: number, stamp: number, words: readonly [string, string], ink: string) {
  // a cardboard box seen from a little above: its top, its front
  const w = 380 * s, h = 262 * s, d = 92 * s; shadow(c, "rgba(3,7,16,0.55)", 40, 24); c.fillStyle = "#B9803F"; rr(c, -w / 2, -h / 2, w, h, 8 * s); c.fill(); flat(c);
  let g = c.createLinearGradient(0, -h / 2 - d, 0, -h / 2); g.addColorStop(0, "#C99250"); g.addColorStop(1, "#E3B271"); c.fillStyle = g; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(-w / 2 + 46 * s, -h / 2 - d); c.lineTo(w / 2 - 46 * s, -h / 2 - d); c.lineTo(w / 2, -h / 2); c.closePath(); c.fill(); g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#D79F5B"); g.addColorStop(1, "#B27C3D"); c.fillStyle = g; rr(c, -w / 2, -h / 2, w, h, 8 * s); c.fill();
  // tape
  c.fillStyle = "rgba(255,240,205,0.72)"; c.beginPath(); c.moveTo(-34 * s, -h / 2 - d); c.lineTo(34 * s, -h / 2 - d); c.lineTo(40 * s, -h / 2); c.lineTo(40 * s, -h / 2 + 74 * s); for (let i = 0; i < 8; i++) c.lineTo((40 - (i + 1) * 10) * s, -h / 2 + (i % 2 ? 74 : 66) * s); c.lineTo(-40 * s, -h / 2); c.closePath(); c.fill(); c.strokeStyle = "rgba(90,50,14,0.35)"; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(w / 2, -h / 2); c.stroke();
  if (label > 0) { const k = label; c.save(); c.translate(-62 * s, 48 * s); c.rotate(-0.05 + (1 - k) * 0.5); c.scale(lerp(1.8, 1, k), lerp(1.8, 1, k)); c.globalAlpha *= clamp(k * 2); c.fillStyle = "#FFFFFF"; rr(c, -112 * s, -62 * s, 224 * s, 124 * s, 8 * s); c.fill(); c.fillStyle = ink; c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 26 * s, 900, 108); c.fillText("À : EWAN", -96 * s, -26 * s); font(c, 21 * s, 700, 96); c.fillText(words[0], -96 * s, 6 * s); font(c, 18 * s, 600, 96); c.fillStyle = "rgba(20,23,30,0.65)"; c.fillText(words[1], -96 * s, 32 * s); for (let i = 0; i < 22; i++) { c.fillStyle = ink; c.fillRect((-96 + i * 5) * s, 42 * s, (1.4 + 2.2 * hash(i, 3)) * s, 14 * s); } c.restore(); }
  if (stamp > 0) { c.save(); c.translate(116 * s, -34 * s); c.rotate(-0.2); const k = lerp(2.2, 1, easeOut(stamp)); c.scale(k, k); c.globalAlpha *= clamp(stamp * 2) * 0.92; c.strokeStyle = c.fillStyle = "#C2210F"; c.lineWidth = 6 * s; rr(c, -62 * s, -30 * s, 124 * s, 60 * s, 8 * s); c.stroke(); font(c, 30 * s, 900, 100); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText("MIAM", 0, 11 * s); c.restore(); }
}
function colis(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const D0 = mark(m, 0, 0.3), L0 = mark(m, 1, 0.9), S0 = mark(m, 2, 1.5), GO = mark(m, 3, 2.2), out = easeIn(exitOf(t, len, 0.26)), Y = m.y * VH, words = parts(m.text ?? "");
  const X = [190, 540, 890], way = (x: number) => VH * 0.79 + 46 * Math.sin(x * 0.0072 + 0.5) + 14 * Math.sin(x * 0.021); c.save(); c.translate(0, out * 700);
  // the trail, three places on it: which ones, he doesn't know either
  if (t > GO - 0.15) { const k = easeOut((t - GO + 0.15) / 0.45); c.lineCap = "round"; for (const [w, col] of [[24, "rgba(6,12,24,0.6)"], [12, "#FF6B12"]] as [number, string][]) { c.beginPath(); for (let x = -20; x <= lerp(-20, 1100, k); x += 14) { if (x === -20) c.moveTo(x, way(x)); else c.lineTo(x, way(x)); } c.strokeStyle = col; c.lineWidth = w; c.setLineDash(w < 20 ? [26, 24] : []); c.stroke(); } c.setLineDash([]); }
  const drop = clamp((t - D0 + 0.34) / 0.34), hit = t - D0, sq = 0.2 * ring(hit, 22, 7), N = 3, hop = 0.34;
  X.forEach((x, i) => { const a = t - GO - 0.12 - i * hop, p = spring(a - 0.18, 15, 0.5), y = way(x); if (a <= 0.18) return; c.save(); c.translate(x, y); c.scale(p, p); c.fillStyle = "rgba(3,7,16,0.4)"; c.beginPath(); c.ellipse(0, 8, 46, 14, 0, 0, 7); c.fill(); c.translate(0, -20); box(c, 0.36, 1, 1, words, "#14171E"); c.translate(0, -112 + 7 * Math.sin(t * 5 + i)); shadow(c, "rgba(3,7,16,0.5)", 16, 8); tri(c, 100); c.fillStyle = C.orange; c.fill(); flat(c); c.lineWidth = 7; c.strokeStyle = "#FFFFFF"; c.stroke(); font(c, 54, 900, 110); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFFFFF"; c.fillText("?", 0, 20); c.restore(); });
  // the box: it falls, gets its label, its stamp, and hops along the trail
  const g = (t - GO) / hop, i = Math.floor(g), f = clamp(g - i), px = (n: number): V2 => (n < 0 ? [540, Y] : [X[Math.min(N - 1, n)], way(X[Math.min(N - 1, n)]) - 20]); if (g < N) { const a = g < 0 ? ([540, Y] as V2) : px(i - 1), b = g < 0 ? a : px(i), x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f) - (g > 0 ? 300 * f * (1 - f) * 2 : 0) - (1 - drop * drop) * 1500, s = g < 0 ? 1.12 : lerp(i ? 0.36 : 1.12, 0.36, i ? 1 : f); c.save(); c.translate(x, y); c.rotate(0.05 * Math.sin(t * 2) + (1 - drop) * 0.7 + (g > 0 ? 0.6 * Math.sin(f * 3.14) : 0)); c.scale(1 + sq * 0.5, 1 - sq); box(c, s, spring(t - L0, 17, 0.7), clamp((t - S0) / 0.12), words, "#14171E"); c.restore(); if (hit > 0 && hit < 0.7) burst(c, 540, Y + 140, hit, 20, 4, { v: 900, g: 300, life: 0.6, size: 12, colors: ["#E8D6B8", "#FFFFFF"] }); }
  c.restore();
}

// ------------------------------------------------------------------ ami
function ami(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, W = 940 * S, H = 356 * S, TAP = mark(m, 0, 1.4), done = t - TAP, inn = spring(t, 13, 0.62), out = easeIn(exitOf(t, len, 0.22)), [h1, h2] = parts(m.text ?? "DEMANDE D'AMI|FRIEND REQUEST"), [n1, n2] = parts(m.sub ?? "TON PIED|YOUR FOOT"), B = m.items ?? ["ACCEPTER|ACCEPT", "IGNORER|IGNORE"];
  c.save(); c.translate(540, m.y * VH - (1 - inn) * 620 - out * 640); c.rotate(-0.012); shadow(c, "rgba(3,7,16,0.5)", 46, 20); rr(c, -W / 2, -H / 2, W, H, 46 * S); const g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#FFFFFF"); g.addColorStop(1, "#E9EEF6"); c.fillStyle = g; c.fill(); flat(c);
  // his picture: a foot with a plaster
  c.save(); c.translate(-W / 2 + 128 * S, -34 * S); c.beginPath(); c.arc(0, 0, 88 * S, 0, 7); c.fillStyle = "#24324A"; c.fill(); c.save(); c.clip(); c.translate(-8 * S, 8 * S); c.rotate(0.08); c.fillStyle = "#F2B48F"; c.beginPath(); c.moveTo(-34 * S, -120 * S); c.lineTo(30 * S, -120 * S); c.bezierCurveTo(26 * S, -40 * S, 32 * S, -18 * S, 74 * S, 14 * S); c.bezierCurveTo(98 * S, 34 * S, 84 * S, 58 * S, 48 * S, 56 * S); c.lineTo(-30 * S, 54 * S); c.bezierCurveTo(-62 * S, 50 * S, -52 * S, 10 * S, -42 * S, -20 * S); c.closePath(); c.fill(); c.fillStyle = "#E0483A"; c.beginPath(); c.arc(40 * S, 22 * S, 9 * S, 0, 7); c.arc(-24 * S, 32 * S, 7 * S, 0, 7); c.fill(); c.translate(0, 6 * S); c.rotate(0.5); c.fillStyle = "#FBE3C4"; rr(c, -34 * S, -13 * S, 68 * S, 26 * S, 13 * S); c.fill(); c.fillStyle = "#E9C79E"; rr(c, -12 * S, -13 * S, 24 * S, 26 * S, 4 * S); c.fill(); c.restore(); c.beginPath(); c.arc(0, 0, 88 * S, 0, 7); c.lineWidth = 8 * S; c.strokeStyle = C.orange; c.stroke(); c.restore();
  const X = -W / 2 + 248 * S; c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 31 * S, 850, 112); c.fillStyle = "#D9480A"; c.fillText(h1, X, -98 * S); const w1 = c.measureText(h1).width; font(c, 25 * S, 600, 104); c.fillStyle = "rgba(20,30,50,0.55)"; c.fillText(h2, X + w1 + 16 * S, -98 * S); font(c, 72 * S, 900, 110); c.fillStyle = "#111827"; c.fillText(n1, X, -30 * S); const w2 = c.measureText(n1).width; font(c, 30 * S, 600, 104); c.fillStyle = "rgba(20,30,50,0.6)"; c.fillText(n2, X + w2 + 18 * S, -32 * S); const [i1, i2] = parts(B[2] ?? ""); if (i1) { font(c, 30 * S, 650, 102); c.fillText(`${i1}  ${i2 ? `· ${i2}` : ""}`.trim(), X, 14 * S); }
  // two buttons, a finger
  const bw = 318 * S, bh = 92 * S, by = 94 * S; [0, 1].forEach((i) => { const [f, e] = parts(B[i]), x = X + bw / 2 + i * (bw + 22 * S), on = i === 0, press = on ? 0.07 * ring(done + 0.02, 18, 9) : 0, ok = on && done > 0; c.save(); c.translate(x, by); c.scale(1 - Math.abs(press), 1 - Math.abs(press)); if (!on && done > 0) c.globalAlpha *= 1 - 0.65 * clamp(done / 0.2); rr(c, -bw / 2, -bh / 2, bw, bh, bh / 2); c.fillStyle = on ? (ok ? "#1FA85B" : C.orange) : "#D5DCE8"; c.fill(); c.fillStyle = on ? "#FFFFFF" : "#38445A"; c.textAlign = "center"; font(c, 35 * S, 900, 108); if (ok) { const k = easeOut((done - 0.05) / 0.25); c.strokeStyle = "#FFFFFF"; c.lineWidth = 11 * S; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(-26 * S, 0); c.lineTo(-26 * S + 20 * S * Math.min(1, k * 2.4), 20 * S * Math.min(1, k * 2.4)); if (k > 0.42) c.lineTo(lerp(-6, 30, (k - 0.42) / 0.58) * S, lerp(20, -22, (k - 0.42) / 0.58) * S); c.stroke(); } else { c.fillText(f, 0, 6 * S); font(c, 22 * S, 600, 102); c.globalAlpha *= 0.85; c.fillText(e, 0, 32 * S); } c.restore(); });
  { const q = easeInOut((t - TAP + 0.55) / 0.5), back = easeIn((done - 0.25) / 0.5); if (q > 0 && back < 1) { const x = lerp(W * 0.62, X + bw * 0.56, q) + back * 500, y = lerp(H * 1.4, by + 10 * S, q) + back * 500, d = done > -0.06 && done < 0.12 ? 0.88 : 1; c.save(); c.translate(x, y); c.scale(d, d); if (done > 0 && done < 0.4) { c.strokeStyle = `rgba(255,255,255,${1 - done / 0.4})`; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, 30 + 190 * easeOut(done / 0.4), 0, 7); c.stroke(); } c.rotate(-0.35); shadow(c, "rgba(3,7,16,0.45)", 18, 10); c.fillStyle = "#FFFFFF"; c.strokeStyle = "#111827"; c.lineWidth = 7 * S; c.lineJoin = "round"; c.beginPath(); c.roundRect(-22 * S, 0, 44 * S, 118 * S, 22 * S); c.roundRect(-46 * S, 84 * S, 124 * S, 104 * S, 34 * S); c.fill(); flat(c); c.restore(); } }
  if (done > 0) burst(c, X + bw / 2, by, done, 26, 8, { v: 1100, g: 1500, life: 0.8, size: 13, colors: ["#FF6B12", "#FFC63D", "#1FA85B", "#FFFFFF"] });
  c.restore();
}

// ------------------------------------------------------------------ planche
function planche(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const HIT = m.marks?.length ? m.marks : [0.45, 0.8], [x, y, s, a] = held(m, t, VH), S = m.size * s, W = 640 * S, H = 118 * S, first = HIT[0], fly = clamp((t - first + 0.3) / 0.3), last = HIT[HIT.length - 1], out = easeIn(exitOf(t, len, 0.2)), [f, e] = parts(m.text ?? ""); let k = 0; for (const h of HIT) k += 0.05 * ring(t - h, 40, 9);
  if (fly <= 0) return; c.save(); c.globalAlpha *= 1 - out; c.translate(x, y); c.rotate(a + (m.tilt ?? 0) + (1 - fly) * 1.4 + (t < last ? 0.09 * Math.exp(-(t - first) * 3) * Math.sin((t - first) * 13) * (t > first ? 1 : 0) : 0) + k); const z = lerp(2.6, 1, easeOut(fly)); c.scale(z, z);
  // the same boards as his: cream paint would be theirs, this one is orange, its letters by hand
  shadow(c, "rgba(3,7,16,0.55)", 22, 14); c.beginPath(); c.moveTo(-W / 2 - 52 * S, 0); c.lineTo(-W / 2, -H / 2); c.lineTo(W / 2, -H / 2 + 5 * S); c.lineTo(W / 2 - 4 * S, H / 2); c.lineTo(-W / 2, H / 2 - 3 * S); c.closePath(); const g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#FF8A3A"); g.addColorStop(1, "#E4560A"); c.fillStyle = g; c.fill(); flat(c); c.save(); c.clip(); for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(${i % 2 ? "120,40,0" : "255,214,170"},${0.1 + 0.14 * hash(i, 2)})`; c.lineWidth = (1 + 3 * hash(i, 3)) * S; const yy = (hash(i, 4) - 0.5) * H; c.beginPath(); c.moveTo(-W * 0.6, yy); c.bezierCurveTo(-W * 0.2, yy + 9 * S * (hash(i, 5) - 0.5), W * 0.2, yy - 9 * S * (hash(i, 6) - 0.5), W * 0.6, yy); c.stroke(); } c.restore(); c.lineWidth = 7 * S; c.strokeStyle = "#1E5A45"; c.lineJoin = "round"; c.stroke();
  font(c, 88 * S, 900, 104); c.textAlign = "center"; c.textBaseline = "alphabetic"; const wd = c.measureText(f).width, fit = Math.min(1, (W - 90 * S) / wd); c.save(); c.scale(fit, 1); c.lineWidth = 8 * S; c.strokeStyle = "rgba(110,36,0,0.55)"; c.strokeText(f, 3 * S, 32 * S); c.fillStyle = "#FFFFFF"; c.fillText(f, 0, 30 * S); c.restore(); void e;
  HIT.forEach((h, i) => { const q = t - h, nx = (i ? 0.44 : 0.3) * W, ny = (i ? 0.2 : -0.22) * H; if (q < 0) return; c.fillStyle = "#D9E0EA"; c.beginPath(); c.arc(nx, ny, 9 * S, 0, 7); c.fill(); c.fillStyle = "rgba(0,0,0,0.35)"; c.beginPath(); c.arc(nx + 2 * S, ny + 2 * S, 5 * S, 0, 7); c.fill(); burst(c, nx, ny, q, 18, 3 + i, { v: 900 * S, g: 1400, life: 0.5, size: 9, colors: ["#FFFFFF", "#FFC63D", "#FFB27A"], streak: true }); });
  c.restore();
}

// ------------------------------------------------------------------ emballe
function emballe(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const M = m.marks ?? [0.7, 1.1, 1.7, 2.3], GO = M[4] ?? len - 0.3, D = 640 * m.size, px = Math.round(D * U), py = Math.round(D * 1.6 * U), k = easeIn((t - GO) / Math.max(0.12, len - GO)), at = wrap({ t, marks: M }, px, py), tx = (m.at?.[0] ?? 0.35) * VW, ty = (m.at?.[1] ?? 0.72) * VH, x = lerp(m.x * VW, tx, k), y = lerp(m.y * VH, ty, k) - 220 * Math.sin(k * 3.14), z = lerp(1, 0.12, k); if (!at) return;
  c.save(); c.translate(x, y); c.rotate(k * 3.2); c.scale(z, z); shadow(c, "rgba(3,7,16,0.55)", 34, 26); c.drawImage(at, 0, 0, px, py, -D / 2, -D * 0.8, D, D * 1.6); flat(c); c.restore();
}

// ------------------------------------------------------------------ barre
function barre(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, x0 = m.x * VW, foot = m.y * VH, W = 430 * S, H = 330 * S, HIT = mark(m, 0, 1.4), q = t - HIT, inn = spring(t, 12, 0.6), out = easeIn(exitOf(t, len, 0.26)), up = foot - H * inn, [f, e] = parts(m.text ?? "PEANUT BUTTER");
  c.save(); c.translate(0, out * 760); c.lineCap = "round";
  // two posts, their feet, their little supports
  for (const s of [-1, 1]) { const x = x0 + (s * W) / 2; shadow(c, "rgba(3,7,16,0.5)", 18, 8); c.strokeStyle = "#F4F8FC"; c.lineWidth = 17 * S; c.beginPath(); c.moveTo(x, foot); c.lineTo(x, foot - (H + 74 * S) * inn); c.stroke(); c.lineWidth = 15 * S; c.beginPath(); c.moveTo(x - 52 * S, foot + 4); c.lineTo(x + 52 * S, foot + 4); c.stroke(); flat(c); c.strokeStyle = C.orange; c.lineWidth = 17 * S; for (let i = 0; i < 3; i++) { const y = foot - (70 + i * 120) * S * inn; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34 * S); c.stroke(); } }
  // the bar, its name on it; hit, it goes
  const fall = Math.max(0, q), y = Math.min(foot - 20 * S, up + 620 * fall * fall - 120 * fall), lie = clamp((up + 620 * fall * fall - foot + 40) / 80), a = q > 0 ? 0.5 * Math.sin(Math.min(1.6, fall * 3.6)) * (1 - lie) + 0.05 : 0.006 * Math.sin(t * 5); c.save(); c.translate(x0 + 40 * fall * (1 - lie), y); c.rotate(a); shadow(c, "rgba(3,7,16,0.5)", 16, 9); const n = 9, L = W + 88 * S; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? "#FFFFFF" : "#C87A2C"; c.fillRect(-L / 2 + (i * L) / n, -15 * S, L / n + 0.6, 30 * S); } flat(c); font(c, 45 * S, 900, 112); c.textAlign = "center"; c.textBaseline = "alphabetic"; const w = c.measureText(f).width; c.translate(0, -4 * S); shadow(c, "rgba(3,7,16,0.45)", 14, 6); c.fillStyle = "#7A3E0C"; rr(c, -w / 2 - 26 * S, -38 * S, w + 52 * S, 78 * S, 18 * S); c.fill(); flat(c); c.lineWidth = 5 * S; c.strokeStyle = "#F0B25E"; c.stroke(); c.fillStyle = "#FFE7C2"; c.fillText(f, 0, 17 * S); void e; c.restore();
  if (q > 0) burst(c, x0 - W * 0.1, up, q, 20, 7, { v: 900, g: 1500, life: 0.6, size: 11, colors: ["#C87A2C", "#FFFFFF", "#F0B25E"] });
  c.restore();
}

// ------------------------------------------------------------------ fleurs
function fleurs(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const n = Math.round(m.to ?? 11), out = exitOf(t, len, 0.35); c.save(); c.globalAlpha *= clamp(t / 0.25) * (1 - out);
  for (let i = 0; i < n; i++) {
    const z = 0.6 + 0.7 * hash(i, 1), v = 250 + 170 * z, y = -160 - hash(i, 2) * 900 + v * (t + 1.6), x = hash(i, 3) * 1000 + 40 + 60 * Math.sin(t * (0.9 + hash(i, 4)) + i * 2), a = t * (0.6 + hash(i, 5)) * (i % 2 ? 1 : -1) + i, tip = 0.55 + 0.45 * Math.abs(Math.cos(t * 1.3 + i)); if (y > VH + 120) continue;
    c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z * tip); shadow(c, "rgba(3,7,16,0.35)", 16, 12); for (let p = 0; p < 7; p++) { c.save(); c.rotate((p / 7) * Math.PI * 2 + 0.15); const g = c.createLinearGradient(0, 0, 0, -78); g.addColorStop(0, "#F6E9A8"); g.addColorStop(0.3, "#FFFFFF"); g.addColorStop(1, "#EFF3EA"); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-24, -26, -20, -70, 3, -80); c.bezierCurveTo(26, -66, 20, -26, 0, 0); c.fill(); flat(c); c.strokeStyle = "rgba(150,164,130,0.35)"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(-3, -42, 2, -70); c.stroke(); c.restore(); } c.fillStyle = "#F2C533"; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); c.fillStyle = "#D59A12"; for (let q = 0; q < 6; q++) { c.beginPath(); c.arc(Math.cos(q) * 5, Math.sin(q) * 5, 1.8, 0, 7); c.fill(); } c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ regards
/** two eyes in the dark: they glow as a possum's do in a headlamp */
function gaze(c: Ctx, x: number, y: number, r: number, open: number, lx: number, ly: number, a = 0) {
  if (open <= 0.02) return; c.save(); c.translate(x, y); c.rotate(a);
  for (const s of [-1, 1]) { c.save(); c.translate(s * r * 1.75, 0); c.scale(1, open); c.save(); c.globalCompositeOperation = "lighter"; const h = c.createRadialGradient(0, 0, 0, 0, 0, r * 3.4); h.addColorStop(0, "rgba(255,120,30,0.5)"); h.addColorStop(1, "rgba(255,90,10,0)"); c.fillStyle = h; c.beginPath(); c.arc(0, 0, r * 3.4, 0, 7); c.fill(); c.restore(); const g = c.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r); g.addColorStop(0, "#FFF6C8"); g.addColorStop(0.45, "#FFB52E"); g.addColorStop(1, "#D4470A"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.fillStyle = "#1A0A04"; c.beginPath(); c.ellipse(lx * r * 0.42, ly * r * 0.4, r * 0.3, r * 0.56, 0, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,0.9)"; c.beginPath(); c.arc(lx * r * 0.42 - r * 0.24, ly * r * 0.4 - r * 0.28, r * 0.13, 0, 7); c.fill(); c.restore(); }
  c.restore();
}
function regards(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const M = m.marks ?? [0.4], P = m.data ?? [], out = exitOf(t, len, 0.18); c.save(); behind(c, m, t, VH);
  for (let i = 0; i * 3 + 2 < P.length; i++) { const a = t - (M[i] ?? 0.4 + i * 0.3), blink = Math.min(1, Math.abs(((a + hash(i, 1) * 2.2) % (1.9 + hash(i, 2))) - 0.09) / 0.09), look = 0.9 * Math.sin(t * 0.9 + i * 2.1); gaze(c, P[i * 3] * VW + 5 * Math.sin(t * 1.4 + i), P[i * 3 + 1] * VH + 4 * Math.sin(t * 1.9 + i * 2), P[i * 3 + 2], easeOut(a / 0.16) * blink * (1 - out), look, 0.55, 0.07 * Math.sin(i * 3 + t * 0.7)); }
  c.restore();
}

// ------------------------------------------------------------------ metre
function metre(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const T1 = mark(m, 0, 0.9), S = m.size, out = easeIn(exitOf(t, len, 0.24)), X0 = 92, X1 = 988, one = (X1 - X0) / 100, y = m.y * VH + out * 900, inn = easeOutExpo(t / 0.4), to = m.to ?? 95, v = lerp(4, to, easeOutExpo((t - 0.12) / Math.max(0.3, T1 - 0.12))), h = 92 * S; c.save(); c.translate((1 - inn) * -900, 0);
  // the beast, as long as the tape says
  const D = (to * one) / 0.62, dh = D * 0.56, px = Math.round(D * U), py = Math.round(dh * U), at = possum({ t, near: false, blink: clamp(1 - Math.abs(((t + 0.6) % 1.7) - 0.09) / 0.09), sniff: 0.6 }, px, py), grow = spring(t - 0.18, 11, 0.62); if (at && grow > 0.01) { c.save(); c.translate(X0 + (to * one) / 2, y - h / 2 + 4); c.scale(grow, grow); shadow(c, "rgba(0,0,0,0.6)", 30, 10); c.drawImage(at, 0, 0, px, py, -D * 0.5, -dh * 0.712, D, dh); flat(c); c.restore(); }
  // the tape: yellow, its marks, its hook at the end
  shadow(c, "rgba(0,0,0,0.6)", 26, 12); const e = X0 + v * one; c.fillStyle = "#FFC928"; c.fillRect(X0 - 60, y - h / 2, e - X0 + 60, h); flat(c); let g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, "rgba(255,255,255,0.45)"); g.addColorStop(0.3, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(120,70,0,0.35)"); c.fillStyle = g; c.fillRect(X0 - 60, y - h / 2, e - X0 + 60, h); c.save(); c.beginPath(); c.rect(X0 - 60, y - h / 2, e - X0 + 60, h); c.clip(); c.fillStyle = "#1B1406"; c.textAlign = "center"; c.textBaseline = "alphabetic"; for (let i = 0; i <= 100; i++) { const L = i % 10 === 0 ? 40 : i % 5 === 0 ? 30 : 18; c.fillRect(X0 + i * one - 1.6, y - h / 2, 3.2, L * S); if (i % 10 === 0 && i) { font(c, 31 * S, 900, 98); c.fillText(String(i), X0 + i * one, y + h / 2 - 12 * S); } } c.restore(); c.fillStyle = "#C9D1DC"; c.fillRect(e - 4, y - h / 2 - 6, 13, h + 30); 
  // the case, on the left
  shadow(c, "rgba(0,0,0,0.6)", 26, 12); g = c.createLinearGradient(0, y - 130, 0, y + 90); g.addColorStop(0, "#FF8A3A"); g.addColorStop(1, "#C9480A"); c.fillStyle = g; rr(c, -90, y - 128 * S, 172, 196 * S, 40); c.fill(); flat(c); c.lineWidth = 6; c.strokeStyle = "rgba(255,255,255,0.5)"; c.stroke();
  const q = t - T1, [f, en] = parts(m.text ?? ""); if (q > -0.1 && f) { c.save(); c.translate(540, y + 152 * S); const p = spring(q + 0.1, 14, 0.55); c.scale(p, p); font(c, 92 * S, 900, 110); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, f, 0, 0, 92 * S, 11 * S); if (en) { font(c, 36 * S, 750, 106); c.lineJoin = "round"; c.lineWidth = 9; c.strokeStyle = "rgba(6,10,20,0.8)"; c.strokeText(en, 0, 50 * S); c.fillStyle = "#FFC63D"; c.fillText(en, 0, 50 * S); } c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ griffes
function griffes(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const src = whole(c, U, VH); if (!src) return; const T0 = mark(m, 0, 0.2), q = t - T0, n = 4, out = easeInOut(exitOf(t, len, 0.3)), jolt = 26 * ring(q, 42, 9); if (q <= 0) return; c.save(); if (Math.abs(jolt) > 0.4) c.drawImage(src, 0, 0, src.width, src.height, -30 + jolt, -30 + jolt * 0.6, VW + 60, VH + 60);
  // each cut: from the top right to the bottom left, wide in the middle, torn edges
  for (let i = 0; i < n; i++) {
    const a = q - i * 0.028, go = easeOut(a / 0.16); if (go < 0.12) continue; const X0 = 1010 - i * 205 + 40 * hash(i, 1), Y0 = VH * (0.1 + 0.035 * i), X1 = 470 - i * 175, Y1 = VH * (0.79 + 0.04 * Math.sin(i * 1.7)), wide = (58 + 26 * Math.sin(i * 2.2 + 1)) * (1 - out) * (0.72 + 0.28 * spring(a - 0.1, 14, 0.4)) * Math.min(1, go * 1.15), N = 26, L: V2[] = [], R: V2[] = [];
    for (let j = 0; j <= N; j++) { const u = (j / N) * go, w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, (j / N) * 0.96 + 0.02)), 0.62), bend = 70 * Math.sin(u * 3.0 + i * 0.3), x = lerp(X0, X1, u) + bend, y = lerp(Y0, Y1, u), dx = X1 - X0, dy = Y1 - Y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; L.push([x + nx * (w + 9 * (hash(j, i + 3) - 0.5)), y + ny * w]); R.push([x - nx * (w + 9 * (hash(j, i + 9) - 0.5)), y - ny * w]); }
    const path = () => { c.beginPath(); L.forEach((p, j) => (j ? c.lineTo(...p) : c.moveTo(...p))); for (let j = N; j >= 0; j--) c.lineTo(...R[j]); c.closePath(); };
    shadow(c, "rgba(0,0,0,0.75)", 30, 6); path(); c.fillStyle = "#EDEFF2"; c.fill(); flat(c); c.lineWidth = 13 * (1 - out); c.strokeStyle = "#F6F8FA"; c.lineJoin = "round"; c.stroke(); c.save(); path(); c.clip(); const g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#1C0905"); g.addColorStop(1, "#050304"); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    // behind the picture, something is looking
    const e = clamp((q - 0.35) / 0.2) * Math.min(1, Math.abs(((q + 0.5) % 1.35) - 0.08) / 0.08); gaze(c, (m.at?.[0] ?? 0.46) * VW + 8 * Math.sin(t * 2), (m.at?.[1] ?? 0.46) * VH, 118, e, 0.7 * Math.sin(t * 1.7), 0.3, 0.05); c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ museau
function museau(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const T1 = mark(m, 0, 0.7), D = 960 * m.size, dh = D * 1.5, px = Math.round(D * U), py = Math.round(dh * U), inn = spring(t, 9, 0.66), out = easeIn(exitOf(t, len, 0.2)), nx = (m.at?.[0] ?? 0.55) * VW, ny = (m.at?.[1] ?? 0.55) * VH, creep = 16 * Math.sin(t * 7) * Math.exp(-t * 0.6), at = possum({ t, near: true, blink: clamp(1 - Math.abs(((t + 0.9) % 1.6) - 0.08) / 0.08), sniff: 1 }, px, py); if (!at) return;
  // (his nose sits at 0.775, 0.533 of his picture; the picture is tall, so his feet are in it)
  const dx = (1 - inn) * -1050 - out * 1100 + creep; c.save(); c.translate(nx + dx, ny); shadow(c, "rgba(0,0,0,0.75)", 44, 16); c.drawImage(at, 0, 0, px, py, -D * 0.775, -dh * 0.533, D, dh); flat(c); c.restore();
  // how close: a dimension line, as on a plan
  const q = t - T1, [f, e] = parts(m.text ?? "1 CM"); if (q > 0 && out <= 0.02) { const p = spring(q, 16, 0.5), gap = 58, x = nx + 12, y = ny - 150; c.save(); c.lineCap = "round"; c.strokeStyle = "#FFFFFF"; c.lineWidth = 7; shadow(c, "rgba(0,0,0,0.7)", 12, 3); c.beginPath(); for (const s of [0, gap]) { c.moveTo(x + s, y - 34 * p); c.lineTo(x + s, y + 190 * p); } c.stroke(); c.strokeStyle = "#FF6B12"; c.beginPath(); c.moveTo(x - 70, y); c.lineTo(x - 8, y); c.moveTo(x - 26, y - 15); c.lineTo(x - 7, y); c.lineTo(x - 26, y + 15); c.moveTo(x + gap + 70, y); c.lineTo(x + gap + 8, y); c.moveTo(x + gap + 26, y - 15); c.lineTo(x + gap + 7, y); c.lineTo(x + gap + 26, y + 15); c.stroke(); flat(c); c.translate(clamp(x + gap / 2, 260, 820), y - 86); c.scale(p, p); font(c, 170, 900, 108); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, f, 0, 0, 170, 20); if (e) { font(c, 42, 800, 108); c.lineJoin = "round"; c.lineWidth = 10; c.strokeStyle = "rgba(6,10,20,0.85)"; c.strokeText(e, 0, -172); c.fillStyle = "#FFC63D"; c.fillText(e, 0, -172); } c.restore(); }
}

// ------------------------------------------------------------------ grains
/** the heap at the bottom, once it has all come down: its height at x (the author script knows it too: Claude comes out of it) */
export const heap = (x: number) => 84 + 330 * Math.exp(-Math.pow((x - 690) / 285, 2)) + 96 * Math.exp(-Math.pow((x - 170) / 230, 2));
interface Grain { x0: number; y0: number; go: number; T: number; x1: number; y1: number; c: number; r: number; title: boolean }
let couscous: { key: string; list: Grain[] } | null = null, bits: HTMLCanvasElement | null = null;
function cook(m: MotionLayer, VH: number): Grain[] {
  const M = m.marks ?? [], word = parts(m.text ?? "JOUR 3")[0], key = `${word}|${M.join()}|${VH}|${m.y}`; if (couscous?.key === key) return couscous.list; const FALL = M[0] ?? 5.6, P0 = M[1] ?? FALL + 0.3, P1 = M[2] ?? P0 + 1.3, G = 3300, k = document.createElement("canvas"); k.width = 540; k.height = 190; const g = k.getContext("2d", { willReadFrequently: true })!; units(1, VH); g.fillStyle = "#000"; font(g, 160, 900, 112); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(word, 270, 146, 482); const px = g.getImageData(0, 0, 540, 190).data, list: Grain[] = [], cy = m.y * VH; let n = 0;
  for (let j = 0; j < 190 / 4.1; j++) for (let i = 0; i < 540 / 4.7; i++) { const x = (i + (j % 2) * 0.5) * 4.7 + (hash(n, 1) - 0.5) * 1.9, y = j * 4.1 + (hash(n, 2) - 0.5) * 1.9; n++; if (px[(Math.min(189, Math.max(0, Math.round(y))) * 540 + Math.min(539, Math.max(0, Math.round(x)))) * 4 + 3] < 128) continue; list.push({ x0: x * 2, y0: cy + (y - 95) * 2, go: FALL + 0.44 * hash(n, 3) + 0.16 * (1 - y / 190), T: 0, x1: 0, y1: 0, c: Math.floor(hash(n, 4) * 5), r: 6.4 + 2 * hash(n, 5), title: true }); }
  // where they end: the heap's places, from the bottom up, but never one neat row after the other
  const spots: V2[] = []; for (let y = 3; y < 520; y += 8.2) for (let x = -6; x < VW + 10; x += 10.6) { const o = spots.length, X = x + (hash(o, 6) - 0.5) * 7; if (y < heap(X)) spots.push([X, y + (hash(o, 7) - 0.5) * 5]); } spots.sort((p, q) => p[1] + 90 * hash(Math.round(p[0] * 7), Math.round(p[1])) - q[1] - 90 * hash(Math.round(q[0] * 7), Math.round(q[1]))); const more = Math.max(0, spots.length - list.length); for (let i = 0; i < more; i++) list.push({ x0: 560 + 470 * hash(i, 8) + 90 * Math.sin(i * 0.02), y0: -30 - 160 * hash(i, 9), go: lerp(P0, P1, i / more) + 0.1 * hash(i, 10), T: 0, x1: 0, y1: 0, c: Math.floor(hash(i, 11) * 5), r: 6.2 + 2.2 * hash(i, 12), title: false });
  for (const q of list) q.T = Math.sqrt((2 * (VH - 200 - q.y0)) / G); list.sort((a, b) => a.go + a.T - b.go - b.T); list.forEach((q, i) => { const s = spots[i]; if (!s) { q.x1 = q.x0; q.y1 = VH + 60; } else { q.x1 = s[0]; q.y1 = VH - s[1]; } q.T = Math.sqrt((2 * Math.max(80, q.y1 - q.y0)) / G); }); couscous = { key, list }; return list;
}
function grains(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  if (typeof document === "undefined") return; const M = m.marks ?? [], FALL = M[0] ?? 5.6, POP = M[3] ?? 1e9, L = cook(m, VH), out = easeIn(exitOf(t, len, 0.16)), Z = 24; units(U, VH);
  if (!bits) { bits = document.createElement("canvas"); bits.width = Z * 5; bits.height = Z; const g = bits.getContext("2d")!; ["#F4CF78", "#E9B653", "#FFE4A6", "#DDA643", "#F8DC96"].forEach((k, i) => { const x = Z * (i + 0.5), y = Z / 2, q = g.createRadialGradient(x - 3.5, y - 4, 1, x, y, Z * 0.48); q.addColorStop(0, "#FFFBEA"); q.addColorStop(0.35, k); q.addColorStop(0.82, k); q.addColorStop(1, "#9A6A1E"); g.fillStyle = q; g.beginPath(); g.arc(x, y, Z * 0.47, 0, 7); g.fill(); }); }
  c.save(); if (out > 0) c.translate(0, out * 560);
  // a shade under the letters, so they read on leaves
  if (t < FALL + 0.35) { const [word, en] = parts(m.text ?? "JOUR 3"), a = 1 - clamp((t - FALL) / 0.3); c.save(); c.globalAlpha *= a; c.textAlign = "center"; c.textBaseline = "alphabetic"; font(c, 320, 900, 112); c.lineJoin = "round"; c.lineWidth = 34; c.strokeStyle = "rgba(24,14,4,0.62)"; shadow(c, "rgba(3,7,16,0.6)", 36, 14); c.strokeText(word, 540, m.y * VH + 102, 964); flat(c); c.fillStyle = "rgba(70,44,10,0.9)"; c.fillText(word, 540, m.y * VH + 102, 964); c.restore(); if (en) { c.save(); c.globalAlpha *= a; font(c, 50, 850, 114); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.lineWidth = 11; c.strokeStyle = "rgba(24,14,4,0.7)"; c.strokeText(en, 540, m.y * VH + 176); c.fillStyle = "#FFFFFF"; c.fillText(en, 540, m.y * VH + 176); c.restore(); } }
  const quake = t > POP - 0.5 && t < POP + 0.25 ? 5 * Math.sin(t * 90) * clamp((t - POP + 0.5) / 0.4) : 0;
  for (let i = 0; i < L.length; i++) {
    const g = L[i], a = t - g.go; let x = g.x0, y = g.y0, r = g.r; if (a <= 0) { if (!g.title) continue; if (t > FALL - 0.3) { x += 3 * (hash(i, 20) - 0.5) * clamp((t - FALL + 0.3) / 0.3) * Math.sin(t * 70 + i); } } else if (a >= g.T) { x = g.x1; y = g.y1; if (quake && x > 420) y += quake * hash(i, 21) * Math.exp(-Math.pow((x - 690) / 260, 2)); } else { const u = a / g.T; x = lerp(g.x0, g.x1, u * (2 - u)); y = lerp(g.y0, g.y1, u * u); r *= 1 + 0.1 * u; }
    c.drawImage(bits, g.c * Z, 0, Z, Z, x - r, y - r, r * 2, r * 2);
  }
  if (t > POP) burst(c, 690, VH - heap(690) + 30, t - POP, 60, 31, { v: 1700, g: 2600, life: 1.1, size: 10, colors: ["#F4CF78", "#FFE4A6", "#E9B653"] });
  c.restore();
}

// ------------------------------------------------------------------ sommeil
function paw(c: Ctx, r: number, col: string) { c.fillStyle = col; c.beginPath(); c.ellipse(0, r * 0.32, r * 0.62, r * 0.5, 0, 0, 7); c.fill(); for (let i = 0; i < 4; i++) { const a = -0.95 + i * 0.63; c.save(); c.translate(Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.66 + r * 0.14); c.rotate(a * 0.7); c.beginPath(); c.ellipse(0, 0, r * 0.2, r * 0.3, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-r * 0.08, -r * 0.26); c.lineTo(0, -r * 0.56); c.lineTo(r * 0.08, -r * 0.26); c.closePath(); c.fill(); c.restore(); } }
function sommeil(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, W = 960 * S, H = 420 * S, T0 = mark(m, 0, 0.4), T1 = mark(m, 1, 2.2), P = m.data ?? [0.2, 0.42, 0.6, 0.8], inn = spring(t, 12, 0.64), out = easeIn(exitOf(t, len, 0.24)), [h1, h2] = parts(m.text ?? ""), [q1, q2] = parts(m.sub ?? ""), go = clamp((t - T0) / (T1 - T0)); c.save(); c.translate(540, m.y * VH - (1 - inn) * 640 - out * 660); c.rotate(-0.014); shadow(c, "rgba(3,7,16,0.55)", 46, 20); rr(c, -W / 2, -H / 2, W, H, 40 * S); let g = c.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, "#1B1E4A"); g.addColorStop(1, "#090B22"); c.fillStyle = g; c.fill(); flat(c); c.lineWidth = 3; c.strokeStyle = "rgba(255,255,255,0.22)"; c.stroke(); c.save(); rr(c, -W / 2, -H / 2, W, H, 40 * S); c.clip(); for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.12 + 0.3 * hash(i, 1) * (0.6 + 0.4 * Math.sin(t * 3 + i))})`; c.beginPath(); c.arc((hash(i, 2) - 0.5) * W, (hash(i, 3) - 0.5) * H, 1 + 2 * hash(i, 4), 0, 7); c.fill(); }
  c.translate(W / 2 - 86 * S, -H / 2 + 74 * S); c.fillStyle = "#FFE9A8"; c.beginPath(); c.arc(0, 0, 34 * S, 0, 7); c.fill(); c.fillStyle = "#1A1D48"; c.beginPath(); c.arc(15 * S, -9 * S, 29 * S, 0, 7); c.fill(); c.restore();
  c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 42 * S, 900, 112); c.fillStyle = "#FFFFFF"; c.fillText(h1, -W / 2 + 42 * S, -H / 2 + 66 * S); font(c, 28 * S, 600, 104); c.fillStyle = "rgba(205,214,255,0.8)"; c.fillText(h2, -W / 2 + 42 * S, -H / 2 + 104 * S);
  // awake at the top, asleep at the bottom: he never stays down
  const X0 = -W / 2 + 60 * S, X1 = W / 2 - 60 * S, top = -44 * S, bot = 108 * S, y = (u: number) => { let d = easeInOut(u / 0.09); for (const p of P) d *= 1 - Math.exp(-Math.pow((u - p) / 0.02, 2)); d *= 1 - easeInOut((u - 0.95) / 0.05); const deep = 0.8 + 0.2 * Math.sin(u * 23); return lerp(top, bot, d * deep); }, line = () => { c.beginPath(); for (let i = 0; i <= 150; i++) { const u = (i / 150) * go; if (i) c.lineTo(lerp(X0, X1, u), y(u)); else c.moveTo(X0, y(0)); } };
  c.strokeStyle = "rgba(255,255,255,0.16)"; c.lineWidth = 2; for (const q of [top, (top + bot) / 2, bot]) { c.beginPath(); c.moveTo(X0, q); c.lineTo(X1, q); c.stroke(); } if (go > 0) { line(); c.lineTo(lerp(X0, X1, go), bot + 20 * S); c.lineTo(X0, bot + 20 * S); c.closePath(); g = c.createLinearGradient(0, top, 0, bot); g.addColorStop(0, "rgba(124,92,255,0.05)"); g.addColorStop(1, "rgba(124,92,255,0.6)"); c.fillStyle = g; c.fill(); line(); c.lineJoin = c.lineCap = "round"; c.strokeStyle = "#A99BFF"; c.lineWidth = 9 * S; c.stroke(); }
  P.forEach((p, i) => { const a = (go - p) * (T1 - T0), k = spring(a, 17, 0.45); if (a <= 0) return; c.save(); c.translate(lerp(X0, X1, p), top - 34 * S); c.rotate(0.25 * Math.sin(i * 2)); c.scale(k, k); shadow(c, "rgba(0,0,0,0.5)", 12, 5); c.fillStyle = C.orange; c.beginPath(); c.arc(0, 0, 38 * S, 0, 7); c.fill(); flat(c); paw(c, 25 * S, "#FFFFFF"); c.restore(); });
  const e = t - T1 + 0.1; if (e > 0 && q1) { const k = spring(e, 15, 0.5); c.save(); c.translate(0, H / 2 - 38 * S); c.scale(lerp(1.5, 1, k), lerp(1.5, 1, k)); c.globalAlpha *= clamp(e / 0.08); font(c, 40 * S, 900, 110); c.textAlign = "left"; const a = c.measureText(q1).width; font(c, 28 * S, 650, 104); const b = q2 ? c.measureText(q2).width + 20 * S : 0; c.fillStyle = "#FFB27A"; font(c, 40 * S, 900, 110); c.fillText(q1, -(a + b) / 2, 12 * S); font(c, 28 * S, 650, 104); c.fillStyle = "rgba(205,214,255,0.85)"; if (q2) c.fillText(q2, -(a + b) / 2 + a + 20 * S, 11 * S); c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ ferry
function ferry(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const [x, y, s] = held(m, t, VH), out = exitOf(t, len, 0.18), k = spring(t, 15, 0.6), w = 128 * s, h = 62 * s, [a1, a2] = parts(m.text ?? ""), [b1, b2] = parts(m.sub ?? ""), lx = clamp(m.x * VW, 300, 780), ly = m.y * VH; c.save(); c.globalAlpha *= (1 - out) * clamp(t / 0.08);
  // corners round the ship, a line to its label
  c.strokeStyle = "#FF6B12"; c.lineWidth = 8; c.lineCap = "round"; c.lineJoin = "round"; const e = lerp(2.2, 1, k), W = w * e, H = h * e, q = 0.32 * Math.min(W, H) + 12; shadow(c, "rgba(3,7,16,0.6)", 10, 3); c.beginPath(); for (const i of [-1, 1]) for (const j of [-1, 1]) { c.moveTo(x + i * W, y + j * H - j * q); c.lineTo(x + i * W, y + j * H); c.lineTo(x + i * W - i * q, y + j * H); } c.stroke(); const g = easeOut((t - 0.15) / 0.25); if (g > 0) { c.lineWidth = 5; c.strokeStyle = "#FFFFFF"; c.beginPath(); c.moveTo(x, y - H - 6); c.lineTo(lerp(x, lx, g), lerp(y - H - 6, ly + 74, g)); c.stroke(); } flat(c);
  const p = spring(t - 0.28, 15, 0.6); if (p > 0.01) { c.translate(lx, ly); c.scale(p, p); font(c, 52, 900, 108); const wa = c.measureText(a1).width; font(c, 33, 700, 104); const wb = c.measureText(b1).width, B = Math.max(wa, wb) + 88; shadow(c, "rgba(3,7,16,0.5)", 30, 14); c.fillStyle = "#FFFFFF"; rr(c, -B / 2, -80, B, 158, 26); c.fill(); flat(c); c.fillStyle = C.orange; c.save(); rr(c, -B / 2, -80, B, 158, 26); c.clip(); c.fillRect(-B / 2, -80, 18, 158); c.restore(); c.textAlign = "center"; c.textBaseline = "alphabetic"; font(c, 52, 900, 108); c.fillStyle = "#101826"; c.fillText(a1, 8, -18); font(c, 33, 750, 104); c.fillStyle = "#D9480A"; c.fillText(b1, 8, 24); if (b2 || a2) { font(c, 27, 600, 102); c.fillStyle = "rgba(16,24,38,0.62)"; c.fillText(b2 || a2, 8, 58); } }
  c.restore();
}

// ------------------------------------------------------------------ aura
function aura(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const q = m.mask?.[Math.min((m.mask?.length ?? 1) - 1, Math.max(0, Math.floor(t * 30 + 0.01)))]; if (!q || q.length < 16) return; const T0 = mark(m, 0, 0.3), T1 = mark(m, 1, 1.5), OFF = mark(m, 2, len - 0.4), n = q.length / 2, on = easeOut((t - T0) / 0.35), boost = spring(t - T1, 12, 0.4), dead = clamp((t - OFF) / 0.16), sputter = dead > 0 ? (1 - dead) * (hash(Math.floor(t * 30)) > 0.4 ? 1 : 0.2) : 1, P = on * (0.62 + 0.5 * clamp(boost, 0, 1.2)) * sputter; let mx = 0, my = 0, area = 0; for (let i = 0; i < n; i++) { mx += q[i * 2]; my += q[i * 2 + 1]; const j = (i + 1) % n; area += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]; } mx /= n; my /= n; const side = area > 0 ? 1 : -1;
  c.save(); behind(c, m, t, VH);
  if (P > 0.02) {
    const wob = (x: number, y: number, o: number) => 0.5 + 0.5 * Math.sin(x * 0.021 * o + y * 0.013 * o + t * (15 + 4 * o)) * Math.sin(x * 0.011 - y * 0.027 * o - t * (11 + 3 * o)); // flames: from his outline, outwards and up
    const flame = (L: number, base: number, col: string | CanvasGradient) => { c.beginPath(); let first = true; const pts: V2[] = []; for (let i = 0; i < n; i++) for (const f of [0, 0.5]) { const j = (i + 1) % n, x = lerp(q[i * 2], q[j * 2], f), y = lerp(q[i * 2 + 1], q[j * 2 + 1], f), dx = q[j * 2] - q[i * 2], dy = q[j * 2 + 1] - q[i * 2 + 1], l = Math.hypot(dx, dy) || 1, nx = (dy / l) * side, ny = (-dx / l) * side, up = clamp(0.35 - ny * 0.75, 0, 1), tip = f ? 1 : 0, len2 = (base + tip * L * (0.35 + 0.65 * wob(x, y, 1)) * (0.35 + 0.65 * up)) * P; pts.push([x + nx * len2 * 0.8, y + ny * len2 * 0.5 - tip * len2 * 0.75]); } pts.forEach((p, i) => { const e = pts[(i + 1) % pts.length], hx = (p[0] + e[0]) / 2, hy = (p[1] + e[1]) / 2; if (first) { c.moveTo(hx, hy); first = false; } else c.quadraticCurveTo(p[0], p[1], hx, hy); }); c.closePath(); c.fillStyle = col; c.fill(); };
    const G = c.createRadialGradient(mx, my, 120, mx, my, 1000); G.addColorStop(0, `rgba(255,140,20,${0.5 * P})`); G.addColorStop(1, "rgba(255,120,10,0)"); c.fillStyle = G; c.fillRect(0, 0, VW, VH); flame(330, 46, "rgba(232,68,6,0.62)"); flame(236, 34, "rgba(255,138,20,0.86)"); flame(150, 22, "rgba(255,206,52,0.95)"); flame(78, 12, "rgba(255,250,224,0.97)");
    // lines of force, sparks going up
    c.lineCap = "round"; for (let i = 0; i < 26; i++) { const u = (t * (0.9 + 0.8 * hash(i, 1)) + hash(i, 2)) % 1, x = mx + (hash(i, 3) - 0.5) * 980, y = lerp(my + 700, my - 900, u), L = (70 + 130 * hash(i, 4)) * P; c.strokeStyle = `rgba(255,${170 + 70 * hash(i, 5)},60,${0.85 * Math.sin(u * 3.14) * P})`; c.lineWidth = 4 + 6 * hash(i, 6); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - L); c.stroke(); }
    const bolt = Math.floor(t * 12); if (hash(bolt, 7) > 0.45) { const i0 = Math.floor(hash(bolt, 8) * n); let x = q[i0 * 2], y = q[i0 * 2 + 1]; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (hash(bolt * 7 + j, 9) - 0.5) * 150; y -= 30 + 70 * hash(bolt * 7 + j, 10); c.lineTo(x, y); } c.strokeStyle = "rgba(255,255,255,0.95)"; c.lineWidth = 9 * P; c.stroke(); c.strokeStyle = "rgba(120,200,255,0.8)"; c.lineWidth = 4 * P; c.stroke(); }
  }
  // it blew: smoke
  if (t > OFF) { const a = t - OFF; for (let i = 0; i < 18; i++) { const j = Math.floor(hash(i, 12) * n), x = q[j * 2] + (hash(i, 13) - 0.5) * 60, y = Math.min(q[j * 2 + 1], VH * 0.8) - 240 * a * (0.6 + hash(i, 14)), r = (40 + 190 * easeOut(a / 0.8)) * (0.6 + 0.6 * hash(i, 15)); c.fillStyle = `rgba(40,40,46,${0.42 * clamp(a / 0.06) * (1 - clamp(a / 1.4))})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
  c.restore(); if (t > OFF) burst(c, mx, my - 200, t - OFF, 40, 17, { v: 1900, g: 1600, life: 0.7, size: 11, colors: ["#FFFFFF", "#FFC63D", "#FF6B12"], streak: true });
}

// ------------------------------------------------------------------ paupieres
function paupieres(c: Ctx, m: MotionLayer, VH: number, t: number) {
  const D = m.data ?? []; if (D.length < 4) return; let k = D[1]; for (let i = 0; i + 3 < D.length; i += 2) if (t >= D[i]) k = lerp(D[i + 1], D[i + 3], easeInOut((t - D[i]) / Math.max(0.01, D[i + 2] - D[i]))); if (k <= 0.004) return;
  // two lids with their lashes, darker as they come together
  c.save(); c.fillStyle = `rgba(20,4,10,${0.4 * k * k})`; c.fillRect(0, 0, VW, VH); const mid = VH * 0.53, up = lerp(-140, mid + 4, k), low = lerp(VH + 120, mid - 4, k), bow = 230 * (1 - 0.72 * k), lid = (y: number, b: number, top: boolean) => { c.beginPath(); c.moveTo(-40, top ? -60 : VH + 60); c.lineTo(-40, y + b); c.quadraticCurveTo(540, y - b * (top ? 1 : 1), VW + 40, y + b); c.lineTo(VW + 40, top ? -60 : VH + 60); c.closePath(); };
  for (const top of [true, false]) { const y = top ? up : low, b = top ? bow : -bow * 0.7; lid(y, b, top); shadow(c, "rgba(0,0,0,0.65)", 60, top ? 20 : -20); const g = c.createLinearGradient(0, top ? y - 700 : y, 0, top ? y : y + 700); const A = "#140A0C", B = "#4A2B26"; g.addColorStop(0, top ? A : B); g.addColorStop(1, top ? B : A); c.fillStyle = g; c.fill(); flat(c); c.lineWidth = 14; c.strokeStyle = "#0B0506"; c.beginPath(); c.moveTo(-40, y + b); c.quadraticCurveTo(540, y - b, VW + 40, y + b); c.stroke(); c.lineCap = "round"; for (let i = 0; i < 22; i++) { const u = (i + 0.5) / 22, x = lerp(-40, VW + 40, u), yy = (1 - u) * (1 - u) * (y + b) + 2 * u * (1 - u) * (y - b) + u * u * (y + b), L = (top ? 92 : 48) * (0.8 + 0.35 * hash(i, 3)), s = (u - 0.5) * 1.5; c.lineWidth = top ? 9 : 6; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + s * L * 0.2, yy + (top ? 1 : -1) * L * 0.7, x + s * L, yy + (top ? 1 : -1) * L); c.stroke(); } }
  c.restore();
}

// ------------------------------------------------------------------ egaliseur
function egaliseur(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const D = m.data ?? [], n = Math.round(m.to ?? 14); if (D.length < n) return; const F = Math.floor(D.length / n), f = clamp(t * 30, 0, F - 1), i0 = Math.floor(f), i1 = Math.min(F - 1, i0 + 1), [, y] = held(m, t, VH), inn = easeOutExpo(t / 0.4), out = easeIn(exitOf(t, len, 0.25)), w = VW / n; c.save(); behind(c, m, t, VH);
  for (let i = 0; i < n; i++) { const v = (lerp(D[i0 * n + i], D[i1 * n + i], f - i0) / 100) * inn * (1 - out); let peak = 0; for (let j = 0; j < 14; j++) { const q = i0 - j; if (q >= 0) peak = Math.max(peak, D[q * n + i] / 100 - 0.0045 * j * j); } const h = 26 + v * y * 0.86 * m.size, x = i * w + 7, bw = w - 14, g = c.createLinearGradient(0, y - y * 0.8 * m.size, 0, y + 40); g.addColorStop(0, "#7C46F0"); g.addColorStop(0.45, "#FF4D6A"); g.addColorStop(0.8, "#FF8A1E"); g.addColorStop(1, "rgba(255,190,60,0)"); c.globalAlpha = 0.93 * (1 - out); shadow(c, "rgba(3,7,16,0.35)", 18, 4); c.fillStyle = g; rr(c, x, y - h, bw, h + 46, 14); c.fill(); flat(c); c.fillStyle = "#FFFFFF"; rr(c, x, y - 26 - peak * inn * y * 0.86 * m.size - 26, bw, 13, 6); c.fill(); }
  c.restore();
}

// ------------------------------------------------------------------ arrivee
function arrivee(c: Ctx, U: number, m: MotionLayer, VH: number, t: number, len: number) {
  const CUT = mark(m, 0, 1.8), q = t - CUT, [f, e] = parts(m.text ?? ""), near = easeInOut(t / Math.max(0.3, CUT)), z = lerp(0.72, 1.06, near), H = 150 * z, Y = lerp(0.56, m.y, near) * VH, inn = easeOutExpo(t / 0.45), out = exitOf(t, len, 0.15), W = 1240, s = sheet(5, Math.round(W * U), Math.round(150 * U)); if (!s) return; const [kc, g] = s;
  // the ribbon's cloth, its words twice
  g.setTransform(U, 0, 0, U, 0, 0); g.clearRect(0, 0, W, 150); let q0 = g.createLinearGradient(0, 0, 0, 150); q0.addColorStop(0, "#FF8A3A"); q0.addColorStop(1, "#E9560A"); g.fillStyle = q0; g.fillRect(0, 0, W, 150); g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, 12); g.fillRect(0, 138, W, 12); font(g, 74, 900, 110); g.textAlign = "center"; g.textBaseline = "alphabetic"; const wd = g.measureText(f).width, k = Math.min(1, 1000 / wd); g.save(); g.translate(W / 2, 82); g.scale(k, k); g.fillText(f, 0, 0); g.restore(); font(g, 34, 750, 108); g.fillStyle = "#FFE7C2"; g.fillText(e, W / 2, 124);
  c.save(); c.globalAlpha *= 1 - out; c.translate((1 - inn) * 1200, 0); const N = 62, half = (side: number) => { for (let i = 0; i < N; i++) { const u = i / N, left = u < 0.5; if (q > 0 && left !== side < 0) continue; const x0 = -80 + u * W, belly = 64 * z * 4 * u * (1 - u); let x = x0, y = Y + belly + 9 * Math.sin(u * 13 - t * 9), sx = W / N + 1.5, sh = H, a = 0; if (q > 0) { const free = left ? u * 2 : (1 - u) * 2, fly = easeOut(q / 0.9); x += side * 900 * easeIn(q / 0.85) - side * free * 120 * fly; y += -260 * free * Math.sin(Math.min(3.1, q * 3.4)) + 900 * q * q * (0.35 + 0.4 * free) + 60 * free * Math.sin(u * 22 + t * 17); a = side * free * 0.7 * Math.sin(q * 5 + u * 6); sx *= 1 - 0.25 * free * fly; sh *= 1 - 0.3 * free * Math.abs(Math.sin(q * 6 + u * 9)); } c.save(); c.translate(x + sx / 2, y); c.rotate(a); c.drawImage(kc, u * kc.width, 0, kc.width / N, kc.height, -sx / 2, -sh / 2, sx + 1, sh); c.fillStyle = `rgba(0,0,0,${0.14 + 0.14 * Math.sin(u * 13 - t * 9)})`; c.fillRect(-sx / 2, -sh / 2, sx + 1, sh); c.restore(); } }; shadow(c, "rgba(3,7,16,0)", 0, 0); half(-1); if (q > 0) half(1); c.restore();
  if (q > 0) for (let i = 0; i < 2; i++) burst(c, 300 + i * 480, Y - 40, q, 60, 13 + i * 7, { v: 2500, g: 1300, life: 1.7, size: 17, colors: ["#FF6B12", "#FFC63D", "#FFFFFF", "#5CD6E6", "#7C46F0"] });
}

// ------------------------------------------------------------------ sacs
function sacs(c: Ctx, U: number, m: MotionLayer, VH: number, t: number) {
  const D = m.data ?? [], M = m.marks ?? [], spots: [number, number, number][] = []; for (let i = 0; i + 2 < D.length; i += 3) spots.push([D[i], D[i + 1], D[i + 2]]); const k = 0.72, W = Math.round(VW * U * k), H = Math.round(VH * U * k), at = sacks({ t, marks: M, spots, high: VH }, W, H); if (!at) return; let jolt = 0; for (const h of M) jolt += 7 * ring(t - h, 48, 12); c.save(); behind(c, m, t, VH); shadow(c, "rgba(3,7,16,0.6)", 30, 12); c.drawImage(at, 0, 0, W, H, 0, jolt, VW, VH); flat(c); c.restore();
}

// ------------------------------------------------------------------ avis
function avis(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, L = m.items ?? [], M = m.marks ?? [], out = easeIn(exitOf(t, len, 0.24)), W = 930 * S, H = 206 * S; L.forEach((s, i) => {
    const [who, fr, en, stars = "5"] = s.split("|").map((q) => q.trim()), a = t - (M[i] ?? 0.2 + i * 0.8), k = spring(a, 13, 0.58); if (a <= 0) return; const y = m.y * VH + i * (H + 22 * S), side = i % 2 ? 1 : -1; c.save(); c.translate(540 + side * ((1 - k) * 1100 + out * 1200), y); c.rotate(side * 0.013 + 0.02 * ring(a, 13, 5)); shadow(c, "rgba(3,7,16,0.5)", 36, 16); rr(c, -W / 2, -H / 2, W, H, 34 * S); c.fillStyle = "#FFFFFF"; c.fill(); flat(c);
    // the fly's picture
    c.save(); c.translate(-W / 2 + 96 * S, 0); c.beginPath(); c.arc(0, 0, 66 * S, 0, 7); c.fillStyle = ["#FFB27A", "#8FD6C4", "#C9B6FF"][i % 3]; c.fill(); c.rotate(-0.2 + 0.06 * Math.sin(t * 9 + i)); c.fillStyle = "rgba(255,255,255,0.75)"; for (const q of [-1, 1]) { c.save(); c.rotate(q * (0.7 + 0.16 * Math.sin(t * 40))); c.beginPath(); c.ellipse(0, -26 * S, 13 * S, 34 * S, 0, 0, 7); c.fill(); c.restore(); } c.strokeStyle = c.fillStyle = "#1C1714"; c.lineWidth = 4 * S; c.lineCap = "round"; for (const q of [-1, 1]) for (let j = 0; j < 3; j++) { c.beginPath(); c.moveTo(q * 10 * S, (-4 + j * 9) * S); c.lineTo(q * 32 * S, (-12 + j * 15) * S); c.lineTo(q * 38 * S, (4 + j * 15) * S); c.stroke(); } c.beginPath(); c.ellipse(0, 12 * S, 16 * S, 27 * S, 0, 0, 7); c.fill(); c.beginPath(); c.arc(0, -20 * S, 15 * S, 0, 7); c.fill(); c.fillStyle = "#E0301E"; for (const q of [-1, 1]) { c.beginPath(); c.arc(q * 9 * S, -24 * S, 7.5 * S, 0, 7); c.fill(); } c.restore();
    const X = -W / 2 + 190 * S; c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 29 * S, 750, 106); c.fillStyle = "rgba(20,30,50,0.6)"; c.fillText(who, X, -54 * S); const n = Number(stars) || 5; for (let j = 0; j < 5; j++) { const q = spring(a - 0.22 - j * 0.06, 18, 0.45), x = X + (330 + j * 47) * S; if (q <= 0) continue; c.save(); c.translate(x + 60 * S, -64 * S); c.scale(q, q); c.fillStyle = j < n ? "#FFB21E" : "#D5DCE8"; c.beginPath(); for (let p = 0; p < 10; p++) { const an = (p / 10) * Math.PI * 2 - Math.PI / 2, r = (p % 2 ? 9 : 21) * S; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.closePath(); c.fill(); c.restore(); }
    font(c, 48 * S, 900, 104); const w = c.measureText(fr).width, z = Math.min(1, (W - 230 * S) / w); c.save(); c.translate(X, 12 * S); c.scale(z, z); c.fillStyle = "#111827"; c.fillText(fr, 0, 0); c.restore(); font(c, 31 * S, 600, 102); c.fillStyle = "#C2480A"; c.fillText(en, X, 62 * S); c.restore();
  });
}

export function drawMotion9(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  if (!(KINDS9 as readonly string[]).includes(m.kind)) return false;
  const VH = H / u; units(u, VH); c.save(); c.scale(u, u);
  switch (m.kind) {
    case "redresse": redresse(c, VH, u, m, t, len); break; case "colis": colis(c, m, VH, t, len); break; case "ami": ami(c, m, VH, t, len); break; case "planche": planche(c, m, VH, t, len); break; case "emballe": emballe(c, u, m, VH, t, len); break;
    case "barre": barre(c, m, VH, t, len); break; case "fleurs": fleurs(c, m, VH, t, len); break; case "regards": regards(c, m, VH, t, len); break; case "metre": metre(c, u, m, VH, t, len); break; case "griffes": griffes(c, VH, u, m, t, len); break; case "museau": museau(c, u, m, VH, t, len); break;
    case "grains": grains(c, u, m, VH, t, len); break; case "sommeil": sommeil(c, m, VH, t, len); break; case "ferry": ferry(c, m, VH, t, len); break; case "aura": aura(c, m, VH, t, len); break; case "paupieres": paupieres(c, m, VH, t); break;
    case "egaliseur": egaliseur(c, m, VH, t, len); break; case "arrivee": arrivee(c, u, m, VH, t, len); break; case "sacs": sacs(c, u, m, VH, t); break; case "avis": avis(c, m, VH, t, len); break;
  }
  c.restore(); return true;
}
