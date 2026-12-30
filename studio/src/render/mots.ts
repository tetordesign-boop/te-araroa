// Words that act: some words of the subtitles take the shape of what they say (SubWord.fx). "l'eau" fills with water,
// "la montée" climbs its own trail, "la sieste" falls asleep, "pété" breaks. Same look as the titles of the motion
// design (motion3.ts): Archivo, heavy, wide and slanted, white faces on orange sides.
// Units of a 1080-wide frame; `a`: s since the word was said, `d`: s until its subtitle leaves; a frame depends on time alone.

import type { WordFx } from "../types";
import { C, block, burst, clamp, easeIn, easeInOut, easeOut, easeOutExpo, flat, font, hash, lerp, mix, ring, shadow, spring, tri, units } from "./motion3";

type Ctx = CanvasRenderingContext2D;
export const FX: readonly WordFx[] = ["eau", "monte", "descend", "dort", "casse", "tombe", "lourd", "marche", "brille", "froid", "compte", "tampon", "vite", "cri", "feu", "glisse"];
/** how much room a word needs over and under its line, in parts of its size */
export const ROOM: Partial<Record<WordFx, [number, number]>> = { monte: [0.5, 0.3], descend: [0.5, 0.3], dort: [0.45, 0], marche: [0.1, 0.34], compte: [0, 0.22], cri: [0.3, 0.05], tampon: [0.18, 0.22], feu: [0.42, 0.02], glisse: [0.05, 0.12] };

export const heroFont = (c: Ctx, px: number) => font(c, px, 900, 118, true);

interface Letter { ch: string; x: number; w: number }
const letters = new Map<string, Letter[]>();
/** each letter's place, as the whole word sets it (px: 100) */
function lettersOf(c: Ctx, s: string): Letter[] {
  let l = letters.get(s); if (l) return l;
  heroFont(c, 100); l = []; let acc = "";
  for (const ch of s) { const x = c.measureText(acc).width; acc += ch; l.push({ ch, x, w: c.measureText(acc).width - x }); }
  if (letters.size > 200) letters.clear();
  letters.set(s, l); return l;
}

let sheet: HTMLCanvasElement | null = null;
/** a canvas of its own, to fill letters with something that moves */
function paper(w: number, h: number): [HTMLCanvasElement, Ctx] | null {
  if (typeof document === "undefined") return null;
  sheet ??= document.createElement("canvas");
  if (sheet.width < w || sheet.height < h) { sheet.width = Math.max(sheet.width, w); sheet.height = Math.max(sheet.height, h); }
  const x = sheet.getContext("2d"); if (!x) return null;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, sheet.width, sheet.height); return [sheet, x];
}
function spark(c: Ctx, r: number) { c.beginPath(); for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, k = i % 2 ? r * 0.2 : r; c.lineTo(Math.cos(q) * k, Math.sin(q) * k); } c.closePath(); c.fill(); }

