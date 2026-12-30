// Claude as a collector's figurine (Ewan's choice, 29 Dec 2026): matte violet vinyl, a knitted docker's beanie, a fleece
// hoodie, white sneakers. A real 3D model, lit and drawn by the phone's graphics chip, in the same poses as the marker
// drawing (bot.ts), so every act, every past pack and the export keep working. One picture depends on its time alone.
// One unit here is 100 of the drawing's; up is y, he looks towards +z, the floor is y = 0.

import * as T from "three";
import type { Look, Pose } from "./bot";
import { archivo, setFace as face } from "./faces";

type Ctx = CanvasRenderingContext2D;
const FLOOR = 158, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** a bumpy field, -1..1, the same on every phone */
function noise(x: number, y: number, z: number): number {
  const f = Math.floor, h = (a: number, b: number, c: number) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const i = f(x), j = f(y), k = f(z), s = (q: number) => q * q * (3 - 2 * q), u = s(x - i), v = s(y - j), w = s(z - k), L = lerp;
  return 2 * L(L(L(h(i, j, k), h(i + 1, j, k), u), L(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), L(L(h(i, j, k + 1), h(i + 1, j, k + 1), u), L(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w) - 1;
}

// ------------------------------------------------------------------ shapes
/** a sheet of nu x nv patches; `loop`: its two sides meet (their light too) */
function sheet(nu: number, nv: number, at: (u: number, v: number) => T.Vector3 | [number, number, number], loop = true): T.BufferGeometry {
  const g = new T.BufferGeometry(), n = (nu + 1) * (nv + 1), p = new Float32Array(n * 3), uv = new Float32Array(n * 2), ix: number[] = [];
  for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) { const q = at(k / nu, j / nv); if (Array.isArray(q)) p.set(q, i * 3); else q.toArray(p, i * 3); uv[i * 2] = k / nu; uv[i * 2 + 1] = j / nv; }
  for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const a = j * (nu + 1) + k, b = a + nu + 1; ix.push(a, b + 1, a + 1, a, b, b + 1); }
  g.setIndex(ix); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.userData = { nu, nv, loop }; shade(g); return g;
}
function shade(g: T.BufferGeometry) {
  g.computeVertexNormals(); const { nu, nv, loop } = g.userData as { nu: number; nv: number; loop: boolean }; if (!loop) return;
  const N = g.getAttribute("normal") as T.BufferAttribute;
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), d = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / d, y / d, z / d); N.setXYZ(b, x / d, y / d, z / d); }
}
/** its faces turned to the other side */
const flip = (g: T.BufferGeometry) => { const i = g.getIndex()!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k + 1); i.setX(k + 1, i.getX(k + 2)); i.setX(k + 2, a); } shade(g); return g; };
/** a hose along a curve: its rings turn as little as they can; written into the same buffers at each frame */
class Hose {
  geo: T.BufferGeometry;
  constructor(private n: number, private k: number, private r: (t: number) => number, private wrinkle = 0, private caps = true) { this.geo = flip(sheet(k, n, () => [0, 0, 0])); this.geo.boundingSphere = new T.Sphere(V(0, 1.5, 0), 9); }
  along(at: (t: number) => T.Vector3): this {
    const { n, k } = this, P = this.geo.getAttribute("position") as T.BufferAttribute, pts = [...Array(n + 1)].map((_, i) => at(i / n)); let side = V(0, 0, 1);
    for (let i = 0; i <= n; i++) {
      const d = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); side = side.clone().addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 1e-6) side = V(1, 0, 0).addScaledVector(d, -d.x); side.normalize();
      const up = d.clone().cross(side), t = i / n, end = this.caps ? Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 1 - Math.min(t, 1 - t) * n / 1.5), 2)))) : 1;
      for (let j = 0; j <= k; j++) { const a = (j / k) * TAU, c = Math.cos(a), s = Math.sin(a); let r = this.r(t) * end; if (this.wrinkle) r += end * this.wrinkle * (noise(c * 1.5 + 9, s * 1.5, t * 9) + 0.55 * noise(c * 3.2, s * 3.2 + 5, t * 17)); P.setXYZ(i * (k + 1) + j, pts[i].x + (side.x * c + up.x * s) * r, pts[i].y + (side.y * c + up.y * s) * r, pts[i].z + (side.z * c + up.z * s) * r); }
    }
    P.needsUpdate = true; shade(this.geo); return this;
  }
}
const bez = (a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) => (t: number) => { const u = 1 - t; return V(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t); };
const hose = (r: number, at: (t: number) => T.Vector3, n = 20, k = 12) => new Hose(n, k, () => r).along(at).geo;
/** a square with round corners, 1 at its edge, for whatever is boxy but soft */
const boxy = (a: number, q: number) => { const c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c), q) + Math.pow(Math.abs(s), q), -1 / q); return [c * r, s * r]; };

// ------------------------------------------------------------------ his head: a squashed ball, a little wider below
const HY = 1.67, RX = 0.96, RY = 0.8, RZ = 0.84, N = 2.25;
const halfAt = (y: number) => { const q = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y / RY), N)), 1 / N) * (1 - (0.055 * y) / RY); return [RX * q, RZ * q]; };
const onHead = (x: number, y: number) => { const w = 1 - (0.055 * y) / RY; return RZ * w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / (RX * w)), N) - Math.pow(Math.abs(y / RY), N)), 1 / N); };
const EYE = V(0.215, -0.035, 0.655), ER = 0.205;
/** the beanie's edge, above the middle of the head: higher in front */
const edge = (z: number) => 0.245 + 0.075 * z;

// ------------------------------------------------------------------ what things are made of
function picture(w: number, h: number, draw: (c: Ctx) => void, color = true): T.CanvasTexture {
  const k = document.createElement("canvas"); k.width = w; k.height = h; draw(k.getContext("2d")!); const t = new T.CanvasTexture(k); if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** a relief, as the light sees it (normals) and as the eye sees it (the hollows are darker) */
function relief(n: number, h: (x: number, y: number) => number, strength: number): { normal: T.DataTexture; tone: T.DataTexture } {
  const H = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = h(x / n, y / n);
  const a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4), at = (x: number, y: number) => H[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, d = Math.hypot(dx, dy, 1); a[i] = 127.5 + (127.5 * dx) / d; a[i + 1] = 127.5 + (127.5 * dy) / d; a[i + 2] = 127.5 + 127.5 / d; a[i + 3] = 255; b[i] = b[i + 1] = b[i + 2] = 255 * (0.34 + 0.66 * at(x, y)); b[i + 3] = 255; }
  const tex = (d: Uint8Array) => { const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { normal: tex(a), tone: tex(b) };
}
const again = (r: { normal: T.DataTexture; tone: T.DataTexture }, u: number, v: number) => { const c = { normal: r.normal.clone(), tone: r.tone.clone() }; c.normal.repeat.set(u, v); c.tone.repeat.set(u, v); return { normalMap: c.normal, map: c.tone }; };
/** two leaves of wool side by side: a knit stitch */
function stitch(x: number, y: number): number {
  let h = 0;
  for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) for (const [s, cx] of [[1, 0.27], [-1, 0.73]]) { const dx = x - cx - ox, dy = y - 0.5 - oy, a = s * 0.48, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a); h = Math.max(h, Math.sqrt(Math.max(0, 1 - (u / 0.235) ** 2 - (v / 0.66) ** 2))); }
  return h;
}

