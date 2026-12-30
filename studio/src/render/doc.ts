// The documentary cut (Ewan's references of 30 Dec 2026, understood and made his): one colour, him cut out of his own
// picture, a word as wide as the frame behind his head, an object turning on a studio floor, and a camera that never
// stops. A layer (kind "doc") is a run of shots; each one says its look, its words, and how it leaves.

import type { DocShot, DocWord, Matte, MotionLayer } from "../types";
import { cutout, maskAt, shadowOf, SHADOW_PAD } from "./cut";
export { loadMattes } from "./cut";
import type { FrameSource } from "./draw";
import { archivo, setFace } from "./faces";
import { studio } from "./studio3d";

type Ctx = CanvasRenderingContext2D;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t, out = (t: number, p = 3) => 1 - Math.pow(1 - clamp(t), p);
const rnd = (i: number, j = 0) => { let n = Math.imul(i + 11, 374761393) ^ Math.imul(j + 5, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const TINT = "#FF5A0A";
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(255 * lerp(v, y[i], t))).join(",")})`; };

const pool = new Map<string, HTMLCanvasElement>();
function sheet(name: string, W: number, H: number): Ctx { let c = pool.get(name); if (!c) { c = document.createElement("canvas"); pool.set(name, c); } if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext("2d")!; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, W, H); return x; }

/** a wall of colour lit from one side, dark in its corners */
function wall(c: Ctx, W: number, H: number, tint: string, u: number, dark = false) {
  const g = c.createRadialGradient(W * (0.62 - 0.14 * u), H * 0.34, 0, W * 0.52, H * 0.42, H * 0.74);
  if (dark) { g.addColorStop(0, "#1A0B05"); g.addColorStop(0.6, "#0A0402"); g.addColorStop(1, "#030100"); }
  else { g.addColorStop(0, mix(tint, "#FFFFFF", 0.07)); g.addColorStop(0.42, tint); g.addColorStop(0.78, mix(tint, "#000000", 0.42)); g.addColorStop(1, mix(tint, "#000000", 0.78)); }
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
/** a studio floor under the object: the same colour, a softer light, a line of shade where it meets the wall */
function floor(c: Ctx, W: number, H: number, tint: string, y: number) {
  const g = c.createLinearGradient(0, y - H * 0.05, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.09, "rgba(0,0,0,0.30)"); g.addColorStop(0.2, "rgba(0,0,0,0.10)"); g.addColorStop(1, "rgba(0,0,0,0.55)"); c.fillStyle = g; c.fillRect(0, y - H * 0.05, W, H); void tint;
}

const digits = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
/** a word as tall as a poster's, its letters coming down one after the other */
function word(c: Ctx, W: number, H: number, w: DocWord, t: number, color: string, zoom = 1) {
  const age = t - w.t; if (age < 0 || (w.until !== undefined && t >= w.until)) return;
  const say = (n: number) => (w.s.includes("#") ? w.s.replace("#", digits(n)) : digits(n)), full = w.to !== undefined ? say(w.to) : w.s, now = w.to !== undefined ? say(lerp(w.from ?? 0, w.to, out(age / (w.len ?? 0.9), 4))) : w.s, tall = w.tall ?? 1.34, max = ((w.fit ?? 0.9) * W) / zoom, probe = 200;
  setFace(c, `900 ${probe}px ${archivo(62)}`); c.letterSpacing = "0px"; const size = Math.min((probe * max) / Math.max(1, c.measureText(full).width), (w.high ?? 0.3) * H);
  setFace(c, `900 ${size}px ${archivo(62)}`); const total = c.measureText(now).width, x0 = W * (w.x ?? 0.5) - total / 2, y = H * w.y; c.save(); c.fillStyle = color; c.textAlign = "left"; c.textBaseline = "alphabetic"; let x = x0;
  const letters = [...now];
  letters.forEach((s, i) => {
    const q = w.to !== undefined ? 1 : out((age - i * 0.022) / 0.16, 3), adv = c.measureText(letters.slice(0, i + 1).join("")).width - c.measureText(letters.slice(0, i).join("")).width;
    if (q > 0) { c.save(); c.translate(x + adv / 2, y); c.scale(1, tall * lerp(0.25, 1, q)); c.globalAlpha *= clamp(q * 1.6); c.fillText(s, -adv / 2, 0); c.restore(); }
    x += adv;
  });
  c.restore();
}
/** a line under it, in English, small and straight */
function caption(c: Ctx, W: number, H: number, s: DocShot, t: number, color: string) {
  if (!s.en) return; const a = clamp((t - s.t - 0.2) / 0.2); setFace(c, `700 ${W * 0.036}px ${archivo(100)}`); c.save(); c.globalAlpha *= 0.86 * a; c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s.en, W / 2, H * (s.enY ?? 0.118)); c.restore();
}

/** one shot, whole, on its own sheet */
function shotOn(c: Ctx, W: number, H: number, s: DocShot, t: number, tv: number, src: FrameSource | null, mattes: Matte[] | undefined) {
  const tint = s.tint ?? TINT, col = rgb(tint), len = s.end - s.t, u = clamp((t - s.t) / len), age = t - s.t;
  // the camera: a small jump in, then on and on
  const push = 0.055 * out(age / 0.35, 3) + (s.push ?? 0.09) * u, dx = Math.sin(t * 1.7 + 1) * 0.0035 * W + (s.drift ?? 0) * (u - 0.5) * W, dy = Math.sin(t * 2.3) * 0.0025 * H;
  // (a word is as wide as it says at the end of the shot, when the camera is nearest: it never leaves the frame)
  const zoom = (k: number) => 1 + (0.055 + Math.max(0, s.push ?? 0.09)) * k;
  const cam = (k: number, f: () => void) => { c.save(); const z = 1 + push * k; c.translate(W / 2 + dx * k, H * 0.45 + dy * k); c.scale(z, z); c.translate(-W / 2, -H * 0.45); f(); c.restore(); };
  const iris = s.iris !== undefined ? out((t - s.iris) / 0.5, 3) : 0, words = s.words ?? [], ink = s.look === "duo" ? "#FFF1E4" : s.dark ? tint : "#0A0503", behind = words.filter((w) => !w.front), front = words.filter((w) => w.front);
  const mask = s.cut !== false && s.look !== "object" ? maskAt(mattes, tv) : null;

  if (s.look === "duo" && src) { const g = cutout(src.image, src.w, src.h, W, H, null, true, col, s.lift ?? 0); const y0 = H * (s.y ?? 0); cam(0.6, () => { if (!g) { wall(c, W, H, tint, u); return; } if (y0 > 0) { c.save(); c.translate(0, y0 + 1); c.scale(1, -1); c.drawImage(g, 0, 0, W, H); c.restore(); } c.drawImage(g, 0, y0, W, H); }); vignette(c, W, H, 0.7); }
  else cam(0.25, () => wall(c, W, H, tint, u, s.dark));
  if (s.look === "object") floor(c, W, H, tint, H * 0.66);
  cam(0.4, () => { for (const w of behind) word(c, W, H, w, t, w.tone === "tint" ? tint : w.tone === "light" ? "#FFF1E4" : ink, zoom(0.4)); });
  if (iris > 0 && s.look !== "duo") {
    // (the wall turns black from behind his head, the words take the colour)
    c.save(); c.beginPath(); c.arc(W / 2, H * 0.46, iris * H * 0.78, 0, 7); c.clip(); cam(0.25, () => wall(c, W, H, tint, u, true)); cam(0.4, () => { for (const w of behind) word(c, W, H, w, t, tint, zoom(0.4)); }); c.restore();
  }
  if (s.look === "object" && s.object) {
    const o = studio({ kind: s.object, t: age, len, marks: (s.marks ?? []).map((m) => m - s.t), tint }, W, H);
    if (o) { if (s.object === "peaks") { c.save(); c.globalAlpha = 0.2; c.translate(0, H * 1.142); c.scale(1, -1); c.drawImage(o, 0, 0); c.restore(); } c.drawImage(o, 0, 0); }
  } else if (mask && src) {
    const g = s.look === "duo" && !s.color ? cutout(src.image, src.w, src.h, W, H, mask, true, col, s.lift ?? 0) : cutout(src.image, src.w, src.h, W, H, mask, !!s.mono, col, s.lift ?? 0.03);
    if (g) {
      const at = () => { c.translate(W * (s.x ?? 0), H * (s.y ?? 0)); if (s.scale && s.scale !== 1) { c.translate(W / 2, H); c.scale(s.scale, s.scale); c.translate(-W / 2, -H); } };
      if (s.look !== "duo") cam(0.8, () => { at(); const sh = shadowOf(mask), pad = SHADOW_PAD * W; c.globalAlpha = iris > 0.5 ? 0.25 : 0.62; c.drawImage(sh, -pad + W * 0.055, -pad + H * 0.012, W + 2 * pad, H + 2 * pad); c.globalAlpha = 1; });
      cam(s.look === "duo" ? 0.6 : 1, () => { at(); c.drawImage(g, 0, 0, W, H); });
    }
  }
  cam(0.6, () => { for (const w of front) word(c, W, H, w, t, w.tone === "ink" ? "#0A0503" : w.tone === "tint" ? tint : "#FFF1E4", zoom(0.6)); });
  caption(c, W, H, s, t, s.look === "duo" || s.dark || iris > 0.6 ? "#FFF1E4" : "#0A0503");
}
function vignette(c: Ctx, W: number, H: number, k: number) { const g = c.createRadialGradient(W / 2, H * 0.44, H * 0.22, W / 2, H * 0.46, H * 0.72); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${k})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }

// ------------------------------------------------------------------ the wall that breaks
interface Shard { p: [number, number][]; x: number; y: number; r: number; i: number }
const walls = new Map<string, Shard[]>();
/** pieces of the frame around the blow: small near it, larger away (cells cut out one by one, half a plane at a time) */
function shards(W: number, H: number, ax: number, ay: number): Shard[] {
  const key = `${W}x${H}:${ax}:${ay}`, known = walls.get(key); if (known) return known; const pts: [number, number][] = [];
  // (glass: spokes from the blow, and rings further and further apart, so that the pieces are long and pointed)
  const rays = 17; for (let k = 0, r = 0.022; r < 1; k++, r *= 1.62) for (let j = 0; j < rays; j++) { const a = ((j + (rnd(j, 1) - 0.5) * 0.72 + (rnd(j, k + 40) - 0.5) * 0.3) / rays) * 6.283, q = r * (0.72 + 0.56 * rnd(j, k + 60)) * H, x = ax * W + Math.cos(a) * q, y = ay * H + Math.sin(a) * q; if (x > -0.12 * W && x < 1.12 * W && y > -0.08 * H && y < 1.08 * H) pts.push([x, y]); }
  const all = pts.map((a, i) => { let poly: [number, number][] = [[-9, -9], [W + 9, -9], [W + 9, H + 9], [-9, H + 9]];
    for (let j = 0; j < pts.length && poly.length > 2; j++) { if (j === i) continue; const b = pts[j], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[0] - a[0], ny = b[1] - a[1], side = (q: [number, number]) => (q[0] - mx) * nx + (q[1] - my) * ny, o: [number, number][] = []; for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q); if (sp <= 0) o.push(p); if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) { const f = sp / (sp - sq); o.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); } } poly = o; }
    const x = poly.reduce((n, q) => n + q[0], 0) / (poly.length || 1), y = poly.reduce((n, q) => n + q[1], 0) / (poly.length || 1); return { p: poly, x, y, r: Math.hypot(x - ax * W, y - ay * H), i }; }).filter((s) => s.p.length > 2);
  walls.set(key, all); return all;
}
function shatter(c: Ctx, W: number, H: number, pic: HTMLCanvasElement, q: number, at: number[], tint: string, under: () => void) {
  const S = shards(W, H, at[0], at[1]), X = at[0] * W, Y = at[1] * H, path = (s: Shard) => { c.beginPath(); s.p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  if (q < 0.42) {
    // the cracks run out from the blow, the light comes through
    const k = out(q / 0.42, 2.2), jolt = Math.sin(q * 90) * 0.006 * W * k; c.save(); c.translate(jolt, -jolt * 0.6); c.drawImage(pic, 0, 0); c.lineJoin = "round";
    for (const pass of [0, 1]) for (const s of S) { const a = clamp((k * H * 0.62 - s.r) / (H * 0.12)); if (a <= 0) continue; path(s); const near = 1 - clamp(s.r / (H * 0.5)); c.globalAlpha = a * (pass ? 0.95 : 0.4); c.strokeStyle = pass ? "#FFF6EC" : "#120400"; const w = W * (0.0014 + (0.4 + rnd(s.i, 12)) * 0.0062 * near * k); c.lineWidth = pass ? w : w * 2.6 + W * 0.002; if (!pass) { c.save(); c.translate(W * 0.003, W * 0.004); path(s); c.stroke(); c.restore(); c.globalAlpha = a * 0.13 * rnd(s.i, 13); c.fillStyle = rnd(s.i, 14) > 0.5 ? "#FFFFFF" : "#000000"; path(s); c.fill(); } else c.stroke(); }
    c.restore(); const g = c.createRadialGradient(X, Y, 0, X, Y, W * 0.42 * k); g.addColorStop(0, `rgba(255,240,224,${0.55 * k})`); g.addColorStop(1, "rgba(255,240,224,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H); return;
  }
  const f = (q - 0.42) / 0.58, e = out(f, 1.7); under();
  for (const s of S) {
    const d = 1 - clamp(s.r / (H * 0.8)), go = clamp((f - (1 - d) * 0.16) / 0.84); const dx = s.x - X, dy = s.y - Y, n = Math.hypot(dx, dy) || 1, v = (0.22 + 0.62 * d + 0.42 * rnd(s.i, 9)) * H * 0.62, m = out(go, 1.5), z = 1 + go * (0.5 + 1.7 * rnd(s.i, 3)) * d; c.save();
    c.translate(s.x + (dx / n) * v * m, s.y + (dy / n) * v * m + go * go * H * 0.34); c.rotate((rnd(s.i, 4) - 0.5) * 5 * go); c.scale(z * lerp(1, Math.cos(go * 5 * (rnd(s.i, 7) - 0.3)), 0.8), z); c.translate(-s.x, -s.y); c.globalAlpha = clamp((1 - f) * 5); path(s); c.save(); c.clip(); c.drawImage(pic, 0, 0); c.fillStyle = `rgba(0,0,0,${0.45 * go * rnd(s.i, 8)})`; c.fillRect(s.x - W, s.y - H, 2 * W, 2 * H); c.restore(); c.strokeStyle = `rgba(255,236,216,${0.5 * (1 - e)})`; c.lineWidth = W * 0.003; c.stroke(); c.restore();
  }
  // dust
  for (let i = 0; i < 90; i++) { const a = rnd(i, 21) * 6.283, v = (0.25 + 0.75 * rnd(i, 22)) * H * 0.62 * out(f, 1.6), r = W * (0.002 + 0.007 * rnd(i, 23)) * (1 - f * 0.6); c.globalAlpha = clamp((1 - f) * 2) * 0.9; c.fillStyle = i % 3 ? "#FFF1E4" : mix(tint, "#000000", 0.3); c.fillRect(X + Math.cos(a) * v, Y + Math.sin(a) * v + f * f * H * 0.24, r, r); } c.globalAlpha = 1;
}

let grain: HTMLCanvasElement | null = null;
function film(c: Ctx, W: number, H: number, t: number) {
  if (!grain) { grain = document.createElement("canvas"); grain.width = grain.height = 256; const x = grain.getContext("2d")!, d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = rnd(i, 77) * 255; d.data.set([v, v, v, 255], i * 4); } x.putImageData(d, 0, 0); }
  const k = Math.floor(t * 24), s = W / 540; c.save(); c.globalCompositeOperation = "overlay"; c.globalAlpha = 0.085; c.scale(s, s); for (let y = -(rnd(k, 1) * 256); y < H / s; y += 256) for (let x = -(rnd(k, 2) * 256); x < W / s; x += 256) c.drawImage(grain, x, y); c.restore();
}

/** Whether a documentary shot has the frame at t. */
export const docAt = (layers: MotionLayer[], t: number) => layers.find((m) => m.kind === "doc" && t >= m.start && t < m.end && m.shots?.some((s) => t >= s.t && t < s.end));

/** The picture, remade (nothing drawn, false: no shot now). `tv`: the video's own time. */
export function drawDoc(c: Ctx, W: number, H: number, layers: MotionLayer[], t: number, tv: number, src: FrameSource | null, mattes: Matte[] | undefined): boolean {
  const m = docAt(layers, t); if (!m) return false; const S = m.shots!, i = S.findIndex((s) => t >= s.t && t < s.end), s = S[i], next = S[i + 1]?.t === s.end ? S[i + 1] : undefined, prev = i > 0 && S[i - 1].end === s.t ? S[i - 1] : undefined;
  const p = sheet("doc", W, H); shotOn(p, W, H, s, t, tv, src, mattes); const pic = p.canvas; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  const outLen = s.out === "shatter" ? s.outLen ?? 0.75 : 0.12, left = s.end - t, inn = t - s.t;
  if (s.out === "shatter" && left < outLen) shatter(c, W, H, pic, 1 - left / outLen, s.at ?? [0.5, 0.42], s.tint ?? TINT, () => { const n = sheet("under", W, H); if (next) shotOn(n, W, H, next, next.t, tv, src, mattes); else wall(n, W, H, TINT, 0, true); c.drawImage(n.canvas, 0, 0); });
  else {
    // a whip: the frame flies off, blurred by its own speed, and the next one lands the same way
    const go = s.out === "whip" && next && left < outLen ? Math.pow(1 - left / outLen, 2) : 0, come = prev?.out === "whip" && inn < 0.2 ? Math.pow(1 - inn / 0.2, 3) : 0, way = i % 2 ? -1 : 1, x = -way * go * W * 0.9 + (i % 2 ? -1 : 1) * -come * W * 0.7 * -1, v = go > 0 ? go * 0.5 : come * 0.42;
    if (v > 0.01) { const n = 14; c.fillStyle = mix(s.tint ?? TINT, "#000000", 0.55); c.fillRect(0, 0, W, H); for (let k = 0; k < n; k++) { const X = x + (k / (n - 1) - 0.5) * v * W * 0.8; c.globalAlpha = 1 / (k + 1); c.drawImage(pic, X, 0); for (const e of X > 0 ? [X] : [X + 2 * W]) { c.save(); c.translate(e, 0); c.scale(-1, 1); c.drawImage(pic, 0, 0); c.restore(); } } c.globalAlpha = 1; }
    else c.drawImage(pic, 0, 0);
    if (prev && inn < 0.1 && prev.out !== "whip") { c.fillStyle = `rgba(255,232,210,${(prev.out === "shatter" ? 0.5 : 0.28) * (1 - inn / 0.1)})`; c.fillRect(0, 0, W, H); }
  }
  film(c, W, H, t); c.restore(); return true;
}
