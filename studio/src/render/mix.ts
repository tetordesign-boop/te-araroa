// Mixed type: several faces in one phrase, the way the shorts Ewan likes are titled.
//
//   petits mots          → small Poppins (when the phrase also has big words), plain Poppins otherwise
//   MAJUSCULES / 3000    → big, heavy Poppins (a copper gradient if the style says so)
//   *serif*              → Instrument Serif italic, accent colour, glowing
//   **ÉTROIT**           → narrow heavy Archivo in capitals, highlight colour, glowing
//   ~manuscrit~          → Caveat
//   _souligné_           → a line drawn under the word as it arrives
//   /                    → a new line
//
// Words arrive one by one out of a blur ("build"), or line by line sliding in with a motion trail ("slide").

import type { Style, TextLayer } from "../types";
import type { Box } from "./draw";

export type Role = "small" | "plain" | "big" | "serif" | "punch" | "hand";

export interface Word { text: string; role: Role; under: boolean }

const SANS = '"Poppins", system-ui, sans-serif';
const SERIF = '"Instrument Serif", Georgia, serif';
const NARROW = '"Archivo Variable", "Archivo", system-ui, sans-serif';
const HAND = '"Caveat", "Bradley Hand", cursive';

/** Size of each role, relative to the layer's size (the size of a big word). */
// (Instrument Serif and Caveat have small letters for their size: they are set larger to match the heavy sans)
export const SCALE: Record<Role, number> = { small: 0.56, plain: 0.72, big: 1, serif: 1.28, punch: 1.1, hand: 1.05 };