/** One word, standing on its line at (0, 0), `w` wide at size `px`. */
export function drawWord(c: Ctx, U: number, VH: number, fx: WordFx, s: string, w: number, px: number, a: number, d: number, t: number) {
  if (a < 0) return;
  units(U, VH);
  const L = lettersOf(c, s), k0 = px / 100, n = L.length, D = px * 0.1, all = a + d;
  c.save(); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.lineCap = c.lineJoin = "round"; heroFont(c, px);
  /** one letter as a block, moved by (dx, dy), turned and scaled about its foot */
  const put = (l: Letter, dx = 0, dy = 0, r = 0, sx = 1, sy = 1, top: string = C.white, low = "#D3DEF2", side: string = C.orange, dark: string = C.rust2) => {
    c.save(); c.translate((l.x + l.w / 2) * k0 + dx, dy); if (r) c.rotate(r); if (sx !== 1 || sy !== 1) c.scale(Math.max(0.001, sx), Math.max(0.001, sy)); block(c, l.ch, (-l.w / 2) * k0, 0, px, D, top, low, side, dark); c.restore();
  };
  const fade = (x: number) => { c.globalAlpha *= clamp(x); };
  switch (fx) {
    case "eau": {
      const up = spring(a, 13, 0.6), bob = Math.sin(t * 2.6); c.translate(w / 2, -px * 0.35 + bob * 3); c.rotate(0.018 * Math.sin(t * 1.9)); c.scale(lerp(0.7, 1, up), lerp(0.7, 1, up)); c.translate(-w / 2, px * 0.35); fade(a / 0.08);
      for (let i = 9; i > 0; i--) { const q = i / 9; c.fillStyle = mix("#1E93A8", "#0B3547", q); if (i === 9) shadow(c, "rgba(0,0,0,0.5)", 30, 16); else if (i === 8) flat(c); c.fillText(s, q * D * 0.32, q * D); }
      flat(c); const P = paper(Math.ceil((w + 60) * U), Math.ceil(px * 1.5 * U));
      if (!P) { c.fillStyle = C.teal; c.fillText(s, 0, 0); break; }
      const [sh, x] = P; x.scale(U, U); x.textBaseline = "alphabetic"; heroFont(x, px); x.fillStyle = "#F4FCFF"; x.fillText(s, 30, px * 1.1); x.globalCompositeOperation = "source-atop";
      const lv = lerp(px * 1.3, px * 0.68, easeInOut(a / 1.1)) - Math.sin(t * 1.7) * px * 0.03;
      for (const [col, ph, am, off] of [["#A8EAF6", 0, 0.075, -0.07], ["#39BBD6", 1.9, 0.06, 0], ["#1789AE", 3.7, 0.04, 0.3]] as [string, number, number, number][]) { x.beginPath(); x.moveTo(0, px * 1.6); for (let i = 0; i <= 60; i++) { const q = (i / 60) * (w + 60); x.lineTo(q, lv + off * px + Math.sin(q / (px * 0.42) + t * 3.6 + ph) * px * am * (1 + 1.2 * Math.exp(-2 * a))); } x.lineTo(w + 60, px * 1.6); x.closePath(); x.fillStyle = col; x.fill(); }
      c.drawImage(sh, 0, 0, Math.ceil((w + 60) * U), Math.ceil(px * 1.5 * U), -30, -px * 1.1, Math.ceil((w + 60) * U) / U, Math.ceil(px * 1.5 * U) / U);
      for (const [f, t0] of [[0.2, 0.1], [0.72, 0.35]]) burst(c, w * f, -px * 0.55, a - t0, 9, 40 + f * 10, { v: 520, g: 1500, life: 0.85, size: 9, colors: ["#BDF1FA", "#5CD6E6", "#FFFFFF"] });
      break;
    }
    case "monte": case "descend": {
      const up = fx === "monte" ? 1 : -1, run = Math.min(0.75, all * 0.55), p = easeInOut(a / run), ang = -0.13 * up; c.translate(0, up > 0 ? px * 0.16 : -w * Math.sin(0.13) + px * 0.1); c.rotate(ang);
      const gy = D + px * 0.13; c.beginPath(); c.moveTo(-14, gy); c.lineTo(lerp(-14, w + 14, p), gy); c.strokeStyle = "rgba(8,14,28,0.55)"; c.lineWidth = 17; c.stroke(); c.strokeStyle = C.orange; c.lineWidth = 9; c.stroke();
      L.forEach((l) => { const q = a - ((l.x * k0) / w) * run * 0.92, k = spring(q, 17, 0.52); if (q <= 0) return; c.save(); fade(q / 0.05); put(l, 0, (1 - k) * (up > 0 ? px * 0.75 : -px * 0.75), (1 - k) * 0.3 * up, 1, 1); c.restore(); });
      const hx = lerp(-14, w + 14, p); c.fillStyle = C.white; shadow(c, "rgba(255,120,30,0.9)", 18); c.beginPath(); c.arc(hx, gy, 12, 0, 7); c.fill(); flat(c); c.fillStyle = C.orange; c.beginPath(); c.arc(hx, gy, 6, 0, 7); c.fill();
      break;
    }
    case "dort": {
      const lay = easeInOut((a - 0.15) / 0.7); fade(a / 0.1); c.translate(w / 2, 0); c.rotate(-0.045 * lay); c.translate(-w / 2, 0);
      L.forEach((l, i) => { const b = Math.sin(t * 2.5 - i * 0.42) * lay; put(l, 0, 0, (0.09 * Math.sin(i * 1.7) + 0.02 * b) * lay, 1 + 0.02 * b, 1 - 0.1 * lay + 0.06 * b, "#FFFFFF", "#9DB8EE", "#5B78C4", "#1B2A5C"); });
      for (let i = 0; i < 3; i++) { const q = ((a - 0.35) * 0.55 + i / 3) % 1; if (a < 0.35 + i * 0.35 || q < 0) continue; c.save(); c.globalAlpha *= clamp(q * 6) * clamp((1 - q) * 3); c.translate(w * 0.86 + q * px * 0.7 + Math.sin(q * 7 + i) * 10, -px * 0.72 - q * px * 0.85); c.rotate(0.22 * Math.sin(q * 6 + i)); font(c, px * lerp(0.24, 0.5, q), 900, 118, true); c.strokeStyle = "rgba(8,14,28,0.8)"; c.lineWidth = 9; c.strokeText("Z", 0, 0); c.fillStyle = C.teal; c.fillText("Z", 0, 0); c.restore(); }
      break;
    }
    case "casse": {
      const z = lerp(1.9, 1, easeOutExpo(a / 0.15)), t0 = 0.2, k = easeOut((a - t0) / 0.3), j = Math.exp(-7 * a) * 14 + (a > t0 ? Math.exp(-8 * (a - t0)) * 12 : 0); fade(a / 0.04);
      c.translate(w / 2 + Math.sin(a * 83) * j, -px * 0.35 + Math.cos(a * 71) * j * 0.6); c.scale(z, z); c.translate(-w / 2, px * 0.35);
      const zig: [number, number][] = [[0.52, -1.15], [0.47, -0.72], [0.55, -0.5], [0.48, -0.26], [0.54, 0.02], [0.5, 0.4]], half = (s0: number) => { c.beginPath(); zig.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * px) : c.moveTo(x * w, y * px))); c.lineTo(s0 < 0 ? -200 : w + 200, 0.4 * px); c.lineTo(s0 < 0 ? -200 : w + 200, -1.15 * px); c.closePath(); };
      for (const s0 of [-1, 1]) { c.save(); c.translate(w * 0.5 + s0 * 11 * k, k * (s0 < 0 ? 4 : 15) + 0.6 * Math.max(0, d < 0.3 ? 0.3 - d : 0) * 900 * (s0 > 0 ? 1 : 0.4)); c.rotate(s0 * 0.06 * k); c.translate(-w * 0.5, 0); half(s0); c.clip(); block(c, s, 0, 0, px, D); c.restore(); }
      if (a > t0) { burst(c, w * 0.5, -px * 0.4, a - t0, 22, 7, { v: 900, g: 2300, life: 0.8, size: 11, colors: ["#FFFFFF", C.orange, "#D3DEF2", C.orange2] }); }
      break;
    }
    case "tombe": {
      const t0 = Math.min(0.55, all * 0.38); L.forEach((l, i) => { const k = spring(a - i * 0.02, 18, 0.55), q = Math.max(0, a - t0 - hash(i, 3) * 0.3 - 0.02 * i), w0 = q > 0 ? 0 : clamp((a - t0 + 0.15) / 0.15) * Math.sin(a * 60 + i) * 0.03; if (a < i * 0.02) return; c.save(); fade((a - i * 0.02) / 0.05); put(l, (hash(i, 5) - 0.5) * 260 * q, (1 - k) * px * 0.4 + 1700 * q * q, w0 + (hash(i, 8) - 0.5) * 7 * q); c.restore(); });
      break;
    }
    case "lourd": {
      const f = clamp(a / 0.17), hit = a - 0.17, sq = hit > 0 ? 0.36 * ring(hit, 24, 7) + 0.1 * Math.exp(-3 * hit) : -0.1; const y = -(1 - f * f) * 620; fade(a / 0.03); c.translate(w / 2, y + (hit > 0 ? D * 0.6 : 0)); c.scale(1 + sq * 0.42, 1 - sq); c.translate(-w / 2, 0);
      block(c, s, 0, 0, px, D * 1.5);
      if (hit > 0) { c.save(); for (let i = 0; i < 12; i++) { const s0 = i % 2 ? 1 : -1, q = easeOut(hit / 0.6), x = w / 2 + s0 * (w * 0.42 + (60 + 130 * hash(i, 2)) * q), r = (16 + 24 * hash(i, 4)) * q; c.globalAlpha = 0.5 * clamp(1 - hit / 0.65); c.fillStyle = "#E9DCC3"; c.beginPath(); c.arc(x, D * 1.4 - r * 0.5 - 18 * hash(i, 6) * q, r, 0, 7); c.fill(); } c.restore(); }
      break;
    }
    case "marche": {
      const go = clamp(1.4 - a * 0.25, 0.45, 1), p = easeOut(a / Math.max(0.6, all * 0.8)), gy = D + px * 0.2;
      c.save(); c.setLineDash([3, 20]); c.lineWidth = 11; c.strokeStyle = "rgba(8,14,28,0.55)"; c.beginPath(); c.moveTo(0, gy); c.lineTo(w * p, gy); c.stroke(); c.lineWidth = 8; c.strokeStyle = C.orange2; c.stroke(); c.restore(); c.save(); c.translate(w * p + 12, gy - 4 - 5 * Math.abs(Math.sin(t * 8))); c.fillStyle = C.orange; shadow(c, "rgba(0,0,0,0.4)", 10, 3); tri(c, 40); c.fill(); flat(c); c.restore();
      L.forEach((l, i) => { const k = spring(a - i * 0.035, 17, 0.55); if (a < i * 0.035) return; const h = Math.max(0, Math.sin(t * 8.5 - i * 0.95)); c.save(); fade((a - i * 0.035) / 0.05); put(l, 0, (1 - k) * px * 0.5 - h * px * 0.13 * go, 0.05 * Math.cos(t * 8.5 - i * 0.95) * go); c.restore(); });
      break;
    }
    case "brille": {
      L.forEach((l, i) => { const k = spring(a - i * 0.025, 15, 0.5); if (a < i * 0.025) return; c.save(); fade((a - i * 0.025) / 0.05); const g = 1 + 0.035 * Math.sin(t * 3.2 - i * 0.5); put(l, 0, (1 - k) * px * 0.35, (1 - k) * -0.25, lerp(0.4, 1, k) * g, lerp(0.4, 1, k) * g, "#FFFDF4", "#FFC95F", "#F07A12", "#7A2A05"); c.restore(); });
      const sw = ((a - 0.25) * 0.75) % 1.5, x = lerp(-w * 0.3, w * 1.3, sw); if (a > 0.25 && sw < 1) { const g = c.createLinearGradient(x - px * 0.5, 0, x + px * 0.5, px * 0.2); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillText(s, 0, 0); }
      for (let i = 0; i < 6; i++) { const q = (t * 0.9 + hash(i, 1)) % 1; c.save(); c.globalAlpha *= clamp(a / 0.3) * Math.sin(q * Math.PI); c.translate(w * (0.02 + 0.96 * hash(i, 2)), -px * (0.05 + 0.85 * hash(i, 3))); c.rotate(q * 1.2); c.fillStyle = "#FFFFFF"; shadow(c, "rgba(255,200,90,0.95)", 16); spark(c, px * (0.1 + 0.13 * hash(i, 4)) * Math.sin(q * Math.PI)); c.restore(); }
      break;
    }
    case "froid": {
      L.forEach((l, i) => { const k = spring(a - i * 0.02, 17, 0.6); if (a < i * 0.02) return; c.save(); fade((a - i * 0.02) / 0.05); put(l, Math.sin(t * 38 + i * 2.1) * 2.4, (1 - k) * -px * 0.4 + Math.cos(t * 33 + i) * 1.6, Math.sin(t * 31 + i * 1.3) * 0.022, 1, 1, "#FFFFFF", "#9FDDF2", "#2C8FB4", "#0C3350"); c.restore(); });
      for (let i = 0; i < 16; i++) { const q = (t * (0.28 + 0.2 * hash(i, 1)) + hash(i, 2)) % 1; c.save(); c.globalAlpha *= clamp(a / 0.4) * clamp(q * 5) * clamp((1 - q) * 4); c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(w * (hash(i, 3) * 1.1 - 0.05) + Math.sin(q * 6 + i) * 16, lerp(-px * 1.15, px * 0.28, q), 3.5 + 4 * hash(i, 4), 0, 7); c.fill(); c.restore(); }
      break;
    }
    case "compte": {
      let j = 0; const gy = D + px * 0.13, land = 0.45 + 0.12 * [...s].filter((ch) => /\d/.test(ch)).length;
      c.save(); c.beginPath(); c.rect(-40, -px * 0.79, w + 120, px * 0.79 + D + px * 0.05); c.clip();
      for (const l of L) {
        if (!/\d/.test(l.ch)) { const k = spring(a - 0.12, 16, 0.6); if (a > 0.12) { c.save(); fade((a - 0.12) / 0.1); put(l, 0, (1 - k) * px * 0.4); c.restore(); } continue; }
        const v = Number(l.ch), T = 0.45 + 0.12 * j, p = easeOutExpo(a / T), pos = v - (1 - p) * (9 + 4 * j), f = Math.floor(pos), r = pos - f; j++;
        for (const q of r > 0.004 ? [0, 1] : [0]) put({ ch: String((((f + q) % 10) + 10) % 10), x: l.x, w: l.w }, 0, (q - r) * px * 1.02, 0, 1, 1, C.white, "#D3DEF2");
      }
      c.restore(); const p = easeInOut(a / land); c.beginPath(); c.moveTo(0, gy); c.lineTo(w * p, gy); c.strokeStyle = "rgba(8,14,28,0.55)"; c.lineWidth = 17; c.stroke(); c.strokeStyle = C.orange; c.lineWidth = 9; c.stroke(); if (a > land) burst(c, w, gy, a - land, 10, 3, { v: 420, g: 900, life: 0.5, size: 7, colors: [C.orange, C.white, C.orange2], streak: true });
      break;
    }
    case "tampon": {
      const z = lerp(2.3, 1, easeOutExpo(a / 0.14)), j = Math.exp(-9 * a) * 9; fade(a / 0.05); c.translate(w / 2 + Math.sin(a * 80) * j, -px * 0.35); c.scale(z, z); c.rotate(-0.075); c.translate(-w / 2, px * 0.35);
      const x0 = -px * 0.24, y0 = -px * 0.96, W = w + px * 0.48, H = px * 1.2; shadow(c, "rgba(0,0,0,0.45)", 26, 10); c.fillStyle = "#FFF6E4"; c.beginPath(); c.roundRect(x0, y0, W, H, px * 0.12); c.fill(); flat(c);
      c.strokeStyle = C.orange; c.lineWidth = px * 0.055; c.beginPath(); c.roundRect(x0 + px * 0.07, y0 + px * 0.07, W - px * 0.14, H - px * 0.14, px * 0.07); c.stroke(); c.fillStyle = "#EC5203"; c.fillText(s, 0, 0);
      c.fillStyle = "#FFF6E4"; for (let i = 0; i < 46; i++) { c.globalAlpha = 0.5; c.beginPath(); c.arc(x0 + W * hash(i, 1), y0 + H * hash(i, 2), 1 + 2.6 * hash(i, 3), 0, 7); c.fill(); }
      break;
    }
    case "vite": {
      const p = easeOutExpo(a / 0.3), dx = (1 - p) * 1100, sk = -0.5 * (1 - p) + 0.24 * ring(a - 0.16, 26, 8), out = d < 0.22 ? easeIn(1 - d / 0.22) : 0; fade(a / 0.04);
      c.strokeStyle = C.orange; for (let i = 0; i < 7; i++) { const q = clamp(1 - Math.abs(a - 0.14 - i * 0.02) / 0.28) + out, y = -px * (0.08 + 0.12 * i), ln = (160 + 260 * hash(i, 2)) * q; if (q <= 0.01) continue; c.save(); c.globalAlpha *= clamp(q); c.strokeStyle = i % 2 ? "#FFFFFF" : C.orange; c.lineWidth = 6 + 5 * hash(i, 3); c.beginPath(); c.moveTo(w + dx * 0.8 + 30, y); c.lineTo(w + dx * 0.8 + 30 + ln, y); c.stroke(); c.restore(); }
      c.translate(dx - out * 1200, 0); c.transform(1, 0, sk - out * 0.4, 1, 0, 0); block(c, s, 0, 0, px, D);
      break;
    }
    case "feu": {
      const up = spring(a, 15, 0.55), hot = clamp((a - 0.05) / 0.3); fade(a / 0.05); c.translate(w / 2, 0); c.scale(lerp(0.8, 1, up), lerp(0.6, 1, up)); c.translate(-w / 2, 0);
      // tongues of fire: behind the letters, then a few in front
      const tongue = (x: number, h: number, b: number, ph: number, col: [string, string]) => { const sw = Math.sin(t * 9 + ph) * b * 0.55, g = c.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); c.fillStyle = g; c.beginPath(); c.moveTo(x - b, 0); c.bezierCurveTo(x - b * 1.25, -h * 0.4, x - b * 0.15 + sw * 0.4, -h * 0.5, x + sw, -h); c.bezierCurveTo(x + b * 0.45 + sw * 0.3, -h * 0.5, x + b * 1.25, -h * 0.36, x + b, 0); c.closePath(); c.fill(); };
      const row = (n1: number, base: number, high: number, k: number, col: [string, string]) => { for (let i = 0; i < n1; i++) { const f = (i + 0.5) / n1, fl = 0.72 + 0.28 * Math.sin(t * (13 + 5 * hash(i, k)) + i * 2.1) + 0.18 * Math.sin(t * 27 + i); c.save(); c.translate(0, base); tongue(f * w, high * hot * fl * (0.75 + 0.5 * hash(i, k + 3)), (w / n1) * 0.85, i * 1.7 + k, col); c.restore(); } };
      c.save(); shadow(c, "rgba(255,90,10,0.9)", 60); row(Math.ceil(w / 62), -px * 0.1, px * 1.12, 1, ["#FF4B0A", "rgba(214,24,2,0.0)"]); flat(c); row(Math.ceil(w / 52), -px * 0.08, px * 0.98, 5, ["#FF8A1E", "rgba(255,96,8,0.05)"]); c.restore();
      L.forEach((l, i) => put(l, 0, 3 * Math.sin(t * 21 + i * 1.3) * hot, 0.015 * Math.sin(t * 17 + i), 1, 1, "#FFF6C8", "#FFA51F", "#D93A06", "#5C1002"));
      row(Math.ceil(w / 58), px * 0.03, px * 0.34, 9, ["#FFD23E", "rgba(255,120,10,0.05)"]);
      for (let i = 0; i < 16; i++) { const q = (t * (0.7 + 0.5 * hash(i, 2)) + hash(i, 4)) % 1; c.save(); c.globalAlpha *= hot * (1 - q); c.fillStyle = i % 3 ? "#FFB02E" : "#FFF0B0"; c.beginPath(); c.arc(hash(i, 6) * w + Math.sin(q * 8 + i) * 18, -px * 0.5 - q * px * 1.15, 3.2 + 4 * (1 - q) * hash(i, 8), 0, 7); c.fill(); c.restore(); }
      break;
    }
    case "glisse": { // on ice: it comes in too fast, its feet go, it ends on its side
      const p = 1 - Math.pow(1 - clamp(a / 0.62), 2.4), dx = (1 - p) * -900, over = 46 * Math.sin(clamp((a - 0.34) / 0.6) * Math.PI) * Math.exp(-1.2 * a); fade(a / 0.05);
      c.save(); c.strokeStyle = "rgba(200,240,255,0.85)"; c.lineWidth = 5; for (let i = 0; i < 4; i++) { const q = clamp(1 - Math.abs(a - 0.25) / 0.45); c.globalAlpha *= 1; c.beginPath(); c.moveTo(dx - 60 - 90 * i, 8 + i * 9); c.lineTo(dx - 60 - 90 * i - 230 * q, 8 + i * 9); c.stroke(); } c.restore();
      L.forEach((l, i) => { const f = a - 0.36 - i * 0.05, lean = -0.34 * (1 - p) * 1.6, slip = f > 0 ? 0.4 * (i % 2 ? 1 : -1) * Math.exp(-3.4 * f) * Math.sin(f * 15) + (i % 3 === 1 ? 0.13 : -0.05) * easeOut(f / 0.5) : 0; put(l, dx + over + (f > 0 ? 9 * Math.sin(f * 9 + i) * Math.exp(-2 * f) : 0), f > 0 ? -Math.abs(Math.sin(f * 12)) * 26 * Math.exp(-4 * f) : 0, lean + slip, 1, 1, "#FFFFFF", "#BFEAF7", "#2E9FC4", "#0D3B52"); });
      break;
    }
    case "cri": {
      L.forEach((l, i) => { const q = a - i * 0.045, k = spring(q, 16, 0.45); if (q <= 0) return; const big = lerp(0.82, 1.24, i / Math.max(1, n - 1)), j = 5 * Math.exp(-1.6 * a) + 1.4; c.save(); fade(q / 0.05); put(l, (big - 1) * px * 0.1 + Math.sin(t * 47 + i * 1.7) * j, Math.cos(t * 41 + i) * j, Math.sin(t * 29 + i) * 0.03, lerp(0.2, big, k), lerp(0.2, big, k)); c.restore(); });
      break;
    }
  }
  c.restore();
}
