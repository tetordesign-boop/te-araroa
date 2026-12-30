// Someone cut out of the picture: a small black and white film (the matte, made by Claude with an open model, sent with
// the pack) says where he is; here its soft edges are set right on the full-size picture, colour by colour, and he is
// graded. WebGL2: one pass, on the phone's graphics chip.

import { loadFile } from "../db";
import { mediabunny, openInput } from "../media/probe";
import type { Matte } from "../types";

/** a matte, unpacked: one byte a pixel */
export interface Film { w: number; h: number; fps: number; at: number; frames: Uint8Array[] }
const films = new Map<string, Film>();
let loading: Promise<void> | null = null;

/** Every matte of a video, unpacked before its first picture (a few MB a second of film: only what the pack cuts out). */
export async function loadMattes(list: Matte[] | undefined): Promise<void> {
  for (const k of [...films.keys()]) if (!list?.some((m) => m.key === k)) films.delete(k);
  const todo = (list ?? []).filter((m) => m.key && !films.has(m.key));
  if (!todo.length) return;
  while (loading) await loading;
  loading = (async () => {
    const mb = await mediabunny();
    for (const m of todo) {
      if (films.has(m.key!)) continue;
      const input = await openInput(await loadFile(m.key!));
      try {
        const v = await input.getPrimaryVideoTrack();
        if (!v) continue;
        const w = Math.min(288, await v.getDisplayWidth()), h = Math.round((w * (await v.getDisplayHeight())) / (await v.getDisplayWidth())), sink = new mb.CanvasSink(v, { width: w, height: h, fit: "fill", poolSize: 2 });
        const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true })!, frames: Uint8Array[] = []; let last = 0;
        for await (const f of sink.canvases()) {
          x.drawImage(f.canvas as CanvasImageSource, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
          for (let i = 0; i < a.length; i++) a[i] = d[i * 4];
          frames.push(a); last = f.timestamp + f.duration;
        }
        if (frames.length) films.set(m.key!, { w, h, fps: frames.length / last, at: m.at, frames });
      } finally { input.dispose(); }
    }
  })();
  try { await loading; } finally { loading = null; }
}
/** where he is at this moment of the video (its own time, pauses not counted), if a matte says so */
export function maskAt(list: Matte[] | undefined, t: number): { w: number; h: number; a: Uint8Array } | null {
  for (const m of list ?? []) { const f = m.key ? films.get(m.key) : undefined; if (!f) continue; const i = Math.round((t - f.at) * f.fps - 0.25); if (i >= -1 && i <= f.frames.length) return { w: f.w, h: f.h, a: f.frames[Math.max(0, Math.min(f.frames.length - 1, i))] }; }
  return null;
}

const VERT = `#version 300 es
in vec2 p; out vec2 u; void main() { u = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D F, M; uniform vec2 mp, fp, fit; uniform float cut, duo, lift; uniform vec3 tint;
vec3 pic(vec2 q) { return texture(F, (q - .5) * fit + .5).rgb; }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  vec3 c = pic(u); float a = 1.;
  if (cut > .5) {
    float m0 = texture(M, u).r; a = m0;
    // (only along his edges: each point asks its neighbours of the same colour whether they are him)
    if (m0 > .02 && m0 < .98) { float s = 0., w = 0.; for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) { vec2 d = vec2(x, y), q = u + d * mp * .8; vec3 e = pic(q) - c; float k = exp(-dot(d, d) * .11 - dot(e, e) * 46.); float m = texture(M, q).r; s += k * m; w += k; } a = s / max(w, 1e-4); }
    a = smoothstep(.16, .86, a);
  }
  float l = lum(c);
  if (duo > .5) { float k = smoothstep(.02, .94, pow(l, 1.12) * (1. + lift)); vec3 lo = vec3(.035, .008, .0), mi = tint * .80, hi = mix(tint, vec3(1.), cut > .5 ? .36 : .16); c = k < .55 ? mix(lo, mi, k / .55) : mix(mi, hi, (k - .55) / .45); }
  else { c = mix(vec3(l), c, 1.1); c = mix(c, c * c * (3. - 2. * c), .44); c = min(c, 1. - .5 * (1. - c) * (1. - .35 * smoothstep(.7, 1., c))); c *= 1. + lift; if (cut > .5) { float edge = 1. - smoothstep(.55, 1., a); c = mix(c, tint * (lum(c) * .9 + .10), edge * .75); c = mix(c, c * mix(vec3(1.), tint * 1.25, .35), smoothstep(.45, 0., lum(c)) * .5); } }
  o = vec4(clamp(c, 0., 1.) * a, a);
}`;

