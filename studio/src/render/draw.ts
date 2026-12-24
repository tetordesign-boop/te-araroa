// One frame of the short, drawn the same way for the live preview and for the final export, so what Ewan sees while
// editing is exactly what he gets.

import type { Segment, Style, TextLayer } from "../types";
import { drawEcran } from "./ecran";
import { drawMix } from "./mix";

export const OUT_W = 1080;
export const OUT_H = 1920;
export const FONT = '"Archivo Variable", "Archivo", system-ui, sans-serif';

export interface FrameSource {
  image: CanvasImageSource;
  /** natural size of the image */
  w: number;
  h: number;
}

export interface Box { id: string; x: number; y: number; w: number; h: number }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const backOut = (x: number) => { const t = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export function stretchKeyword(width: number): string {
  if (width <= 68) return "extra-condensed";
  if (width <= 81) return "condensed";
  if (width <= 94) return "semi-condensed";
  if (width <= 106) return "normal";
  if (width <= 118) return "semi-expanded";
  return "expanded";
}

function setFont(ctx: CanvasRenderingContext2D, px: number, weight: number, width: number) {
  const kw = stretchKeyword(width);
  ctx.font = `${kw === "normal" ? "" : kw + " "}${Math.round(weight)} ${Math.round(px)}px ${FONT}`;
  if ("fontStretch" in ctx) ctx.fontStretch = kw as CanvasFontStretch;
}

/** The picture of one segment, cropped to 9:16 around its focus, with its slow zoom and its arrival effect. */
export function drawPicture(ctx: CanvasRenderingContext2D, W: number, H: number, src: FrameSource | null, seg: Segment | null, local: number, segLen: number, style: Style) {
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (src && seg && src.w > 0 && src.h > 0) {
    const p = segLen > 0 ? clamp(local / segLen) : 0;
    let zoom = seg.zoomFrom + (seg.zoomTo - seg.zoomFrom) * smooth(p);
    if (seg.enter === "punch") zoom *= 1 + 0.14 * (1 - easeOut(local / 0.28));
    const cover = Math.max(W / src.w, H / src.h) * zoom;
    const dw = src.w * cover;
    const dh = src.h * cover;
    // the crop's centre follows focusX, without ever showing an edge
    let x = W / 2 - dw * seg.focusX;
    x = Math.min(0, Math.max(W - dw, x));
    const y = (H - dh) / 2;
    const g = style.grade;
    const c = ctx as CanvasRenderingContext2D & { filter?: string };
    if (typeof c.filter === "string") c.filter = `contrast(${g.contrast}) saturate(${g.saturation})`;
    if (seg.enter === "whip" && local < 0.18) {
      // a fast slide from the right with a trail, like a whip pan
      const k = 1 - easeOut(local / 0.18);
      for (let i = 4; i >= 0; i--) {
        ctx.globalAlpha = i === 0 ? 1 : 0.22;
        ctx.drawImage(src.image, x + W * 0.35 * k * (1 + i * 0.12), y, dw, dh);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.drawImage(src.image, x, y, dw, dh);
    }
    if (typeof c.filter === "string") c.filter = "none";
    if (Math.abs(g.warmth) > 0.01) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = g.warmth > 0 ? `rgba(255,150,70,${0.35 * g.warmth})` : `rgba(80,150,255,${-0.35 * g.warmth})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    }
    if (seg.enter === "flash" && local < 0.22) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - easeOut(local / 0.22))})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}

interface Run { text: string; accent: boolean }

/** "Jour 3 sur le *Te Araroa*": words between stars are in the accent colour. */
export function parseRuns(text: string): Run[][] {
  const words: Run[] = [];
  let accent = false;
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    let w = raw;
    const opens = w.startsWith("*");
    if (opens) { accent = true; w = w.slice(1); }
    const closes = w.endsWith("*");
    if (closes) w = w.slice(0, -1);
    if (w) words.push({ text: w, accent });
    if (closes) accent = false;
  }
  return [words];
}

function wrap(ctx: CanvasRenderingContext2D, words: Run[], maxW: number, space: number): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  let w = 0;
  for (const word of words) {
    const ww = ctx.measureText(word.text).width;
    if (line.length && w + space + ww > maxW) { lines.push(line); line = []; w = 0; }
    w += (line.length ? space : 0) + ww;
    line.push(word);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** All the texts visible at time t; returns their boxes (for tapping and dragging them in the editor). */
export function drawTexts(ctx: CanvasRenderingContext2D, W: number, H: number, texts: TextLayer[], t: number, style: Style, beat?: number): Box[] {
  const boxes: Box[] = [];
  for (const layer of texts) {
    if (t < layer.start || t >= layer.end || !layer.text.trim()) continue;
    // the day label keeps its small trail-marker look in both modes
    const b = style.text.mode === "ecran"
      ? drawEcran(ctx, W, H, layer, t - layer.start, layer.end - layer.start, style)
      : style.text.mode === "mix" && layer.kind !== "label"
        ? drawMix(ctx, W, H, layer, t - layer.start, layer.end - layer.start, style, beat)
        : drawText(ctx, W, H, layer, t - layer.start, layer.end - layer.start, style);
    if (b) boxes.push(b);
  }
  return boxes;
}

function drawText(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, local: number, len: number, style: Style): Box | null {
  const title = layer.kind === "hook" || layer.kind === "end";
  const label = layer.kind === "label";
  const px = Math.max(10, layer.size * W);
  const weight = title ? style.font.titleWeight : label ? 640 : style.font.textWeight;
  const width = title ? style.font.titleWidth : style.font.textWidth;
  let text = layer.text;
  if (title && style.font.uppercaseTitles) text = text.toUpperCase();
  ctx.save();
  setFont(ctx, px, weight, width);
  ctx.textBaseline = "alphabetic";
  const space = ctx.measureText(" ").width;
  const words = parseRuns(text)[0];
  // titles wrap narrower: their entrance enlarges them for a moment, and they must never touch the edges
  const lines = wrap(ctx, words, W * (label ? 0.8 : title ? 0.78 : 0.86), space);
  const lh = px * (title ? 1.02 : 1.2);
  const widths = lines.map((l) => l.reduce((s, r, i) => s + ctx.measureText(r.text).width + (i ? space : 0), 0));
  const blockW = Math.max(...widths, 1);
  const blockH = lines.length * lh;
  const cx = layer.x * W;
  const cy = layer.y * H;
  const top = cy - blockH / 2;

  // in / out
  const fadeOut = clamp((len - local) / 0.15);
  let alpha = fadeOut;
  let scale = 1;
  let dy = 0;
  switch (layer.anim) {
    // the first frame always shows something of the title: it is the cover Instagram and TikTok pick by default
    case "punch": scale = 1 + 0.16 * (1 - easeOut(local / 0.22)); break;
    case "pop": scale = 0.55 + 0.45 * backOut(local / 0.3); alpha *= 0.45 + 0.55 * clamp(local / 0.08); break;
    case "rise": dy = H * 0.035 * (1 - easeOut(local / 0.35)); alpha *= 0.35 + 0.65 * easeOut(local / 0.3); break;
    default: break;
  }
  // how much of the text is shown (typewriter) / which word is being said (words)
  const total = words.length;
  const typed = layer.anim === "type" ? Math.ceil(clamp(local / Math.min(1.2, 0.06 * text.length)) * text.length) : Infinity;
  const spoken = layer.anim === "words" ? Math.min(total - 1, Math.floor((local / Math.max(0.2, len - 0.15)) * total)) : -1;

  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy + dy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  const box = style.caption.box;
  const hasBox = !title && !label && box !== "none";
  let chars = 0;
  let wordIndex = 0;
  lines.forEach((line, li) => {
    const lw = widths[li];
    let x = cx - lw / 2;
    const base = top + li * lh + px * (title ? 0.86 : 0.9);
    if (hasBox) {
      const padX = px * 0.38, padY = px * 0.2;
      ctx.fillStyle = withAlpha(style.colors.box, 0.88);
      roundRect(ctx, x - padX, base - px * 0.92 - padY, lw + 2 * padX, px * 1.16 + 2 * padY, box === "pill" ? px * 0.45 : px * 0.12);
      ctx.fill();
    }
    if (label) {
      // the trail's own marker: a small orange triangle before the words
      const s = px * 0.62;
      ctx.fillStyle = style.colors.accent;
      ctx.beginPath();
      ctx.moveTo(x - s * 1.25, base - px * 0.05);
      ctx.lineTo(x - s * 0.25, base - px * 0.05);
      ctx.lineTo(x - s * 0.75, base - px * 0.05 - s * 0.95);
      ctx.closePath();
      ctx.fill();
    }
    for (const run of line) {
      let piece = run.text;
      if (typed !== Infinity) {
        const left = typed - chars;
        if (left <= 0) piece = "";
        else if (left < piece.length) piece = piece.slice(0, left);
      }
      chars += run.text.length + 1;
      const ww = ctx.measureText(run.text).width;
      if (piece) {
        const hot = run.accent || (spoken >= 0 && wordIndex === spoken);
        const color = hot ? style.colors.accent : style.colors.text;
        if (!hasBox) {
          ctx.lineJoin = "round";
          ctx.lineWidth = px * (title ? 0.12 : label ? 0.1 : 0.16);
          ctx.strokeStyle = withAlpha(style.colors.stroke, title ? 0.55 : 0.85);
          ctx.strokeText(piece, x, base);
        }
        if (spoken >= 0 && wordIndex > spoken) ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = color;
        ctx.fillText(piece, x, base);
        ctx.globalAlpha = alpha;
      }
      x += ww + space;
      wordIndex++;
    }
  });
  ctx.restore();
  return { id: layer.id, x: cx - blockW / 2, y: top, w: blockW, h: blockH };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function withAlpha(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Fonts must be ready before the first frame is drawn, or the canvas silently uses a fallback face. */
export async function fontsReady(style: Style): Promise<void> {
  const tries = [
    `600 40px "Poppins"`, `700 40px "Poppins"`, `800 40px "Poppins"`,
    `italic 400 40px "Instrument Serif"`, `700 40px "Caveat"`, `extra-condensed 900 40px ${FONT}`,
    `${stretchKeyword(style.font.titleWidth)} ${style.font.titleWeight} 64px ${FONT}`,
    `${stretchKeyword(style.font.textWidth)} ${style.font.textWeight} 40px ${FONT}`,
    `640 30px ${FONT}`,
    `italic expanded 900 64px ${FONT}`, `expanded 800 40px ${FONT}`, `italic semi-expanded 900 64px ${FONT}`, `500 40px ${FONT}`, `400 30px "Michroma"`,
  ];
  try { await Promise.all(tries.map((f) => document.fonts.load(f.replace(/^normal /, ""), "AÉ jour ā"))); } catch { /* the fallback face then */ }
}