const isCaps = (w: string) => /\p{L}/u.test(w) && w.length >= 2 && w === w.toUpperCase() && w !== w.toLowerCase();
const isBigNumber = (w: string) => /^\d[\d.,:'’]*[\p{L}%]{0,3}$/u.test(w) && w.replace(/\D/g, "").length >= 2;

/** Words and their roles, from the text Ewan types (and "/" line breaks). */
export function parseMix(text: string): Word[][] {
  const lines: Word[][] = [[]];
  let mode: Role | null = null; // inside *…*, **…** or ~…~
  let under = false;
  // "/" alone or glued to words splits lines; keep URLs-like "a/b" rare enough not to matter here
  const tokens = text.replace(/\s*\/\s*/g, " / ").split(/\s+/).filter(Boolean);
  for (let raw of tokens) {
    if (raw === "/") { if (lines[lines.length - 1].length) lines.push([]); continue; }
    let role: Role | null = mode;
    // openings
    if (!mode) {
      if (raw.startsWith("**")) { mode = "punch"; raw = raw.slice(2); }
      else if (raw.startsWith("*")) { mode = "serif"; raw = raw.slice(1); }
      else if (raw.startsWith("~")) { mode = "hand"; raw = raw.slice(1); }
      role = mode;
    }
    if (raw.startsWith("_")) { under = true; raw = raw.slice(1); }
    let closeUnder = false;
    // closings (punctuation after the closing mark stays with the word)
    const m = /^(.*?)(\*\*|\*|~)?(_)?([.,!?;:…»"]*)$/u.exec(raw);
    let word = raw;
    let closes = false;
    if (m) {
      const [, body, mark, u, punct] = m;
      if (mark && mode && ((mark === "**" && mode === "punch") || (mark === "*" && mode === "serif") || (mark === "~" && mode === "hand"))) {
        closes = true;
        word = body + punct;
      } else if (mark) {
        word = body + mark + punct;
      } else {
        word = body + punct;
      }
      if (u) { closeUnder = true; word = word.replace(/_$/, ""); }
    }
    word = word.replace(/^_|_$/g, "");
    if (word) {
      const r: Role = role ?? (isCaps(word.replace(/[^\p{L}\p{N}]/gu, "")) || isBigNumber(word) ? "big" : "plain");
      lines[lines.length - 1].push({ text: r === "punch" ? word.toUpperCase() : word, role: r, under });
    }
    if (closes) mode = null;
    if (closeUnder || (under && /_[.,!?;:…»"]*$/.test(raw))) under = false;
  }
  const out = lines.filter((l) => l.length);
  // when the phrase has big or coloured words, the plain ones become the small connecting words
  const loud = out.some((l) => l.some((w) => w.role !== "plain"));
  if (loud) for (const l of out) for (const w of l) if (w.role === "plain") w.role = "small";
  return out;
}

export function fontFor(role: Role, px: number): string {
  switch (role) {
    case "small": return `600 ${px}px ${SANS}`;
    case "plain": return `700 ${px}px ${SANS}`;
    case "big": return `800 ${px}px ${SANS}`;
    case "serif": return `italic 400 ${px}px ${SERIF}`;
    case "punch": return `extra-condensed 900 ${px}px ${NARROW}`;
    case "hand": return `700 ${px}px ${HAND}`;
  }
}

export interface Placed { word: Word; x: number; y: number; w: number; px: number; index: number; line: number }
export interface MixLayout { placed: Placed[]; box: { x: number; y: number; w: number; h: number }; lines: number }

/**
 * Lines: the ones typed with "/", else made here — a change of role starts a new line, except one or two small
 * words just before a big one, which sit on its baseline ("add CREATORS"); lines too wide are wrapped.
 */
export function layoutMix(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, style: Style, explicit = parseMix(layer.text)): MixLayout {
  const base = Math.max(8, layer.size * W);
  const maxW = W * 0.84;
  const measure = (w: Word) => { const px = base * SCALE[w.role]; ctx.font = fontFor(w.role, px); return { px, w: ctx.measureText(w.text).width }; };
  // inside each typed line (or the whole phrase), a change of role starts a new line, except one or two small
  // words leading into a big word ("add CREATORS") or trailing a serif or handwritten one ("*text* like")
  const groups: Word[][] = [];
  for (const words of explicit) {
    let cur: Word[] = [];
    for (const w of words) {
      const prev = cur[cur.length - 1]?.role;
      if (!cur.length || prev === w.role) { cur.push(w); continue; }
      const smallLead = cur.every((x) => x.role === "small") && cur.length <= 2 && (w.role === "big" || w.role === "punch");
      const trailing = w.role === "small" && cur.some((x) => x.role === "serif" || x.role === "hand") && cur.filter((x) => x.role === "small").length < 3;
      if (smallLead || trailing) { cur.push(w); continue; }
      groups.push(cur);
      cur = [w];
    }
    if (cur.length) groups.push(cur);
  }
  // wrap lines wider than the frame
  const lines: Word[][] = [];
  for (const g of groups) {
    let line: Word[] = [];
    let width = 0;
    for (const w of g) {
      const m = measure(w);
      const space = m.px * 0.26;
      if (line.length && width + space + m.w > maxW) { lines.push(line); line = []; width = 0; }
      width += (line.length ? space : 0) + m.w;
      line.push(w);
    }
    if (line.length) lines.push(line);
  }
  // place: each line as tall as its biggest word, lines packed tight like in the references
  const placed: Placed[] = [];
  let y = 0;
  let index = 0;
  const widths: number[] = [];
  const lineTops: number[] = [];
  lines.forEach((line, li) => {
    const ms = line.map(measure);
    const top = Math.max(...ms.map((m) => m.px));
    const lead = top * (line.every((w) => w.role === "small") ? 1.05 : line.some((w) => w.role === "serif" || w.role === "hand") ? 0.98 : 0.92);
    y += li === 0 ? top * 0.82 : lead;
    lineTops.push(y);
    let x = 0;
    ms.forEach((m, i) => {
      if (i) x += Math.max(ms[i - 1].px, m.px) * 0.24;
      placed.push({ word: line[i], x, y, w: m.w, px: m.px, index: index++, line: li });
      x += m.w;
    });
    widths.push(x);
  });
  const blockW = Math.max(1, ...widths);
  const blockH = y + base * 0.22;
  const cx = layer.x * W;
  const cy = layer.y * H;
  const left = style.text.align === "left";
  const x0 = Math.min(W - blockW - W * 0.04, Math.max(W * 0.04, cx - blockW / 2));
  const y0 = cy - blockH / 2;
  for (const p of placed) {
    const lw = widths[p.line];
    p.x += left ? x0 : cx - lw / 2;
    p.y += y0;
  }
  return { placed, box: { x: left ? x0 : cx - blockW / 2, y: y0, w: blockW, h: blockH }, lines: lines.length };
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

/** When each word arrives (s after the layer starts): faster for long phrases, all in before 70 % of the layer. */
export function arrivals(n: number, len: number, beat?: number): number[] {
  if (n <= 1) return [0];
  let step = beat ? Math.min(0.42, Math.max(0.16, beat / 2)) : 0.24;
  const budget = Math.max(0.2, Math.min(len * 0.7, len - 0.3));
  if (step * (n - 1) > budget) step = budget / (n - 1);
  return Array.from({ length: n }, (_, i) => i * step);
}

function hexA(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Draw a mixed-type layer at `local` seconds into it; returns its box for tapping and dragging. */
export function drawMix(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, local: number, len: number, style: Style, beat?: number): Box {
  const lay = layoutMix(ctx, W, H, layer, style);
  const build = layer.anim === "build" || layer.anim === "words";
  const slide = layer.anim === "slide";
  // what arrives together: little connecting words of a line as one group ("why do many"), each other word on its
  // own; a title's whole first line at once, so the very first frame (the cover) already says something
  const unit: number[] = [];
  let u = -1;
  lay.placed.forEach((p, i) => {
    const prev = lay.placed[i - 1];
    const together = prev && prev.line === p.line && ((p.word.role === "small" && prev.word.role === "small") || (layer.kind !== "caption" && p.line === 0));
    if (!together) u++;
    unit.push(u);
  });
  const times = build ? arrivals(u + 1, len, beat) : slide ? arrivals(lay.lines, len, beat) : [];
  const fadeOut = clamp((len - local) / 0.1);
  // whole-block entrances kept from v1
  let blockScale = 1, blockAlpha = 1, blockDy = 0;
  if (layer.anim === "pop") { const t = clamp(local / 0.3); blockScale = 0.6 + 0.4 * (1 + 2.9 * Math.pow(t - 1, 3) + 1.9 * Math.pow(t - 1, 2)); blockAlpha = 0.45 + 0.55 * clamp(local / 0.08); }
  if (layer.anim === "punch") blockScale = 1 + 0.16 * (1 - easeOut(local / 0.22));
  if (layer.anim === "rise") { blockDy = H * 0.035 * (1 - easeOut(local / 0.35)); blockAlpha = 0.35 + 0.65 * easeOut(local / 0.3); }
  const typed = layer.anim === "type" ? Math.ceil(clamp(local / Math.min(1.2, 0.05 * layer.text.length)) * layer.text.length) : Infinity;

  const cx = lay.box.x + lay.box.w / 2;
  const cy = lay.box.y + lay.box.h / 2;
  ctx.save();
  ctx.translate(cx, cy + blockDy);
  ctx.scale(blockScale, blockScale);
  ctx.translate(-cx, -cy);
  ctx.textBaseline = "alphabetic";
  let chars = 0;
  for (const p of lay.placed) {
    const at = build ? times[unit[p.index]] : slide ? times[p.line] : 0;
    const k = local - at;
    if (k < 0) { chars += p.word.text.length + 1; continue; }
    // the way the references bring words in: 4 frames from a blur to sharp, a touch bigger, then settled
    // the title's first line is already there on the very first frame: it is the cover
    const cover = layer.kind === "hook" && layer.start === 0 && at === 0;
    const inT = build && !cover ? clamp(k / 0.13) : 1;
    const alpha = blockAlpha * fadeOut * (build ? easeOut(inT) : 1);
    const blur = build ? (1 - easeOut(inT)) * p.px * 0.16 : 0;
    const sc = build ? 1 + 0.1 * (1 - easeOut(inT)) : 1;
    const dx = slide ? W * 0.32 * (1 - easeOut(k / 0.2)) : 0;
    const trail = slide && k < 0.2 ? (1 - easeOut(k / 0.2)) * W * 0.05 : 0;
    let text = p.word.text;
    if (typed !== Infinity) {
      const left = typed - chars;
      text = left <= 0 ? "" : text.slice(0, left);
    }
    chars += p.word.text.length + 1;
    if (!text) continue;
    ctx.font = fontFor(p.word.role, p.px);
    const wx = p.x + p.w / 2;
    const wy = p.y - p.px * 0.35;
    ctx.save();
    ctx.translate(wx + dx, wy);
    ctx.scale(sc, sc);
    ctx.translate(-wx, -wy);
    const fill = fillFor(ctx, p, style);
    const glowColor = p.word.role === "serif" || p.word.role === "hand" ? style.colors.accent : p.word.role === "punch" ? style.colors.highlight : null;
    const passes: [number, number][] = blur > 0.6 ? ring(blur) : trail > 1 ? [[0, 0], [trail * 0.5, 0], [trail, 0], [trail * 1.6, 0]] : [[0, 0]];
    const a = alpha / (passes.length > 1 ? passes.length * 0.55 : 1);
    for (const [ox, oy] of passes) {
      // the letters with a soft dark shadow (readable on snow as on bush), then again with the coloured glow
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = fill;
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = p.px * 0.22;
      ctx.shadowOffsetY = p.px * 0.035;
      ctx.fillText(text, p.x + ox, p.y + oy);
      ctx.shadowOffsetY = 0;
      if (glowColor && style.text.glow > 0) {
        ctx.shadowColor = hexA(glowColor, 0.9 * style.text.glow);
        ctx.shadowBlur = p.px * 0.55 * style.text.glow;
        ctx.fillText(text, p.x + ox, p.y + oy);
      }
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
    }
    if (p.word.under) {
      const u = easeOut(clamp((k - 0.08) / 0.22));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.word.role === "serif" ? style.colors.text : style.colors.accent;
      const h = Math.max(2, p.px * 0.065);
      const yy = p.y + p.px * 0.2;
      ctx.beginPath();
      ctx.roundRect?.(p.x, yy, p.w * u, h, h / 2);
      if (!ctx.roundRect) ctx.rect(p.x, yy, p.w * u, h);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
  return { id: layer.id, ...lay.box };
}

/** Eight offsets around a circle: drawn faintly, they make the letters look out of focus (canvas blur filters are
 * not on every iPhone, and this looks the same in the preview and the export). */
function ring(r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return out;
}

function fillFor(ctx: CanvasRenderingContext2D, p: Placed, style: Style): string | CanvasGradient {
  switch (p.word.role) {
    case "serif": case "hand": return style.colors.accent;
    case "punch": return style.colors.highlight;
    case "big": {
      if (!style.text.gradient) return style.colors.text;
      // text colour at the top melting into warm copper at the foot of the letters, like "Videos" in the reference
      const g = ctx.createLinearGradient(0, p.y - p.px * 0.75, 0, p.y + p.px * 0.05);
      g.addColorStop(0, style.colors.text);
      g.addColorStop(0.45, style.colors.text);
      g.addColorStop(1, "#D9A27A");
      return g;
    }
    default: return style.colors.text;
  }
}