class Cutter {
  canvas = document.createElement("canvas");
  lost = false;
  private gl: WebGL2RenderingContext;
  private at: Record<string, WebGLUniformLocation | null> = {};
  private F: WebGLTexture;
  private M: WebGLTexture;
  constructor() {
    this.canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const gl = this.canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!gl) throw new Error("no webgl2"); this.gl = gl;
    const sh = (k: number, s: string) => { const x = gl.createShader(k)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? "shader"); return x; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "program"); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["F", "M", "mp", "fp", "fit", "cut", "duo", "lift", "tint"]) this.at[n] = gl.getUniformLocation(p, n);
    const tex = (unit: number) => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    this.F = tex(0); this.M = tex(1); gl.uniform1i(this.at.F, 0); gl.uniform1i(this.at.M, 1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  run(src: CanvasImageSource, sw: number, sh: number, W: number, H: number, mask: { w: number; h: number; a: Uint8Array } | null, duo: boolean, tint: number[], lift: number): HTMLCanvasElement {
    const gl = this.gl, c = this.canvas; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.F); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
    if (mask) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.M); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mask.w, mask.h, 0, gl.RED, gl.UNSIGNED_BYTE, mask.a); gl.uniform2f(this.at.mp, 1 / mask.w, 1 / mask.h); }
    // (the picture fills the frame, as drawPicture does)
    const k = Math.max(W / sw, H / sh); gl.uniform2f(this.at.fit, W / (sw * k), H / (sh * k)); gl.uniform2f(this.at.fp, 1 / sw, 1 / sh);
    gl.uniform1f(this.at.cut, mask ? 1 : 0); gl.uniform1f(this.at.duo, duo ? 1 : 0); gl.uniform1f(this.at.lift, lift); gl.uniform3f(this.at.tint, tint[0], tint[1], tint[2]);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); return c;
  }
}
let one: Cutter | null = null, never = false;
/** the picture graded (and, with a mask, him alone); null when this phone can't */
export function cutout(...a: Parameters<Cutter["run"]>): HTMLCanvasElement | null {
  if (never) return null;
  try { if (!one || one.lost) one = new Cutter(); return one.run(...a); } catch (e) { console.warn("cut", e); never = true; one = null; return null; }
}
let soft: HTMLCanvasElement | null = null;
/** his shadow: the mask, very small and blurred, black */
export function shadowOf(mask: { w: number; h: number; a: Uint8Array }): HTMLCanvasElement {
  const w = 72, h = Math.round((w * mask.h) / mask.w), P = 14; let b = new Float32Array((w + 2 * P) * (h + 2 * P)); const W = w + 2 * P, H = h + 2 * P;
  // (its sides go on past the frame: he does too)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.min(w - 1, Math.max(0, x - P)), j = Math.min(h - 1, Math.max(0, y - P)); b[y * W + x] = y < P ? 0 : mask.a[Math.floor(((j + 0.5) * mask.h) / h) * mask.w + Math.floor(((i + 0.5) * mask.w) / w)] / 255; }
  for (let pass = 0; pass < 3; pass++) for (const s of [1, W]) { const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { let v = 0, n = 0; for (let k = -2; k <= 2; k++) { const j = i + k * s; if (j >= 0 && j < b.length) { v += b[j]; n++; } } o[i] = v / n; } b = o; }
  soft ??= document.createElement("canvas"); soft.width = W; soft.height = H; const c = soft.getContext("2d")!, d = c.createImageData(W, H); for (let i = 0; i < b.length; i++) d.data[i * 4 + 3] = 255 * b[i]; c.putImageData(d, 0, 0); return soft;
}
/** how far the shadow's picture goes past the frame, on each side, as a part of the frame's width */
export const SHADOW_PAD = 14 / 72;
