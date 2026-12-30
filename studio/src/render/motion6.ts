// Motions that belong to the picture (30 December 2026, Ewan: "essaye d'innover un petit peu"): several of them hold on to the
// scenery while the camera moves (MotionLayer.track, made by atelier/suivre.py), and what walks in front of them stays in front
// (MotionLayer.mask).
//  - camper: a toy camper drives across the table he is filming (toy3d.ts)
//  - feux: a starting grid: red, red, red, go
//  - batons: days counted like a prisoner, scratched on the picture
//  - plante: a word (or a number counting) standing in the landscape, the people passing in front of it
//  - balise: rings of triangles leaving a real trail marker
//  - pipette: the colour of the water, picked in his own picture
//  - bazar: a word that falls again and again and piles up
//  - replay: the television's replay
//  - sandfly: the insect and its bite, from very close (toy3d.ts)

import type { MotionLayer } from "../types";
import { drawBot, FLOOR, poseAt } from "./bot";
import { C, clamp, lerp, easeOut, easeOutExpo, easeIn, easeInOut, spring, ring, hash, exitOf, mark, parts, font, shadow, flat, rr, tri, cascade, block, burst, units, spaced } from "./motion3";
import { camper as campervan, sandfly as macro } from "./toy3d";

type Ctx = CanvasRenderingContext2D;
const VW = 1080;
export const KINDS6 = ["camper", "feux", "batons", "plante", "balise", "pipette", "bazar", "replay", "sandfly"] as const;
/** these cover the picture entirely once open */
export const covers6 = (m: MotionLayer) => m.kind === "sandfly";

/** where the scenery went: [x, y, scale, angle] at t (30 a second) */
function hold(m: MotionLayer, t: number): [number, number, number, number] {
  const k = m.track, n = k ? Math.floor(k.length / 4) : 0; if (!k || !n) return [m.x * VW, NaN, 1, 0];
  const f = clamp(t * 30, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), q = f - i; return [0, 1, 2, 3].map((d) => lerp(k[i * 4 + d], k[j * 4 + d], q)) as [number, number, number, number];
}

let spare: HTMLCanvasElement | null = null;
/** a piece of what is already drawn (units of the frame), kept to be put back over what comes next */
function keep(c: Ctx, U: number, x: number, y: number, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  spare ??= document.createElement("canvas"); const W = Math.max(1, Math.ceil(w * U)), H = Math.max(1, Math.ceil(h * U)); if (spare.width !== W || spare.height !== H) { spare.width = W; spare.height = H; }
  const g = spare.getContext("2d"); if (!g) return null; g.clearRect(0, 0, W, H); g.drawImage(c.canvas, Math.round(x * U), Math.round(y * U), W, H, 0, 0, W, H); return spare;
}

// ------------------------------------------------------------------ camper
function camper(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const go = easeInOut(clamp((t - mark(m, 0, 0.9)) / Math.max(0.3, mark(m, 1, len - 0.8) - mark(m, 0, 0.9)))) * 0.94 + 0.02, W = Math.round(VW * U), H = Math.round(VH * U), at = campervan({ t, go, from: m.text ?? "", to: m.sub ?? "" }, W, H); if (!at) return;
  const [x, y, s, a] = hold(m, t), [ax, ay] = [(m.at?.[0] ?? 0.5) * VW, (m.at?.[1] ?? 0.75) * VH], out = exitOf(t, len, 0.18);
  c.save(); if (Number.isFinite(y)) { c.translate(x, y); c.rotate(a); c.scale(s, s); c.translate(-ax, -ay); } c.globalAlpha *= clamp(t / 0.12) * (1 - out);
  // (Claude rides on the roof: he is behind the rucksacks, so he comes first)
  const k = (at.k * VW * 0.2) / 216, up = spring(t - 1, 13, 0.55); if (up > 0.02) { c.save(); c.translate(at.x * VW, at.y * VH + (FLOOR + 9 - 118 * clamp(up, 0, 1.2) + 5 * Math.sin(t * 15)) * k); c.scale(k * (at.back < 0 ? -1 : 1), k); c.translate(0, -FLOOR); drawBot(c, poseAt([{ t: 0, act: "idle" }, { t: 1.4, act: "cheer" }, { t: 2.6, act: "dance" }], t), t, { bust: true, shadow: 0 }); c.restore(); }
  c.drawImage(at.canvas, 0, 0, W, H, 0, 0, VW, VH); c.restore();
}