const HEAD_PARS = /* glsl */ `
uniform vec4 uMouth; uniform vec2 uMouthAt; uniform float uBlush; uniform float uEdge; uniform mat3 normalMatrix; varying vec3 vO;
// how far from the mouth's line (closed), and from its opening (open): both < 0 inside
float line(vec2 p) { float w = uMouth.x, c = uMouth.y; float x = clamp(p.x, -w, w); float y = c * (x * x / (w * w) - .55); float s = 2. * c * x / (w * w); return length(vec2(p.x - x, (p.y - y) / sqrt(1. + s * s))); }
float hole(vec2 p) { float w = uMouth.x, o = uMouth.z, k = clamp(uMouth.w, 0., 1.);
  vec2 a = vec2(w, o * .5), b = vec2(w, o); float round_ = (length(p / a) - 1.) * min(a.x, a.y);
  float e = (length((p - vec2(0., .02)) / b) - 1.) * min(b.x, b.y), f = p.y - .02 - .16 * p.x * p.x / w; float h = max(.028 - abs(e - f), 0.) / .028; float grin = max(e, f) + h * h * .007;
  return mix(round_, grin, smoothstep(.2, .7, k)); }
float relief(vec3 q) { vec2 p = q.xy - uMouthAt; if (q.z < .2) return 0.;
  if (uMouth.z > .02) { float d = hole(p); return .011 * exp(-pow((d - .026) / .020, 2.)) - .034 * smoothstep(.008, -.012, d); }
  float d = line(p); return .012 * exp(-pow((d - .042) / .022, 2.)) - .042 * exp(-pow(d / .018, 2.)); }
`;
const HEAD_COLOR = /* glsl */ `
{ vec2 p = vO.xy - uMouthAt; float front = smoothstep(.2, .35, vO.z);
  for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.; vec2 c = vec2(vO.x - s * .60, vO.y + .20) / vec2(.175, .115); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .30, .52), front * uBlush * .62 * exp(-dot(c, c) * 1.15)); }
  if (uMouth.z > .02) { float d = hole(p), in_ = front * smoothstep(.006, -.004, d); vec3 deep = mix(vec3(.10, .008, .022), vec3(.030, .002, .008), smoothstep(-.08, .02, p.y)); vec2 g = (p - vec2(0., -.012 - uMouth.z * mix(.42, .78, uMouth.w))) / vec2(uMouth.x * .62, uMouth.z * .42); deep = mix(deep, vec3(.72, .10, .16), smoothstep(1.1, .8, length(g))); diffuseColor.rgb = mix(diffuseColor.rgb, deep, in_); }
  else diffuseColor.rgb *= 1. - .86 * front * exp(-pow(line(p) / .017, 2.)); }
`;
const HEAD_NORMAL = /* glsl */ `
{ float e = .004; float h = relief(vO); vec3 g = vec3(relief(vO + vec3(e, 0., 0.)) - h, relief(vO + vec3(0., e, 0.)) - h, 0.) / e; normal = normalize(normal - normalMatrix * g * 1.1); }
`;
const HEAD_AO = /* glsl */ `
{ float e = uEdge + .075 * clamp(vO.z / .9, -1., 1.); float a = 1. - .62 * smoothstep(e - .16, e + .02, vO.y); for (int i = 0; i < 2; i++) { float s = i == 0 ? -1. : 1.; float d = length((vO.xy - vec2(s * .215, -.035)) / vec2(1., 1.)); a *= 1. - .34 * step(.2, vO.z) * smoothstep(.33, .20, d); }
  a *= 1. - .30 * smoothstep(-.35, -.8, vO.y); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a; reflectedLight.directDiffuse *= mix(1., a, .35); }
`;
/** the big head keeps the sky from what is under it */
const BODY_AO = /* glsl */ `
{ vec3 d = uHead - vW; float l = length(d); float o = max(0., dot(normalize(vWN), d / l)) * .74 / (l * l); float a = 1. - .85 * clamp(o, 0., 1.); a *= mix(.62, 1., smoothstep(0., .30, vW.y)); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a; }
`;

// ------------------------------------------------------------------ the model
const SYMBOLS = ["x", "heart", "star", "load", "dizzy", "money"] as const;
type Shape = "ball" | "open" | "point" | "thumb";

class Figurine {
  canvas = document.createElement("canvas");
  lost = false;
  /** a graphics chip that refuses one of the materials: better the marker's drawing than a hole */
  broken = "";
  private gl: T.WebGLRenderer;
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera();
  private root = new T.Group();
  private body = new T.Group();
  private neck = new T.Group();
  private skull = new T.Group();
  private antenna = new T.Group();
  private uHead = { value: V(0, HY, 0) };
  private u = { uMouth: { value: new T.Vector4(0.12, 0.06, 0, 0) }, uMouthAt: { value: new T.Vector2(0, -0.42) }, uBlush: { value: 0.5 }, uEdge: { value: 0.245 } };
  private eyes: { ball: T.Mesh; crease: Hose; seam: T.Mesh; upper: T.Group; lower: T.Group; brow: T.Mesh; tear: T.Mesh }[] = [];
  private arms: { sleeve: Hose; cuff: Hose; hand: T.Group; shapes: Record<Shape, T.Object3D> }[] = [];
  private legs: { leg: Hose; mesh: T.Mesh; shoe: T.Group }[] = [];
  private strings: { hose: Hose; tip: T.Mesh }[] = [];
  private looks: Record<string, T.Material> = {};
  private props: Record<string, T.Group> = {};
  private chest: T.Mesh;
  private sweat: T.Mesh;
  private vein: T.Group;
  private flagGeo: T.BufferGeometry;
  private board = { text: "\u0000", mat: new T.MeshStandardMaterial({ roughness: 0.8 }), group: new T.Group() };
  private key: T.DirectionalLight;