// ------------------------------------------------------------------ feux
function feux(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, n = 3, go = mark(m, n, len - 0.9), after = t - go, out = easeIn(exitOf(t, len, 0.3)), drop = spring(t, 10, 0.55), w = 640 * S, h = 214 * S, y = lerp(-h - 60, m.y * VH, drop) - out * 700, a = 0.05 * ring(t - 0.12, 7, 1.9) + (after > 0 ? 0.045 * ring(after, 13, 3) : 0);
  c.save(); c.translate(m.x * VW, -40); c.rotate(a); c.translate(0, y + 40);
  for (const x of [-w * 0.36, w * 0.36]) { c.strokeStyle = "#0B1220"; c.lineWidth = 11 * S; c.beginPath(); c.moveTo(x, -y - 60); c.lineTo(x, -h / 2); c.stroke(); c.strokeStyle = "#3C4A66"; c.lineWidth = 4 * S; c.stroke(); }
  shadow(c, "rgba(3,7,15,0.6)", 44, 20); rr(c, -w / 2, -h / 2, w, h, 40 * S); let g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#26334D"); g.addColorStop(1, "#0D1526"); c.fillStyle = g; c.fill(); flat(c); c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 4 * S; rr(c, -w / 2 + 5 * S, -h / 2 + 5 * S, w - 10 * S, h - 10 * S, 36 * S); c.stroke();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 196 * S, r = 76 * S, on = t - mark(m, i, 0.3 + i * 0.5), green = after > 0, lit = green || on > 0, q = green ? after : on, pop = lit ? 1 + 0.13 * Math.exp(-9 * Math.max(0, q)) : 1;
    c.save(); c.translate(x, 0); c.fillStyle = "#050A14"; c.beginPath(); c.arc(0, 0, r + 9 * S, 0, 7); c.fill(); c.scale(pop, pop);
    const [hi, mid, lo] = green ? ["#EAFFE4", "#4BE36A", "#0C8F35"] : lit ? ["#FFE3D8", "#FF4A2B", "#B81202"] : ["#3A2A30", "#2A1D24", "#190F15"];
    if (lit) shadow(c, green ? "rgba(70,255,120,0.95)" : "rgba(255,60,30,0.95)", (54 + 60 * Math.exp(-6 * Math.max(0, q))) * S); g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.06, 0, 0, r); g.addColorStop(0, hi); g.addColorStop(0.42, mid); g.addColorStop(1, lo); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); flat(c);
    c.fillStyle = `rgba(255,255,255,${lit ? 0.55 : 0.1})`; c.beginPath(); c.ellipse(-r * 0.32, -r * 0.44, r * 0.3, r * 0.15, -0.6, 0, 7); c.fill();
    c.fillStyle = "rgba(6,11,22,0.94)"; c.beginPath(); c.arc(0, 0, r + 15 * S, Math.PI * 1.08, Math.PI * 1.92); c.arc(0, 8 * S, r + 1 * S, Math.PI * 1.92, Math.PI * 1.08, true); c.closePath(); c.fill(); c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ batons
function batons(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const S = m.size, n = Math.min(20, Math.round(m.to ?? 9)), t0 = mark(m, 0, 0.15), every = mark(m, 1, 0.12), out = exitOf(t, len, 0.25), h = 216 * S, gap = 50 * S, boil = Math.floor(t * 9), groups = Math.ceil(n / 5), wide = groups * 4 * gap + (groups - 1) * 64 * S - gap, X = m.x * VW - wide / 2, Y = m.y * VH;
  // a stroke of chalk: thick, uneven, a little dust beside it
  const stroke = (x0: number, y0: number, x1: number, y1: number, k: number, seed: number, col: string) => {
    if (k <= 0) return; const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L, N = 14, w = 11 * S, side = (s: number) => Array.from({ length: N + 1 }, (_, i) => { const q = (i / N) * k, r = w * (0.72 + 0.5 * hash(i + seed * 31, s + 2 + (boil % 3))) * (q < 0.05 || q > k - 0.04 ? 0.6 : 1), b = 9 * S * Math.sin(q * 3 + seed) * 0.6; return [lerp(x0, x1, q) + nx * (s * r + b), lerp(y0, y1, q) + ny * (s * r + b)]; });
    const pts = [...side(1), ...side(-1).reverse()]; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); shadow(c, "rgba(5,10,22,0.75)", 18, 5); c.fillStyle = col; c.fill(); flat(c);
    c.fillStyle = col; for (let i = 0; i < 9; i++) { const q = hash(i, seed) * k, d = (hash(i, seed + 5) - 0.5) * 52 * S; c.globalAlpha *= 0.55; c.beginPath(); c.arc(lerp(x0, x1, q) + nx * d, lerp(y0, y1, q) + ny * d, 2.4 * S * hash(i, seed + 9) + 0.8, 0, 7); c.fill(); c.globalAlpha /= 0.55; }
  };
  c.save(); c.globalAlpha *= 1 - out; const last = Math.min(n - 1, Math.floor((t - t0) / every)); c.translate(0, 5 * ring(t - t0 - Math.max(0, last) * every, 60, 18));
  for (let i = 0; i < n; i++) { const a = (t - t0 - i * every) / 0.09, g = Math.floor(i / 5), j = i % 5, gx = X + g * (4 * gap + 64 * S); if (a <= 0) continue; if (j < 4) stroke(gx + j * gap + 8 * S * (hash(i, 7) - 0.5), Y - h / 2 + 12 * S * hash(i, 1), gx + j * gap + 10 * S * (hash(i, 3) - 0.5), Y + h / 2 - 12 * S * hash(i, 2), easeOut(a), i, "#F8F4E8"); else stroke(gx - 44 * S, Y + h * 0.3, gx + 3 * gap + 44 * S, Y - h * 0.3, easeOut(a), i, "#FF7A22"); }
  c.restore();
}

// ------------------------------------------------------------------ plante
function plante(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const [x, y, s, a] = hold(m, t), S = m.size * s, [fr, en] = parts(m.text), num = m.to !== undefined, t0 = mark(m, 0, 0.05), t1 = mark(m, 1, 0.9), out = easeIn(exitOf(t, len, 0.26));
  const v = num ? (m.to as number) * easeOutExpo((t - t0) / Math.max(0.2, t1 - t0)) : 0, dec = num && (m.to as number) % 1 ? 1 : 0, show = (q: number) => (dec ? q.toFixed(1).replace(".", ",") : spaced(q)), s1 = num ? show(v) : fr, full = num ? show(m.to as number) : fr, px = 200 * S; font(c, px, 900, 118, false); const unit = num ? fr : "", wu = unit ? (font(c, px * 0.46, 900, 118), c.measureText(unit).width + 22 * S) : 0; font(c, px, 900, 118); const w = c.measureText(full).width, W = w + wu, Y = Number.isFinite(y) ? y : m.y * VH;
  // what walks in front: kept before anything is drawn
  const f = Math.floor(t * 30), who = m.mask?.[Math.min(f, m.mask.length - 1)], xs = who?.filter((_, i) => !(i % 2)) ?? [], ys = who?.filter((_, i) => i % 2) ?? [], bx = Math.max(0, Math.min(...xs) - 6), by = Math.max(0, Math.min(...ys) - 6), bw = Math.min(VW, Math.max(...xs) + 6) - bx, bh = Math.min(VH, Math.max(...ys) + 6) - by, was = who && who.length > 8 && bw > 4 && bh > 4 ? keep(c, U, bx, by, bw, bh) : null;
  c.save(); c.translate(x, Y); c.rotate(a);
  // its shadow on the ground
  const down = easeOut((t - t0) / 0.3) * (1 - out); { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, "rgba(10,8,4,0.55)"); g.addColorStop(0.7, "rgba(10,8,4,0.22)"); g.addColorStop(1, "rgba(10,8,4,0)"); c.save(); c.globalAlpha *= down; c.scale(W * 0.58, 26 * S); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
  c.textAlign = "left"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; let gx = -W / 2;
  const put = (ch: string, gx1: number, i: number, big: number, top: string, low: string) => { const q = t - t0 - i * 0.045, k = clamp(q / 0.2), hit = q - 0.2, dy = -(1 - k * k) * 760 * S, sq = hit > 0 ? 0.13 * Math.exp(-9 * hit) * Math.cos(24 * hit) : 0; if (q <= 0) return; c.save(); c.translate(gx1 + c.measureText(ch).width / 2, dy); c.scale(1 + sq * 0.7, Math.max(0.01, (1 - sq) * (1 - out))); font(c, big, 900, 118); c.textAlign = "center"; block(c, ch, 0, 0, big, big * 0.13, top, low, "#C24A06", "#4A1A02"); c.restore(); };
  if (num) { put(s1, gx + w - (font(c, px, 900, 118), c.measureText(s1).width), 0, px, C.white, "#FFE2CC"); font(c, px * 0.46, 900, 118); put(unit, gx + w + 22 * S, 1, px * 0.46, "#FFB878", "#FF8A3A"); }
  else [...fr].forEach((ch, i) => { font(c, px, 900, 118); put(ch, gx, i, px, C.white, "#FFE2CC"); font(c, px, 900, 118); gx += c.measureText(ch).width; });
  // dust where it lands
  for (let i = 0; i < 5; i++) burst(c, -W / 2 + (W * (i + 0.5)) / 5, 0, t - t0 - 0.2 - i * 0.05, 7, 40 + i, { v: 330 * S, g: 420, life: 0.7, size: 13 * S, colors: ["rgba(214,190,160,0.8)", "rgba(160,132,104,0.7)"] });
  if (en && t > t0 + 0.4) { c.save(); c.globalAlpha *= 1 - out; font(c, 40 * S, 800, 116); const we = c.measureText(en).width, k = easeOutExpo((t - t0 - 0.4) / 0.4); c.textAlign = "center"; shadow(c, "rgba(5,10,22,0.85)", 16, 3); c.fillStyle = C.white; c.globalAlpha *= k; c.fillText(en, 0, -px * 0.86 - 14 * S - (1 - k) * 30); void we; c.restore(); }
  c.restore();
  if (was && who) { const n = who.length / 2, P = (i: number) => [who[(i % n) * 2], who[(i % n) * 2 + 1]]; c.save(); c.beginPath(); const [ax, ay] = P(0), [zx, zy] = P(n - 1); c.moveTo((ax + zx) / 2, (ay + zy) / 2); for (let i = 0; i < n; i++) { const [px1, py1] = P(i), [qx, qy] = P(i + 1); c.quadraticCurveTo(px1, py1, (px1 + qx) / 2, (py1 + qy) / 2); } c.closePath(); c.clip(); c.drawImage(was, bx, by, was.width / U, was.height / U); c.restore(); }
}