  constructor() {
    this.canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const gl = (this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" }));
    gl.debug.onShaderError = (g, prog, v, f) => { this.broken = [g.getProgramInfoLog(prog), g.getShaderInfoLog(v), g.getShaderInfoLog(f)].join(" ").slice(0, 600); };
    gl.setClearColor(0, 0); gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.02; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    this.scene.environment = this.sky(); this.scene.environmentIntensity = 0.82;
    const key = (this.key = new T.DirectionalLight("#FFF1DE", 2.7)); key.position.set(-3.1, 5.2, 4.3); key.target.position.set(0, 1.2, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0012; key.shadow.normalBias = 0.022; Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.9, bottom: -2.4, near: 1, far: 12 });
    const rim = new T.DirectionalLight("#CFE2FF", 1.5); rim.position.set(3.6, 3.2, -3.2);
    this.scene.add(key, key.target, rim, this.root);

    const wool = relief(128, stitch, 9), pile = relief(256, (x, y) => { let h = 0.5; for (const [f, a] of [[24, 0.2], [61, 0.24], [118, 0.16]]) h += a * noise(x * f, y * f, f); return clamp(h); }, 2.1);
    const std = (o: T.MeshPhysicalMaterialParameters) => this.shaded(new T.MeshPhysicalMaterial(o)), cloth = (color: string, m: object, sheen = 0.55, n = 1) => std({ color, roughness: 0.95, sheen, sheenRoughness: 0.55, sheenColor: new T.Color("#85858C"), normalScale: new T.Vector2(n, n), ...m });
    const M = {
      skin: std({ color: "#8F5CF2", roughness: 0.37, clearcoat: 0.28, clearcoatRoughness: 0.32 }),
      knit: cloth("#31343D", again(wool, 74, 20), 0.5, 1.15), rib: cloth("#31343D", again(wool, 92, 9), 0.5, 1.2), fleece: cloth("#30343D", again(pile, 4, 3), 0.5, 0.8), band: cloth("#282B33", again(wool, 84, 7), 0.4, 1), bandS: cloth("#282B33", again(wool, 24, 5), 0.4, 1), sleeve: cloth("#30343D", again(pile, 2, 2), 0.5, 0.8), jean: cloth("#565D6B", again(pile, 2, 1), 0.3, 0.5),
      white: std({ color: "#F1ECE2", roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.5 }), sole: std({ color: "#FF6E1C", roughness: 0.55 }), orange: std({ color: "#FF6412", roughness: 0.8 }), paper: std({ color: "#FFFFFF", roughness: 0.75 }), cord: std({ color: "#EFE8DA", roughness: 0.9 }), metal: std({ color: "#C6CAD2", roughness: 0.26, metalness: 1 }), bulb: std({ color: "#FFB21E", roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.1, emissive: new T.Color("#FF9A00"), emissiveIntensity: 0.25 }), brow: std({ color: "#1B1130", roughness: 0.8 }),
      water: std({ color: "#A8E4FA", roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.86 }), red: std({ color: "#E8402F", roughness: 0.35, clearcoat: 0.4 }), wood: std({ color: "#D9A768", roughness: 0.6 }), dark: std({ color: "#3C4356", roughness: 0.45, metalness: 0.3 }), gold: std({ color: "#FFC23D", roughness: 0.3, clearcoat: 0.5 }),
    };
    const add = (to: T.Object3D, g: T.BufferGeometry, m: T.Material, cast = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; to.add(o); return o; };
    this.root.add(this.body); this.body.position.y = 0.18; this.body.add(this.neck); this.neck.position.y = 0.92 - 0.18; this.neck.add(this.skull); this.skull.position.y = HY - 0.92;

    // ---- head, its two sockets, ears
    const vinyl = M.skin.clone(); this.shaded(vinyl, true);
    add(this.skull, sheet(150, 104, (u, v) => {
      const a = TAU * u, s = Math.sin(Math.PI * v), d = [-Math.sin(a) * s, Math.cos(Math.PI * v), -Math.cos(a) * s], k = Math.pow(Math.pow(Math.abs(d[0] / RX), N) + Math.pow(Math.abs(d[1] / RY), N) + Math.pow(Math.abs(d[2] / RZ), N), -1 / N), y = d[1] * k, w = 1 - (0.055 * y) / RY; let x = d[0] * k * w, z = d[2] * k * w;
      if (z > 0) for (const q of [-1, 1]) { const e = Math.hypot((x - q * 0.22) / 0.25, (y + 0.03) / 0.25); z -= 0.04 * Math.exp(-(e ** 4)); }
      return [x, y, z];
    }), vinyl);
    for (const s of [-1, 1]) { const e = add(this.skull, new T.SphereGeometry(1, 32, 24), M.skin); e.position.set(s * 0.965, -0.1, -0.02); e.scale.set(0.085, 0.155, 0.115); }

    // ---- eyes: white balls, a printed pupil, two thick lids
    const white = (draw?: (c: Ctx) => void) => this.shaded(new T.MeshPhysicalMaterial({ map: picture(256, 256, (c) => { c.fillStyle = "#FBF8F2"; c.fillRect(0, 0, 256, 256); c.translate(128, 128); draw?.(c); }), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04 }));
    const dot = (r: number) => (c: Ctx) => { c.fillStyle = "#0D0A12"; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
    const pen = (c: Ctx, w = 24) => { c.strokeStyle = "#0D0A12"; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); };
    this.looks = { open: white(dot(55)), wide: white(dot(31)), x: white((c) => { pen(c, 26); c.moveTo(-48, -48); c.lineTo(48, 48); c.moveTo(48, -48); c.lineTo(-48, 48); c.stroke(); }), dizzy: white((c) => { pen(c, 13); for (let i = 0; i < 60; i++) { const q = i * 0.27, r = 4 + i * 1.35; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.stroke(); }),
      heart: white((c) => { c.fillStyle = "#FF3B4E"; c.beginPath(); c.moveTo(0, 74); c.bezierCurveTo(-120, -4, -72, -96, 0, -36); c.bezierCurveTo(72, -96, 120, -4, 0, 74); c.fill(); }), star: white((c) => { c.fillStyle = "#FFB51F"; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 36 : 82, q = (i * Math.PI) / 5 - Math.PI / 2; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.fill(); }), money: white((c) => { face(c, `700 170px "Caveat", cursive`); c.fillStyle = "#1D8A4B"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("$", 0, 6); }) };
    for (let i = 0; i < 4; i++) this.looks[`load${i}`] = white((c) => { for (let k = 0; k < 3; k++) { c.fillStyle = k === i ? "#0D0A12" : "#C9C3CE"; c.beginPath(); c.arc(-50 + k * 50, 0, 20, 0, 7); c.fill(); } });
    // (the picture is laid on the ball from the front, as a printer would)
    const ball = sheet(48, 32, (u, v) => { const a = TAU * u, s = Math.sin(Math.PI * v); return [-Math.sin(a) * s * ER, Math.cos(Math.PI * v) * ER, -Math.cos(a) * s * ER]; }); { const p = ball.getAttribute("position"), uv = ball.getAttribute("uv"); for (let i = 0; i < p.count; i++) { const back = p.getZ(i) < 0; uv.setXY(i, back ? 0.02 : p.getX(i) / ER / 2 + 0.5, back ? 0.02 : p.getY(i) / ER / 2 + 0.5); } }
    // (a thick half shell: outside, its rim, inside)
    const lid = (() => { const R = ER * 1.045, E = 0.026, prof: [number, number][] = []; for (let i = 0; i <= 14; i++) { const q = (Math.PI / 2) * (i / 14); prof.push([(R + E) * Math.sin(q), (R + E) * Math.cos(q)]); } for (let i = 1; i <= 6; i++) { const q = (Math.PI * i) / 6; prof.push([R + E / 2 + (E / 2) * Math.cos(q), -(E / 2) * Math.sin(q)]); } prof.push([R, 0.05]); return sheet(56, prof.length - 1, (u, v) => { const [r, y] = prof[Math.round(v * (prof.length - 1))], a = TAU * u; return [-Math.sin(a) * r, y, -Math.cos(a) * r]; }); })();
    const drop = sheet(20, 14, (u, v) => { const r = 0.052 * Math.sin(Math.PI * v) * (0.35 + 0.65 * v), a = TAU * u; return [-Math.sin(a) * r, 0.08 - 0.15 * v, -Math.cos(a) * r]; });
    for (const s of [-1, 1]) {
      const g = new T.Group(); g.position.set(s * EYE.x, EYE.y, EYE.z); this.skull.add(g); const b = add(g, ball, this.looks.open, false), upper = new T.Group(), lower = new T.Group(); g.add(upper, lower); add(upper, lid, M.skin); add(lower, lid, M.skin, false); const crease = new Hose(18, 10, (q) => 0.02 * Math.pow(Math.sin(Math.PI * (q * 0.84 + 0.08)), 0.4)), seam = add(g, crease.geo, M.brow, false);
      const brow = add(this.skull, new Hose(14, 10, (t) => 0.021 * Math.pow(Math.sin(Math.PI * (t * 0.86 + 0.07)), 0.5)).geo, M.brow, false); const tear = add(this.skull, drop, M.water, false); tear.visible = false; this.eyes.push({ ball: b, crease, seam, upper, lower, brow, tear });
    }
    this.browHose = [0, 1].map(() => new Hose(14, 10, (t) => 0.021 * Math.pow(Math.sin(Math.PI * (t * 0.86 + 0.07)), 0.5))); this.eyes.forEach((e, i) => { e.brow.geometry = this.browHose[i].geo; });
    this.sweat = add(this.skull, drop, M.water, false); this.sweat.scale.setScalar(1.5);
    this.vein = new T.Group(); this.vein.position.set(0.86, 0.72, 0.5); this.skull.add(this.vein); for (let i = 0; i < 4; i++) { const m = add(this.vein, hose(0.022, bez(V(0.035, 0.14, 0), V(0.035, 0.06, 0), V(0.06, 0.035, 0), V(0.14, 0.035, 0)), 14, 10), M.red, false); m.rotation.z = (i * Math.PI) / 2; }

    // ---- the beanie: a thick ribbed cuff, a crown that slouches a little, a woven label, his antenna
    const CH = 0.29, CT = 0.085, hat = new T.Group(); this.skull.add(hat);
    const cuffAt = (a: number, off: number, y: number) => { const z0 = edge(-Math.cos(a)), [rx, rz] = halfAt(z0 + 0.06), x = -Math.sin(a) * rx, z = -Math.cos(a) * rz, r = Math.hypot(x, z), k = (r + 0.03 + off) / r; return V(x * k, z0 + y, z * k); };
    add(hat, sheet(552, 30, (u, v) => { const a = TAU * u, [cx, cy] = boxy(-TAU * v, 3.2), o = CT * 0.5 * (1 + clamp(cx, -1, 1)) + 0.008 * Math.cos(a * 92) * Math.max(0, cx) + 0.012 * noise(Math.sin(a) * 2, Math.cos(a) * 2, 4), p = cuffAt(a, o, CH * 0.5 * (1 + clamp(cy, -1, 1))); p.y += 0.01 * noise(p.x * 3, p.z * 3, 1); return p; }), M.rib);
    add(hat, sheet(220, 70, (u, q) => { const v = 1 - q, a = TAU * u, z0 = edge(-Math.cos(a)) + CH * 0.72, [rx, rz] = halfAt(0.33), t = (v * Math.PI) / 2, k = Math.pow(Math.max(0, Math.cos(t)), 0.56) * 1.02, h = 0.76 * Math.pow(Math.sin(t), 0.95), x = -Math.sin(a), z = -Math.cos(a), f = 0.03 * noise(x * 1.9 + 7, z * 1.9, v * 2.6) * Math.sin(Math.PI * Math.min(1, v * 1.15)) - 0.034 * Math.exp(-(((v - 0.55) / 0.09) ** 2)) * Math.max(0, -z * 0.4 + x * 0.9); return [x * rx * k * (1 + 1.6 * f) + 0.06 * v, z0 + h - (edge(z) - 0.245) * v + 0.8 * f, z * rz * k * (1 + 1.6 * f) - 0.05 * v]; }), M.knit);
    const patch = (w: number, h: number, off: number, mat: T.Material, tri = false) => add(hat, sheet(16, 10, (u, v) => { const a = Math.PI + 0.42 + (u - 0.5) * w * (tri ? v : 1), e = 1 - Math.pow(Math.max(Math.abs(2 * u - 1), Math.abs(2 * v - 1)), 8); return cuffAt(a, CT + off * (tri ? 1 : 0.35 + 0.65 * e), CH * 0.5 + (0.5 - v) * h); }, false), mat, false);
    patch(0.31, 0.17, 0.024, M.orange); patch(0.115, 0.078, 0.034, M.paper, true);
    hat.add(this.antenna); this.antenna.position.set(0.06, 1.18, -0.05); add(this.antenna, hose(0.016, (t) => V(0.02 * t * t, 0.34 * t, 0), 8, 10), M.metal); const bulb = add(this.antenna, new T.SphereGeometry(0.078, 28, 20), M.bulb); bulb.position.y = 0.39; bulb.position.x = 0.022; const foot = add(this.antenna, new T.CylinderGeometry(0.036, 0.045, 0.07, 20), M.metal); foot.position.y = 0.035;

    // ---- the hoodie (heights from the floor, its group stands at 0.18)
    const torso = new T.Group(); torso.position.y = -0.18; this.body.add(torso); this.torso = torso;
    const prof: [number, number][] = [[0.24, 0.4], [0.3, 0.435], [0.42, 0.485], [0.55, 0.47], [0.7, 0.42], [0.84, 0.36], [0.94, 0.29], [1.04, 0.2]], wide = (y: number) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < y) i++; const [a, p] = prof[i], [b, q] = prof[i + 1]; return lerp(p, q, clamp((y - a) / (b - a))); };
    const pocket = (x: number, y: number) => { if (y < 0.3 || y > 0.56) return 0; const w = y < 0.42 ? 0.27 : 0.27 - 0.11 * Math.pow((y - 0.42) / 0.14, 1.3); return clamp(Math.min(w - Math.abs(x), y - 0.3, 0.56 - y) / 0.014); };
    add(torso, sheet(200, 120, (u, q) => { const v = 1 - q, a = TAU * u, y = 0.24 + 0.8 * v, w = wide(y), x = -Math.sin(a) * w, z = -Math.cos(a) * w * 0.84, f = 0.022 * noise(x * 6 + 3, z * 6, y * 3.6) + 0.03 * noise(x * 2.6, z * 2.6 + 8, y * 8) + 0.012 * Math.sin(y * 34 + 3 * noise(x * 3, z * 3, y)) * Math.exp(-(((y - 0.33) / 0.09) ** 2)), k = 1 + f / w; return [x * k, y, z * k + (z > 0 ? 0.03 * pocket(x, y) : 0)]; }), M.fleece);
    add(torso, sheet(360, 14, (u, v) => { const a = TAU * u, t = -TAU * v, r = 0.418 + 0.024 * Math.cos(t) + 0.006 * Math.cos(a * 60) * Math.max(0, Math.cos(t)); return [-Math.sin(a) * r, 0.225 + 0.056 * Math.sin(t), -Math.cos(a) * r * 0.84]; }), M.band);
    add(torso, sheet(130, 34, (u, v) => { const a = TAU * u, cz = -Math.cos(a), back = 0.5 - 0.5 * cz, t = -TAU * v, th = 0.085 + 0.075 * back, r = (0.3 + 0.14 * back + th * Math.cos(t) * 1.15) * (1 + 0.1 * noise(Math.sin(a) * 2.6, Math.cos(a) * 2.6 + 4, 3 * Math.abs(v - 0.5))); return [-Math.sin(a) * r * 1.12, 0.955 + 0.02 * back + th * 0.85 * Math.sin(t) - 0.09 * Math.pow(Math.max(0, cz), 3), cz * r * 0.92]; }), M.fleece);
    this.front = (x, y, off) => { const w = wide(y); return V(x, y, w * 0.84 * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) + off); };
    this.chest = add(torso, sheet(10, 10, (u, v) => this.front((u - 0.5) * 0.18 * v, 0.785 - 0.155 * v, 0.02), false), M.orange, false);
    for (const _ of [-1, 1]) { const h = new Hose(12, 10, () => 0.0145); add(torso, h.geo, M.cord, false); const tip = add(torso, new T.CylinderGeometry(0.016, 0.016, 0.055, 12), M.metal, false); this.strings.push({ hose: h, tip }); }

    // ---- arms and mittens
    const thumbGeo = new T.CapsuleGeometry(0.043, 0.07, 8, 16), mitt = (w: number, h: number, d: number) => sheet(36, 24, (u, v) => { const a = TAU * u, s = Math.pow(Math.sin(Math.PI * v), 0.86); return [-Math.sin(a) * s * w, Math.cos(Math.PI * v) * h, -Math.cos(a) * s * d]; });
    const ballGeo = mitt(0.118, 0.122, 0.112), openGeo = mitt(0.112, 0.165, 0.078), fingerGeo = new T.CapsuleGeometry(0.047, 0.17, 8, 18);
    for (const s of [-1, 1]) {
      const hand = new T.Group(); torso.add(hand); const shapes = {} as Record<Shape, T.Object3D>, thumb = (g: T.Group, x: number, y: number, z: number, r: number) => { const m = add(g, thumbGeo, M.skin); m.position.set(-s * x, y, z); m.rotation.z = s * r; };
      for (const k of ["ball", "open", "point", "thumb"] as const) { const g = new T.Group(); hand.add(g); shapes[k] = g; const palm = add(g, k === "open" ? openGeo : ballGeo, M.skin); if (k === "open") { palm.position.y = 0.05; thumb(g, 0.115, 0.03, 0.02, 0.75); } else if (k === "thumb") thumb(g, 0.0, 0.15, 0.01, 0.04); else thumb(g, 0.07, 0.03, 0.075, 0.5); if (k === "point") { const f = add(g, fingerGeo, M.skin); f.position.set(0, 0.17, 0.01); } }
      const sleeve = new Hose(34, 30, (t) => 0.128 - 0.024 * t + 0.012 * Math.sin(t * 38) * t * t, 0.026), cuff = new Hose(7, 40, (t) => 0.094 + 0.014 * Math.sin(Math.PI * t)); add(torso, sleeve.geo, M.sleeve); add(torso, cuff.geo, M.bandS); this.arms.push({ sleeve, cuff, hand, shapes });
    }
    // ---- trousers and sneakers
    const plan = (a: number, k: number) => { const [x, z] = boxy(a, 2.6); return [0.17 * x * k * (1 + 0.1 * Math.max(0, z)), 0.29 * z * k]; };
    const soleGeo = sheet(64, 24, (u, v) => { const a = -TAU * u, [c, y] = boxy(-TAU * v, 4), [x, z] = plan(a, 0.52 + 0.5 * clamp(c, -1, 1)); return [x, 0.047 + 0.047 * clamp(y, -1, 1) + 0.022 * Math.max(0, z / 0.29 - 0.6), z]; });
    const topGeo = sheet(64, 26, (u, q) => { const v = 1 - q, a = -TAU * u, [x, z] = plan(a, 0.96 * Math.pow(Math.max(0, Math.cos((v * Math.PI) / 2)), 0.42)); return [x, 0.075 + (0.15 + 0.085 * (0.5 - 0.5 * Math.tanh((z / 0.29 - 0.05) * 4))) * Math.pow(Math.sin((v * Math.PI) / 2), 0.9), z]; });
    const lineGeo = sheet(64, 10, (u, v) => { const a = -TAU * u, t = -TAU * v, [x, z] = plan(a, 0.985 + 0.06 * 0.27 * Math.cos(t)); return [x, 0.094 + 0.014 * Math.sin(t), z]; });
    for (const s of [-1, 1]) { const leg = new Hose(10, 26, (t) => 0.172 - 0.014 * t, 0.018), mesh = add(this.root, leg.geo, M.jean), shoe = new T.Group(); this.root.add(shoe); const inner = new T.Group(); inner.position.z = 0.1; inner.rotation.y = s * 0.12; shoe.add(inner); add(inner, soleGeo, M.sole); add(inner, topGeo, M.white); add(inner, lineGeo, M.white); for (let i = 0; i < 3; i++) { const z = 0.05 - 0.055 * i, y = 0.19 + 0.022 * i; add(inner, hose(0.012, bez(V(-0.085, y - 0.028, z), V(-0.04, y + 0.024, z + 0.012), V(0.04, y + 0.024, z - 0.012), V(0.085, y - 0.028, z)), 12, 8), M.cord, false); } this.legs.push({ leg, mesh, shoe }); }

    // ---- what he holds
    const P = (n: string) => { const g = new T.Group(); g.visible = false; torso.add(g); this.props[n] = g; return g; }, rod = (g: T.Object3D, r: number, y0: number, y1: number, m: T.Material) => { const o = add(g, new T.CylinderGeometry(r, r, y1 - y0, 18), m); o.position.y = (y0 + y1) / 2; return o; }, slab = (g: T.Object3D, w: number, h: number, d: number, m: T.Material | T.Material[]) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; };
    { const g = P("beer"), b = add(g, new T.CylinderGeometry(0.13, 0.12, 0.32, 28), std({ color: "#F5A623", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })); b.position.y = 0.16; const h = add(g, new T.TorusGeometry(0.095, 0.024, 12, 28), M.white); h.position.set(0.16, 0.16, 0); for (const [x, y, z, r] of [[-0.06, 0.335, 0.03, 0.082], [0.05, 0.345, 0.04, 0.09], [0.0, 0.36, -0.04, 0.09], [0.07, 0.33, -0.05, 0.07], [-0.07, 0.33, -0.05, 0.07], [0, 0.33, 0.08, 0.07]]) { const f = add(g, new T.SphereGeometry(r, 18, 14), M.white); f.position.set(x, y, z); } }
    { const g = P("spoon"); rod(g, 0.02, -0.06, 0.3, M.wood); const b = add(g, new T.SphereGeometry(1, 24, 18), M.wood); b.scale.set(0.095, 0.125, 0.04); b.position.y = 0.4; }
    { const g = P("mic"); rod(g, 0.052, -0.17, 0.12, M.dark); add(g, new T.SphereGeometry(0.115, 26, 20), std({ color: "#D5DAE4", roughness: 0.35, metalness: 0.8, ...again(wool, 26, 18) })).position.y = 0.2; }
    { const g = P("peg"); for (const s of [-1, 1]) { const o = slab(g, 0.075, 0.33, 0.05, M.wood); o.position.x = s * 0.055; o.rotation.z = s * 0.1; } const r = add(g, new T.TorusGeometry(0.05, 0.012, 10, 22), M.metal); r.position.y = 0.02; }
    { const g = P("flag"); rod(g, 0.024, -0.2, 0.74, M.metal); this.flagGeo = sheet(18, 8, (u, v) => [0.02 + 0.54 * u, 0.72 - 0.34 * v, 0], false); const m = M.orange.clone(); m.side = T.DoubleSide; add(g, this.flagGeo, this.shaded(m)); }
    { const g = P("sign"); rod(g, 0.034, -0.24, 0.62, M.wood); g.add(this.board.group); this.board.group.position.set(0, 0.78, 0.05); }
    { const g = P("map"), paper = picture(512, 300, (c) => { c.fillStyle = "#F4EAD2"; c.fillRect(0, 0, 512, 300); c.strokeStyle = "#B9A878"; c.lineWidth = 3; for (let i = 0; i < 9; i++) { c.beginPath(); for (let k = 0; k <= 60; k++) { const q = (k / 60) * TAU, r = 18 + i * 21 + 12 * noise(Math.cos(q) * 1.6 + i * 0.3, Math.sin(q) * 1.6, i * 0.4); c.lineTo(170 + Math.cos(q) * r * 1.6, 160 + Math.sin(q) * r); } c.stroke(); } c.fillStyle = "#8CC6DC"; c.beginPath(); c.ellipse(420, 90, 62, 34, 0.4, 0, 7); c.fill(); c.strokeStyle = "#FF5A0A"; c.lineWidth = 11; c.lineCap = "round"; c.setLineDash([24, 17]); c.beginPath(); c.moveTo(50, 250); c.bezierCurveTo(180, 60, 280, 280, 460, 60); c.stroke(); }), m = std({ map: paper, roughness: 0.85, side: T.DoubleSide }); add(g, sheet(24, 8, (u, v) => { const f = (u * 4) % 2, z = 0.055 * (f < 1 ? f : 2 - f); return [(u - 0.5) * 1.04, 0.32 - 0.62 * v, z]; }, false), m); }
    { const g = P("bag"), label = picture(512, 256, () => {}); this.sack = () => { this.sack = undefined; const c = (label.image as HTMLCanvasElement).getContext("2d")!; label.needsUpdate = true; c.fillStyle = "#EBD2A2"; c.fillRect(0, 0, 512, 256); face(c, `700 92px "Caveat", cursive`); c.fillStyle = "#3A2A18"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("semoule", 256, 128); }; const sack = std({ map: label, roughness: 0.9, normalMap: again(pile, 3, 3).normalMap }), shape = (u: number, v: number): [number, number, number] => { const a = TAU * u, r = v < 0.16 ? 0.17 + 0.06 * (1 - v / 0.16) : 0.17 + 0.24 * Math.pow(Math.sin(Math.min(1, (v - 0.16) / 0.62) * (Math.PI / 2)), 0.7) - 0.3 * Math.pow(Math.max(0, (v - 0.82) / 0.18), 2), k = 1 + 0.06 * noise(Math.sin(a) * 3, Math.cos(a) * 3, v * 5); return [-Math.sin(a) * r * k, 0.42 - 0.78 * v, -Math.cos(a) * r * k * 0.8]; }, geo = sheet(56, 34, shape), p = geo.getAttribute("position"), uv = geo.getAttribute("uv"); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) > 0 ? clamp(p.getX(i) / 0.76 + 0.5) : 0.01, clamp((p.getY(i) + 0.27) / 0.44)); add(g, geo, sack); add(g, new T.TorusGeometry(0.165, 0.026, 12, 32), M.orange).rotation.x = Math.PI / 2; g.children[1].position.y = 0.3; g.children[1].scale.z = 1; }
  }
  private browHose: Hose[] = [];
  /** the word on the sack, written the first time he takes it out (his handwriting is loaded by then) */
  private sack?: () => void;
  private torso!: T.Group;
  private front!: (x: number, y: number, off: number) => T.Vector3;

  /** the light around him: a bright soft sky, two windows, a warm ground */
  private sky(): T.Texture {
    const s = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(20, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 d; void main() { float y = normalize(d).y; vec3 c = mix(vec3(.20, .19, .15), vec3(.62, .70, .78), smoothstep(-.12, .10, y)); c = mix(c, vec3(.62, .82, 1.12), smoothstep(.1, .9, y)); gl_FragColor = vec4(c, 1.); }" })); s.add(dome);
    const pane = (x: number, y: number, z: number, w: number, h: number, k: number, col: string) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    pane(-7, 7, 7, 6, 6, 7, "#FFF6E8"); pane(9, 5, 3, 3, 8, 3.4, "#DCEBFF"); pane(0, 3, 12, 9, 2.4, 0.9, "#FFFFFF");
    const g = new T.PMREMGenerator(this.gl), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
  }
  private shaded<M extends T.MeshStandardMaterial>(m: M, head = false): M {
    const u = this.u, uHead = this.uHead;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, head ? u : { uHead });
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vO; varying vec3 vW; varying vec3 vWN;`).replace("#include <begin_vertex>", `#include <begin_vertex>\nvO = position; vW = (modelMatrix * vec4(position, 1.)).xyz; vWN = mat3(modelMatrix) * normal;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${head ? HEAD_PARS : "uniform vec3 uHead; varying vec3 vW; varying vec3 vWN;"}`).replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${head ? HEAD_AO : BODY_AO}`);
      if (head) s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n${HEAD_COLOR}`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${HEAD_NORMAL}`);
    };
    m.customProgramCacheKey = () => (head ? "head" : "body"); return m;
  }

  private pose(p: Pose, t: number, look: Look) {
    // the whole of him, then his body on his hips, then his head on his neck
    const L = clamp(Math.abs(p.lie) / 1.5), turn = p.turn ?? 0;
    this.root.position.set(p.x / 100 - Math.sign(p.lie) * 0.4 * L, 0.92 * L, 0); this.root.rotation.set(0, turn, -p.lie, "ZYX");
    this.body.position.y = 0.18 - p.y / 100; this.body.rotation.set(0, p.yaw * 0.22, -p.rot); this.body.scale.set(p.sx, p.sy, p.sx);
    this.neck.position.set(p.hx / 100, 0.92 - 0.18 - p.hy / 100, 0); this.neck.rotation.z = -p.nod; this.neck.scale.set(2 - p.hs, p.hs, 2 - p.hs);
    this.skull.rotation.set(-p.pitch * 0.9 + 0.05, p.yaw * 0.95 - turn * 0.95, 0, "YXZ"); this.antenna.rotation.z = -p.ant * 1.15;

    // ---- face
    const m = this.u.uMouth.value, open = p.mo * 0.27, grin = clamp((p.mc - 0.2) / 0.4); m.set(Math.max(0.045, p.mw * (open > 0.03 ? lerp(0.4, 0.74, grin) : 0.6)), p.mc * p.mw * 0.42, open > 0.03 ? open : 0, grin);
    this.u.uMouthAt.value.set(p.mx * 0.62 + p.lx * 0.015, -0.415 + 0.012 * grin); this.u.uBlush.value = 0.3 + 0.7 * p.blush;
    const eye = p.eye, plain = eye === "open" || eye === "tear" || eye === "wide", shut = eye === "wide" ? clamp(p.lid) : clamp(Math.max(0, 0.3 - p.brow * Math.max(0, p.browY) * 1.7) + clamp(p.lid) * 0.72);
    let up = shut < 0.3 ? lerp(0.98, 0.36, shut / 0.3) : shut < 0.66 ? lerp(0.36, 0.0, (shut - 0.3) / 0.36) : lerp(0, -0.66, (shut - 0.66) / 0.34), low = 0.68 - 0.4 * p.cheek;
    if (eye === "happy") { up = 0.32; low = -0.33; } else if (eye === "closed") { up = -0.42; low = 0.4; } else if (!plain) { up = 0.86; low = 0.8; } else if (eye === "wide") low = 0.85;
    for (const [i, s] of [-1, 1].entries()) {
      const e = this.eyes[i], tilt = plain || eye === "closed" ? p.tilt * 0.62 * s : 0;
      e.upper.rotation.set(-up, 0, tilt, "ZYX"); e.lower.rotation.set(Math.PI + low, 0, eye === "tear" ? -0.12 * s : 0, "ZYX");
      e.ball.material = (this.looks[eye === "load" ? `load${Math.floor(t * 3) % 4}` : (SYMBOLS as readonly string[]).includes(eye) ? eye : eye === "wide" ? "wide" : "open"]) ?? this.looks.open;
      if (plain) e.ball.rotation.set(-p.ly * -0.55 + 0.04, p.lx * 0.6 - s * 0.05, 0, "YXZ"); else if (eye === "heart") { e.ball.rotation.set(0, 0, 0); } else e.ball.rotation.set(0, 0, eye === "dizzy" ? -t * 4 * s : 0);
      // shut: the line of his lashes, up when he laughs, down when he sleeps
      const shutNow = eye === "happy" || eye === "closed" || (plain && shut > 0.86), R = ER * 1.045 + 0.027; e.seam.visible = shutNow;
      if (shutNow) { const arc = eye === "happy" ? 0.15 : -0.085, y0 = eye === "happy" ? -0.045 : -0.02, turnBy = tilt * 0.6; e.crease.along((q) => { const d = q * 2 - 1, x = 0.17 * d, y = y0 + arc * (1 - d * d) + x * Math.sin(turnBy); return V(x, y, Math.sqrt(Math.max(0, R * R - x * x - y * y))); }); }
      // brows: on the forehead, and over the beanie's edge when he raises them high
      const show = p.brow > 0.05 && eye !== "happy"; e.brow.visible = show;
      if (show) { const y0 = 0.222 + p.browY * 0.42 + (s > 0 ? p.browSkew : -p.browSkew * 0.4) * 0.42, a = p.browTilt * 0.8 * s, w = 0.115 * lerp(0.6, 1, clamp(p.brow)); this.browHose[i].along((q) => { const d = q * 2 - 1, x = s * 0.235 + w * d * Math.cos(a), y = y0 + w * d * Math.sin(a) - 0.028 * d * d, over = smooth(edge(0.85) - 0.05, edge(0.85) + 0.03, y); return V(x, y, onHead(x, y) + 0.012 + over * 0.135); }); }
      const f = (t * 0.95 + (s > 0 ? 0.45 : 0)) % 1; e.tear.visible = eye === "tear"; e.tear.position.set(s * 0.3, -0.24 - f * 0.34, onHead(0.3, -0.24 - f * 0.34) + 0.03); e.tear.scale.setScalar(1.15 * clamp((1 - f) * 4) * clamp(f * 8));
    }
    { const f = (t * 0.55) % 1; this.sweat.visible = p.sweat > 0.02; this.sweat.position.set(0.74, 0.12 - f * 0.28, 0.5); this.sweat.scale.setScalar(1.5 * p.sweat * clamp((1 - f) * 4)); this.vein.visible = p.vein > 0.02; this.vein.scale.setScalar(1.25 * p.vein * (1 + 0.08 * Math.sin(t * 14))); }

    // ---- arms: the drawing says where the hands are on the picture, the body says how far in front
    const held = p.prop !== "none";
    for (const [i, s] of [-1, 1].entries()) {
      const h = s < 0 ? p.l : p.r, kind = s < 0 ? p.lh : p.rh, x = h[0] / 100, y = (FLOOR - h[1]) / 100, a = h[2], near = smooth(0.72, 1.02, y);
      const rx = lerp(0.62, 1.2, near), rz = lerp(0.56, 1.03, near), z = s > 0 && p.prop === "sign" ? 0.9 : Math.max(0.12, rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))), at = V(x, y, z);
      const A = this.arms[i], dir = V(Math.sin(a), Math.cos(a), 0), wrist = at.clone().addScaledVector(dir, -0.1), S = V(s * 0.31, 0.8, 0.02), dx = wrist.x - S.x, dy = wrist.y - S.y, d = Math.hypot(dx, dy) || 1, slack = Math.max(0, 0.46 - d) * 0.5 + 0.08, out = dx * s > 0 ? 1 : -1;
      const elbow = V((S.x + wrist.x) / 2 + (dy / d) * slack * s * out, (S.y + wrist.y) / 2 - 0.05 - Math.abs(dx / d) * slack, z * 0.36), face_ = near * smooth(0.85, 0.35, Math.abs(x));
      // (a hand on his own face: the elbow goes out to the side and forward, not through his chest)
      elbow.x = s * Math.max(s * elbow.x, 0.44 - 0.14 * near * (1 - face_)); elbow.lerp(V(s * 0.74, 0.86, 0.62), face_);
      const c = bez(S, S.clone().lerp(elbow, 0.7), wrist.clone().lerp(elbow, 0.62), wrist); A.sleeve.along(c); const e1 = c(1), e0 = c(0.93), back = e1.clone().sub(e0).normalize(); A.cuff.along((q) => e1.clone().addScaledVector(back, -0.045 + 0.085 * q));
      A.hand.position.copy(at); A.hand.rotation.set(near * 0.2, 0, -a); const shape: Shape = kind === "open" ? "open" : kind === "point" ? "point" : kind === "thumb" ? "thumb" : "ball"; for (const k in A.shapes) A.shapes[k as Shape].visible = k === shape;
      if (s > 0) for (const n in this.props) {
        const g = this.props[n]; g.visible = held && p.prop === n; if (!g.visible) continue; g.rotation.set(0, 0, 0); g.position.copy(at);
        if (n === "map") { g.position.set(0, y + 0.06, 0.78); g.rotation.set(-0.42, 0, -0.015 * Math.sin(t * 2)); } else if (n === "bag") { this.sack?.(); g.position.set(0, 0.5, 0.72); }
        else if (n === "peg") { g.position.set(x - 0.1, y + 0.17, z + 0.05); g.rotation.z = 1.32; } else if (n === "flag") { g.rotation.z = -a * 0.3; g.position.z += 0.06; } else if (n === "sign") { g.rotation.z = -a * 0.4 - 0.02 * Math.sin(t * 2.4); g.position.z += 0.02; } else { g.rotation.z = -a; g.position.z += n === "beer" ? 0.1 : 0.04; if (n === "beer") g.position.y -= 0.06; }
      }
    }
    if (p.prop === "flag") { const P = this.flagGeo.getAttribute("position") as T.BufferAttribute, uv = this.flagGeo.getAttribute("uv"); for (let i = 0; i < P.count; i++) { const u = (P.getX(i) - 0.02) / 0.54; P.setZ(i, 0.1 * u * Math.sin(u * 5.2 - t * 7)); P.setY(i, 0.72 - 0.34 * uv.getY(i) - 0.05 * u * u + 0.035 * u * Math.sin(u * 5.2 - t * 7 + 0.9)); } P.needsUpdate = true; shade(this.flagGeo); }
    if (p.prop === "sign") this.write(look.sign ?? "");
    this.strings.forEach((q, i) => { const s = i ? 1 : -1, w = p.tail * 0.06, A = this.front(s * 0.1, 0.9, 0.03), B = this.front(s * 0.118 + w * 0.3, 0.82, 0.03), C = this.front(s * 0.12 + w * 0.8, 0.73, 0.03), D = this.front(s * 0.122 + w * 1.3, 0.645, 0.026); q.hose.along(bez(A, B, C, D)); q.tip.position.copy(D).add(V(w * 0.2, -0.022, 0)); q.tip.rotation.z = w * 3; });

    // ---- legs
    this.legs.forEach((q, i) => {
      const s = i ? 1 : -1, f = i ? p.fr : p.fl, base = s * 0.25, dx = f[0] / 100 - base, w = clamp(Math.abs(turn) * 1.6), swing = dx * Math.sign(turn || 1) * w, x = (base + dx * (1 - w)) * 0.96, y = f[1] / 100;
      q.shoe.visible = q.mesh.visible = !look.bust; if (look.bust) return;
      q.shoe.position.set(x, Math.max(-0.06, y), swing); q.shoe.rotation.set(w * Math.abs(f[2]) * Math.sign(swing || 1) * 0.9, 0, -f[2] * (1 - w));
      const hip = V(s * 0.19 + p.rot * 0.25, 0.3 - p.y / 100, 0), ankle = V(x, y + 0.17, swing - 0.02); q.leg.along((t) => hip.clone().lerp(ankle, t).add(V(0, 0, 0.03 * Math.sin(Math.PI * t))));
    });
    this.root.updateMatrixWorld(true); this.skull.getWorldPosition(this.uHead.value);
  }
  /** the words on his sign, in the subtitles' letters */
  private write(text: string) {
    if (this.board.text === text) return; this.board.text = text; const [f, e] = text.split("|"), g = this.board.group; g.clear(); g.position.x = 0;
    const probe = document.createElement("canvas").getContext("2d")!; face(probe, `900 92px ${archivo(100)}`); const w = Math.max(270, probe.measureText(f ?? "").width + 90), h = e ? 240 : 200;
    this.board.mat.map?.dispose(); this.board.mat.map = picture(Math.ceil(w), h, (c) => { c.fillStyle = "#FBF4E4"; c.fillRect(0, 0, w, h); c.textAlign = "center"; c.textBaseline = "middle"; face(c, `900 92px ${archivo(100)}`); c.fillStyle = "#1F1712"; c.fillText(f ?? "", w / 2, e ? 88 : 104); if (e) { face(c, `800 50px ${archivo(100)}`); c.fillStyle = "#C2480A"; c.fillText(e, w / 2, 186); } }); this.board.mat.needsUpdate = true;
    const W = w / 310, H = h / 310; g.position.x = W * 0.3; const wood = new T.MeshStandardMaterial({ color: "#D9A768", roughness: 0.7 }), box = new T.Mesh(new T.BoxGeometry(W + 0.05, H + 0.05, 0.045), wood), page = new T.Mesh(new T.PlaneGeometry(W, H), this.board.mat); page.position.z = 0.024; box.castShadow = true; for (const o of [box, page]) { o.frustumCulled = false; o.receiveShadow = true; g.add(o); }
  }

  /** drawn for `k` pixels a unit; what part of the drawing the picture covers (the drawing's units), and its size in pixels */
  render(p: Pose, t: number, look: Look, k: number): { x: number; y: number, s: number; px: number } {
    const L = clamp(Math.abs(p.lie) / 1.5), s = 430 + 210 * L, x = -s / 2 + (look.sign && p.prop === "sign" ? 40 : 0), y = FLOOR + 32 - s + 40 * L, want = s * k * 1.35, px = [192, 256, 384, 512, 768, 1024, 1536].find((q) => q >= want) ?? 1536;
    if (this.canvas.width !== px) this.gl.setSize(px, px, false);
    // a long lens at the height of his chest: the drawing's own units on the plane he stands in
    const D = 10.5, cy = 2.05, n = 1, a = (v: number) => v / 100 / D, top = (FLOOR - y) / 100 - cy, C = this.cam; C.position.set(0, cy, D); C.projectionMatrix.makePerspective(a(x) * n, a(x + s) * n, (top / D) * n, ((top - s / 100) / D) * n, n, 40, C.coordinateSystem); C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
    this.pose(p, t, look); this.gl.render(this.scene, C); return { x, y, s, px };
  }
}