// ------------------------------------------------------------------ balise
function balise(c: Ctx, m: MotionLayer, t: number, len: number) {
  const [x, y, s] = hold(m, t); if (!Number.isFinite(y)) return; const out = 1 - exitOf(t, len, 0.15), T = s * 1.12;
  c.save(); c.translate(x, y + T * 0.06); c.globalAlpha *= out; c.lineJoin = "round";
  for (let i = 0; i < 4; i++) { const q = t - i * 0.24, k = q <= 0 ? 0 : (q % 0.96) / 0.96; if (!k) continue; c.save(); c.globalAlpha *= (1 - k) * clamp(k * 8); tri(c, T * (1.15 + 2.6 * easeOut(k))); c.strokeStyle = i % 2 ? "#FFFFFF" : "#FF7A22"; c.lineWidth = lerp(13, 3, k); shadow(c, "rgba(5,10,22,0.5)", 14, 4); c.stroke(); c.restore(); }
  c.restore();
}

// ------------------------------------------------------------------ pipette
function pipette(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const [hex = "#0A6B3C", name = "", place = ""] = m.items ?? [], lock = mark(m, 0, 1.4), gone = mark(m, 1, len - 1), [hx, hy] = hold(m, Math.min(t, gone)), S = m.size, r = 128 * S, out = easeInOut(exitOf(t, len, 0.25)), inn = spring(t, 15, 0.6), fly = easeInOut((t - gone + 0.12) / 0.32);
  const CW = 392 * S, CH = 486 * S, cx = m.x * VW, cy = m.y * VH, dart = 1 - easeOutExpo(t / 0.8), sx = hx + 210 * dart * Math.cos(t * 9), sy = (Number.isFinite(hy) ? hy : VH * 0.42) + 260 * dart, lx = lerp(sx, cx, fly), ly = lerp(sy, cy - CH * 0.18, fly);
  // the pixels under it, as they are in his picture
  const cells = 9, cell = (2 * r) / cells, src = t < gone ? keep(c, U, sx - (cells * 3) / 2, sy - (cells * 3) / 2, cells * 3, cells * 3) : null;
  // the card
  const k = spring(t - 0.18, 13, 0.62) * (1 - out), locked = t > lock, pop = locked ? 1 + 0.05 * ring(t - lock, 22, 7) : 1;
  if (k > 0.01) {
    c.save(); c.translate(cx, cy); c.rotate(-0.045 + (1 - k) * 0.5); c.scale(k * pop, k * pop); shadow(c, "rgba(5,10,22,0.55)", 46, 22); rr(c, -CW / 2, -CH / 2, CW, CH, 22 * S); c.fillStyle = "#FFFFFF"; c.fill(); flat(c);
    c.save(); rr(c, -CW / 2 + 14 * S, -CH / 2 + 14 * S, CW - 28 * S, CH * 0.6, 14 * S); c.clip(); c.fillStyle = hex; if (!locked && src) { c.imageSmoothingEnabled = true; c.drawImage(src, src.width / 2 - 2, src.height / 2 - 2, 4, 4, -CW / 2, -CH / 2, CW, CH * 0.7); } else c.fillRect(-CW / 2, -CH / 2, CW, CH * 0.7); if (locked) { const q = (t - lock) / 0.5; if (q < 1) { const g = c.createLinearGradient(lerp(-CW, CW, q) - 90, -60, lerp(-CW, CW, q) + 90, 60); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.65)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-CW / 2, -CH / 2, CW, CH); } } c.restore();
    c.textAlign = "left"; c.textBaseline = "alphabetic"; const L = -CW / 2 + 26 * S, max = CW - 52 * S, fit = (q: string, px: number, wd: number, hd: number, y: number, col: string) => { font(c, px * S, wd, hd); const w = c.measureText(q).width; if (w > max) font(c, (px * S * max) / w, wd, hd); c.fillStyle = col; c.fillText(q, L, y); };
    const [nf, ne] = parts(name), roll = Math.floor(t * 20), code = locked ? hex.toUpperCase() : `#${[0, 1, 2, 3, 4, 5].map((i) => "0123456789ABCDEF"[Math.floor(hash(i, roll) * 16)]).join("")}`;
    if (locked) { const q = easeOutExpo((t - lock) / 0.35); c.save(); c.globalAlpha *= q; fit(nf, 45, 900, 112, CH * 0.245 + (1 - q) * 24, C.ink); fit(ne, 29, 650, 104, CH * 0.325 + (1 - q) * 24, "#4B556B"); c.restore(); } fit(code, 31, 850, 112, CH * 0.43, locked ? "#0A6B3C" : "#98A2B5"); if (place && locked) { font(c, 24 * S, 700, 104); c.textAlign = "right"; c.fillStyle = "#4B556B"; c.fillText(place, CW / 2 - 26 * S, CH * 0.43); }
    c.restore();
  }
  // the magnifier
  const z = inn * (1 - fly) * (1 - out); if (z > 0.02) {
    c.save(); c.translate(lx, ly); c.scale(z, z); shadow(c, "rgba(5,10,22,0.6)", 34, 12); c.beginPath(); c.arc(0, 0, r + 12 * S, 0, 7); c.fillStyle = "#FFFFFF"; c.fill(); flat(c); c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip(); c.fillStyle = hex; c.fillRect(-r, -r, 2 * r, 2 * r);
    if (src) { c.imageSmoothingEnabled = false; for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) c.drawImage(src, Math.floor(((i + 0.5) * src.width) / cells), Math.floor(((j + 0.5) * src.height) / cells), 1, 1, -r + i * cell, -r + j * cell, cell + 0.6, cell + 0.6); c.imageSmoothingEnabled = true; }
    c.strokeStyle = "rgba(255,255,255,0.28)"; c.lineWidth = 2; for (let i = 1; i < cells; i++) { c.beginPath(); c.moveTo(-r + i * cell, -r); c.lineTo(-r + i * cell, r); c.moveTo(-r, -r + i * cell); c.lineTo(r, -r + i * cell); c.stroke(); } c.restore(); c.strokeStyle = locked ? "#FF7A22" : "#FFFFFF"; c.lineWidth = 7; c.strokeRect(-cell / 2, -cell / 2, cell, cell); c.restore();
  }
}

// ------------------------------------------------------------------ bazar
function bazar(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  const [w0, en] = parts(m.text), hits = m.marks ?? [], S = m.size, out = exitOf(t, len, 0.12), n = hits.length, floor = m.y * VH;
  // where each one ends up, once they have all fallen on each other
  const LIE = [[-140, 0, -0.06, 1], [165, -118, 0.13, 1], [-120, -236, -0.17, 1]], TOP = [10, -128 * (n - 1) - 6, -0.07, 1.36]; const last = hits.reduce((v, h) => (t > h + 0.2 ? h + 0.2 : v), -9);
  c.save(); c.globalAlpha *= 1 - out; c.translate(540 + 12 * ring(t - last, 52, 9), floor + 9 * ring(t - last, 44, 10));
  hits.forEach((h, i) => {
    const q = t - h; if (q <= 0) return; const [x, y, r, z] = i === n - 1 ? TOP : LIE[i % 3], k = clamp(q / 0.2), hit = q - 0.2, px = 172 * S * z, more = hits.slice(i + 1).filter((g) => t > g + 0.2).reduce((v, g, j) => v + ring(t - g - 0.2, 26, 8) * (0.05 / (j + 1)), 0);
    c.save(); c.translate(x * S, y * S - (1 - k * k) * (floor + 300) + (hit > 0 ? -34 * S * Math.abs(Math.sin(hit * 11)) * Math.exp(-7 * hit) : 0)); c.rotate(r + (1 - k) * (i % 2 ? 0.9 : -0.8) + (hit > 0 ? 0.07 * ring(hit, 18, 6) : 0) + more * (i % 2 ? 1 : -1)); font(c, px, 900, 120, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; if (i % 2) block(c, w0, 0, 0, px, px * 0.12, "#FF9A4C", "#FF6B12", "#8A2E00", "#3B1200"); else block(c, w0, 0, 0, px, px * 0.12); c.restore();
    if (hit > 0) burst(c, x * S, y * S + 8, hit, 9, 60 + i, { v: 520, g: 900, life: 0.5, size: 8, colors: ["#FFFFFF", "#FF9A4C"], streak: true });
  });
  if (en && n && t > hits[n - 1] + 0.25) cascade(c, en.toUpperCase(), 0, 76 * S, 38 * S, 8, C.white, t, hits[n - 1] + 0.25);
  c.restore();
}

// ------------------------------------------------------------------ replay
function replay(c: Ctx, m: MotionLayer, VH: number, t: number, len: number) {
  // the wipe: bands of colour crossing the frame, as television does it
  for (const [i, col] of ["#FFFFFF", "#FF6B12", "#B8430A", "#0C1526", "#FF9A4C"].entries()) { const k = (t - i * 0.028) / 0.34; if (k <= 0 || k >= 1) continue; const x = lerp(-700, VW + 700, easeInOut(k)), w = [90, 260, 120, 320, 70][i]; c.save(); c.transform(1, 0, -0.32, 1, 0.16 * VH, 0); c.fillStyle = col; c.fillRect(x - w / 2, -20, w, VH + 40); c.restore(); }
  const a = t - 0.2, out = easeIn(exitOf(t, len, 0.2)), k = easeOutExpo(a / 0.4); if (a <= 0) return; const S = m.size, x = m.x * VW, y = m.y * VH;
  c.save(); c.translate(x - (1 - k) * 500 - out * 500, y); c.transform(1, 0, -0.12, 1, 0, 0); font(c, 62 * S, 900, 120, true); const [fr] = parts(m.text || "REPLAY"), w = c.measureText(fr).width + 178 * S, h = 100 * S; shadow(c, "rgba(5,10,22,0.5)", 30, 12); c.fillStyle = "#0C1526"; c.beginPath(); c.roundRect(0, -h / 2, w, h, 14 * S); c.fill(); flat(c); c.fillStyle = "#FF6B12"; c.beginPath(); c.roundRect(0, -h / 2, 116 * S, h, 14 * S); c.fill();
  const blink = Math.sin(a * 11) > -0.35 ? 1 : 0.35; c.globalAlpha *= blink; c.fillStyle = "#FFFFFF"; for (const q of [0, 1]) { const X = (62 + q * 34) * S; c.beginPath(); c.moveTo(X, -23 * S); c.lineTo(X - 34 * S, 0); c.lineTo(X, 23 * S); c.closePath(); c.fill(); } c.globalAlpha /= blink; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = C.white; font(c, 62 * S, 900, 120, true); c.fillText(fr, 140 * S, 22 * S); c.restore();
  // slow motion: a bar running at the bottom of it
  c.save(); c.globalAlpha *= 1 - out; c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(x, y + 66 * S, w * k, 8 * S); c.fillStyle = "#FF6B12"; c.fillRect(x, y + 66 * S, w * clamp(a / Math.max(0.3, len - 0.3)), 8 * S); c.restore();
}

// ------------------------------------------------------------------ sandfly
function sandfly(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const bite = mark(m, 0, 1.6), leave = mark(m, 1, 4), itch = mark(m, 2, 5), W = Math.round(VW * U), H = Math.round(VH * U), at = macro({ t, bite, leave, itch }, W, H), [ox, oy] = m.at ?? [0.5, 0.4], open = easeInOut(t / 0.42), R = Math.hypot(VW, VH) * open, rim = 26 * Math.sin(Math.PI * clamp(t / 0.42)) + 4;
  c.save(); c.beginPath(); c.arc(ox * VW, oy * VH, R + rim, 0, 7); c.fillStyle = "#FFFFFF"; if (open < 1) { shadow(c, "rgba(0,0,0,0.5)", 40); c.fill(); flat(c); } c.beginPath(); c.arc(ox * VW, oy * VH, R, 0, 7); c.clip(); c.fillStyle = "#E9B594"; c.fillRect(0, 0, VW, VH); if (at) c.drawImage(at.canvas, 0, 0, W, H, 0, 0, VW, VH);
  const v = c.createRadialGradient(540, VH * 0.45, VH * 0.22, 540, VH * 0.5, VH * 0.72); v.addColorStop(0, "rgba(70,20,5,0)"); v.addColorStop(1, "rgba(60,18,6,0.55)"); c.fillStyle = v; c.fillRect(0, 0, VW, VH);
  // how small it is
  const [size] = parts(m.text), q = t - mark(m, 3, 0.95), end = clamp((t - bite + 0.2) / 0.25); if (size && q > 0 && end < 1) { const k = easeOutExpo(q / 0.4), y = VH * 0.568, x0 = 540 - 330 * k, x1 = 540 + 330 * k; c.save(); c.globalAlpha *= 1 - end; c.strokeStyle = C.white; c.lineWidth = 7; c.lineCap = "round"; shadow(c, "rgba(60,15,0,0.7)", 14, 3); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.moveTo(x0, y - 24); c.lineTo(x0, y + 24); c.moveTo(x1, y - 24); c.lineTo(x1, y + 24); c.stroke(); flat(c); font(c, 96, 900, 118, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.globalAlpha *= clamp(q / 0.15); block(c, size, 540, y + 104, 96, 11); c.restore(); }
  // it itches: nails go over it
  if (at && t > itch) for (let i = 0; i < 3; i++) { const p = ((t - itch) % 0.75) / 0.42, x = at.x * VW + (i - 1) * 62, y = at.y * VH, a = clamp(p) * 300 - 150; if (p < 0 || p > 1.5) continue; c.save(); c.globalAlpha *= clamp((1.5 - p) / 0.5) * 0.9; c.strokeStyle = "#FFFFFF"; c.lineCap = "round"; c.lineWidth = 15; shadow(c, "rgba(120,10,0,0.6)", 12, 3); c.beginPath(); c.moveTo(x + 64, y - 150); c.quadraticCurveTo(x + 20, y - 150 + (a + 150) / 2, x + 64 - 0.42 * (a + 150), y + a); c.stroke(); c.restore(); }
  c.restore(); void len;
}

export function drawMotion6(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  if (!(KINDS6 as readonly string[]).includes(m.kind)) return false;
  const VH = H / u; units(u, VH); c.save(); c.scale(u, u);
  switch (m.kind) {
    case "camper": camper(c, VH, u, m, t, len); break; case "feux": feux(c, m, VH, t, len); break; case "batons": batons(c, m, VH, t, len); break; case "plante": plante(c, VH, u, m, t, len); break; case "balise": balise(c, m, t, len); break;
    case "pipette": pipette(c, VH, u, m, t, len); break; case "bazar": bazar(c, m, VH, t, len); break; case "replay": replay(c, m, VH, t, len); break; case "sandfly": sandfly(c, VH, u, m, t, len); break;
  }
  c.restore(); return true;
}