let one: Figurine | null = null, never = false;
/** The figurine drawn where the marker's drawing would be; false when this phone can't (the marker draws him then). */
export function drawFigurine(c: Ctx, p: Pose, t: number, look: Look): boolean {
  if (never || typeof document === "undefined") return false;
  try {
    if (!one || one.lost) one = new Figurine();
    const m = c.getTransform(), k = Math.hypot(m.a, m.b), r = one.render(p, t, look, Math.max(0.05, k)); if (one.broken) throw new Error(one.broken);
    c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    // his feet on something, and the air between him and the picture
    if (!look.bust && look.shadow !== 0 && !p.lie) { const h = clamp(1 - Math.max(0, -p.y) / 60), x = p.x + 5, g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, "rgba(8,6,14,0.5)"); g.addColorStop(0.55, "rgba(8,6,14,0.26)"); g.addColorStop(1, "rgba(8,6,14,0)"); c.save(); c.translate(x, FLOOR + 3); c.scale(74 * lerp(0.7, 1, h), 11 * lerp(0.7, 1, h)); c.globalAlpha *= lerp(0.35, 1, h); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); }
    c.shadowColor = "rgba(8,6,16,0.34)"; c.shadowBlur = 13 * k; c.shadowOffsetX = 2.5 * k; c.shadowOffsetY = 5 * k;
    c.drawImage(one.canvas, r.x, r.y, r.s, r.s); c.restore(); return true;
  } catch (e) { console.warn("figurine", e); never = true; one = null; return false; }
}
