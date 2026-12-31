// Small things in real 3D, made for one moment of a video: a toy camper driving across the table he is filming, a sandfly
// landing on skin, seen from very close, Eiffel towers stacked to measure a climb. Drawn on nothing, then laid on the picture
// (motion6.ts, motion7.ts). A frame depends on time alone.

import * as T from "three";
import { archivo, setFace as face } from "./faces";
import { biome as makeBiome, compass as makeCompass, type Biome, type Compass, type Scene8 } from "./toys8";
import { possum as makePossum, sacks as makeSacks, wrap as makeWrap, type Possum, type Sacks, type Scene9, type Wrap } from "./toys9";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); }, out = (x: number, p = 3) => 1 - Math.pow(1 - clamp(x), p);
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const rnd = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const k = document.createElement("canvas"); k.width = w; k.height = h; draw(k.getContext("2d")!); const x = new T.CanvasTexture(k); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; return x;
}
/** a side profile given thickness, its edges rounded */
function slab(p: [number, number][], depth: number, bevel: number, round = 0.06): T.BufferGeometry {
  const s = new T.Shape(), n = p.length;
  p.forEach((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = Math.hypot(a[0] - q[0], a[1] - q[1]), lb = Math.hypot(b[0] - q[0], b[1] - q[1]), r = Math.min(round, la / 2.1, lb / 2.1), p1 = [q[0] + ((a[0] - q[0]) / la) * r, q[1] + ((a[1] - q[1]) / la) * r], p2 = [q[0] + ((b[0] - q[0]) / lb) * r, q[1] + ((b[1] - q[1]) / lb) * r]; if (i) s.lineTo(p1[0], p1[1]); else s.moveTo(p1[0], p1[1]); s.quadraticCurveTo(q[0], q[1], p2[0], p2[1]); });
  s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 10 }); g.translate(0, 0, -(depth - 2 * bevel) / 2); return g;
}

export interface Van { t: number; /** 0..1 along its road */ go: number; from: string; to: string }
export interface Fly { t: number; /** it bites, it leaves, it itches: s */ bite: number; leave: number; itch: number }

/** towers stacked: when each one lands, how much of the last one, when the hut comes on top, 0..1 going away */
export interface Stack { t: number; marks: number[]; half: number; hut: number; out: number }

class Toys {
  canvas = document.createElement("canvas");
  lost = false;
  failed = "";
  private gl: T.WebGLRenderer;
  private cam = new T.PerspectiveCamera(69, 9 / 16, 0.05, 60);
  // the van
  private road = new T.Scene();
  private van = new T.Group();
  private wheels: T.Object3D[] = [];
  private flag: T.Mesh;
  private dashes: T.Mesh[] = [];
  private signs: { g: T.Group; mat: T.MeshStandardMaterial; text: string }[] = [];
  readonly way = new T.CatmullRomCurve3([V(-0.98, 0, -4.35), V(-0.35, 0, -4.05), V(0.5, 0, -3.6), V(0.35, 0, -3.05), V(-0.42, 0, -2.85), V(-0.5, 0, -2.5), V(0.1, 0, -2.3), V(0.56, 0, -2.42)], false, "catmullrom", 0.5);
  // the sandfly
  private macro = new T.Scene();
  private fly = new T.Group();
  private belly: T.Mesh;
  private bellyMat: T.MeshPhysicalMaterial;
  private head = new T.Group();
  private wings: T.Group[] = [];
  private legs: { mesh: T.Mesh; ring: T.Mesh; side: number; k: number }[] = [];
  private skin: T.Mesh;
  private rest: Float32Array;
  // the towers
  private pile = new T.Scene();
  private high: { g: T.Group; solid: T.InstancedMesh; ghost: T.InstancedMesh; mids: number[] }[] = [];
  private hut = new T.Group();
  private far = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);

  constructor() {
    this.canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const gl = (this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true })); gl.setClearColor(0, 0); gl.toneMapping = T.NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    gl.debug.onShaderError = (g, p, v, f) => { this.failed = [g.getProgramInfoLog(p), g.getShaderInfoLog(v), g.getShaderInfoLog(f)].join(" ").slice(0, 500); };
    const env = new T.Scene(), pane = (x: number, y: number, z: number, w: number, h: number, k: number, col = "#fff") => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    env.background = new T.Color("#5b6068"); pane(-7, 5, 1, 7, 5, 6, "#F2F8FF"); pane(6, 4, 5, 3, 8, 3, "#FFF2DE"); pane(0, 9, -4, 12, 3, 3.6); pane(0, -6, 0, 20, 20, 0.9, "#B9BCBE");
    const pm = new T.PMREMGenerator(gl); this.road.environment = this.macro.environment = pm.fromScene(env, 0.02).texture; pm.dispose(); this.road.environmentIntensity = 0.9; this.macro.environmentIntensity = 0.75;
    const add = (to: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, cast = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };
    const paint = (color: string, more: T.MeshPhysicalMaterialParameters = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12, ...more }), dull = (color: string, r = 0.85) => new T.MeshPhysicalMaterial({ color, roughness: r });

    // ---- the camper: orange under, cream over, rucksacks on the roof, a Dutch flag at the back
    const orange = paint("#FF6A14"), cream = paint("#F6EFE0"), chrome = new T.MeshPhysicalMaterial({ color: "#E8ECF0", metalness: 0.9, roughness: 0.22 }), glass = new T.MeshPhysicalMaterial({ color: "#1C2733", roughness: 0.08, clearcoat: 1, metalness: 0.1 }), rubber = dull("#1B1C20", 0.9), van = this.van;
    add(van, slab([[-0.6, 0.12], [-0.62, 0.36], [0.6, 0.36], [0.63, 0.3], [0.62, 0.12]], 0.56, 0.035, 0.07), orange);
    add(van, slab([[-0.6, 0.355], [-0.57, 0.71], [-0.48, 0.77], [0.36, 0.77], [0.44, 0.73], [0.585, 0.355]], 0.53, 0.05, 0.08), cream);
    add(van, slab([[-0.625, 0.345], [-0.625, 0.372], [0.615, 0.372], [0.625, 0.345]], 0.575, 0.008, 0.01), chrome);
    for (const s of [-1, 1]) for (const [a, b] of [[-0.5, -0.24], [-0.19, 0.07], [0.12, 0.36]]) add(van, slab([[a, 0.44], [a + 0.012, 0.67], [b === 0.36 ? b - 0.02 : b, 0.67], [b === 0.36 ? b + 0.06 : b, 0.44]], 0.02, 0.006, 0.035), glass, 0, 0, s * 0.262, false);
    const shield = add(van, slab([[-0.19, -0.125], [-0.17, 0.125], [0.17, 0.125], [0.19, -0.125]], 0.02, 0.006, 0.05), glass, 0.522, 0.56, 0); shield.rotation.set(0, Math.PI / 2, 0); shield.rotateX(-0.37);
    for (const s of [-1, 1]) { const l = add(van, new T.SphereGeometry(0.062, 24, 16), new T.MeshPhysicalMaterial({ color: "#FFF6D8", emissive: "#FFE9A8", emissiveIntensity: 0.55, roughness: 0.15, clearcoat: 1 }), 0.61, 0.255, s * 0.185); l.scale.x = 0.42; const r = add(van, new T.TorusGeometry(0.063, 0.011, 10, 28), chrome, 0.617, 0.255, s * 0.185); r.rotation.y = Math.PI / 2; add(van, new T.BoxGeometry(0.02, 0.07, 0.05), paint("#E3262E"), -0.622, 0.27, s * 0.2); }
    for (const x of [0.645, -0.645]) add(van, slab([[-0.3, -0.03], [-0.3, 0.03], [0.3, 0.03], [0.3, -0.03]], 0.05, 0.015, 0.03), cream, x, 0.15, 0).rotation.y = Math.PI / 2;
    for (const x of [-0.37, 0.37]) for (const s of [-1, 1]) { const w = new T.Group(); w.position.set(x, 0.115, s * 0.235); van.add(w); const g = new T.CylinderGeometry(0.115, 0.115, 0.09, 36); g.rotateX(Math.PI / 2); add(w, g, rubber); const h = new T.CylinderGeometry(0.066, 0.066, 0.1, 28); h.rotateX(Math.PI / 2); add(w, h, cream); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; add(w, new T.SphereGeometry(0.012, 8, 6), chrome, Math.cos(a) * 0.04, Math.sin(a) * 0.04, s * 0.05); } this.wheels.push(w); }
    for (const z of [-0.19, 0.19]) { const b = new T.CylinderGeometry(0.01, 0.01, 0.86, 8); b.rotateZ(Math.PI / 2); add(van, b, chrome, -0.07, 0.815, z); }
    add(van, slab([[-0.16, 0], [-0.16, 0.17], [0.16, 0.19], [0.17, 0]], 0.26, 0.05, 0.08), dull("#23262E"), -0.33, 0.83, 0.02); add(van, slab([[-0.11, 0], [-0.11, 0.13], [0.12, 0.14], [0.12, 0]], 0.24, 0.045, 0.07), dull("#1E7FD0"), -0.02, 0.83, -0.03); { const m = new T.CylinderGeometry(0.045, 0.045, 0.28, 18); m.rotateX(Math.PI / 2); add(van, m, dull("#F0B429"), -0.33, 1.05, 0.02); }
    const pole = add(van, new T.CylinderGeometry(0.008, 0.008, 0.46, 8), chrome, -0.56, 0.98, 0.2); void pole; const fg = new T.PlaneGeometry(0.3, 0.19, 18, 4); fg.translate(-0.15, 0, 0); this.flag = add(van, fg, new T.MeshStandardMaterial({ map: picture(120, 76, (c) => { ["#AE1C28", "#FFFFFF", "#21468B"].forEach((k, i) => { c.fillStyle = k; c.fillRect(0, (i * 76) / 3, 120, 26); }); }), side: T.DoubleSide, roughness: 0.8 }), -0.565, 1.1, 0.2);
    for (const s of [-1, 1]) { const o = add(van, new T.CircleGeometry(0.058, 30), new T.MeshStandardMaterial({ map: picture(128, 128, (c) => { c.fillStyle = "#FFFFFF"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#1B1C20"; c.lineWidth = 7; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.stroke(); face(c, `900 58px ${archivo(100)}`); c.fillStyle = "#1B1C20"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("NL", 64, 68); }), roughness: 0.5 }), -0.45, 0.24, s * 0.2815, false); if (s < 0) o.rotation.y = Math.PI; o.scale.x = 1.25; }
    van.scale.setScalar(0.6); this.road.add(van);
    // the road: the trail's dashes, laid on the table
    const dash = new T.MeshStandardMaterial({ color: "#FF6A14", roughness: 0.6 });
    for (let i = 0; i < 34; i++) { const u = (i + 0.5) / 34, p = this.way.getPointAt(u), d = this.way.getTangentAt(u), m = add(this.road, slab([[-0.042, -0.012], [-0.042, 0.012], [0.042, 0.012], [0.042, -0.012]], 0.012, 0.004, 0.011), dash, p.x, 0.004, p.z, false); m.rotation.set(-Math.PI / 2, 0, Math.atan2(-d.z, d.x)); this.dashes.push(m); }
    // the two signs: a post, the trail's triangle, a name
    for (const [x, z] of [[-1.02, -4.52], [0.79, -2.78]]) { const g = new T.Group(); g.position.set(x, 0, z); const mat = new T.MeshStandardMaterial({ roughness: 0.7 }); add(g, new T.CylinderGeometry(0.02, 0.022, 0.62, 12), dull("#D9A768", 0.7), 0, 0.31, 0); const t = add(g, slab([[-0.115, -0.07], [0, 0.13], [0.115, -0.07]], 0.03, 0.008, 0.02), orange, 0, 0.74, 0.01); void t; add(g, new T.BoxGeometry(0.62, 0.2, 0.03), mat, 0, 0.52, 0.02); this.road.add(g); this.signs.push({ g, mat, text: "" }); }
    const floor = new T.Mesh(new T.PlaneGeometry(12, 12), new T.ShadowMaterial({ opacity: 0.42 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.road.add(floor);
    const sun = new T.DirectionalLight("#FFF8EE", 2.6); sun.position.set(-2.6, 4.2, -1); sun.target.position.set(0, 0, -3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 9 }); this.road.add(sun, sun.target);

    // ---- skin, from very close: soft folds, pores, a few hairs
    const N = 110, sg = new T.PlaneGeometry(7, 9, N, N); sg.rotateX(-Math.PI / 2); const P = sg.getAttribute("position"), C = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, 0.09 * Math.sin(x * 1.1 + z * 0.5) + 0.05 * Math.sin(z * 1.9 - x * 0.6) - 0.02 * (x * x) * 0.4); }
    this.rest = Float32Array.from(P.array as ArrayLike<number>); sg.setAttribute("color", new T.BufferAttribute(C, 3)); sg.computeVertexNormals();
    const pores = picture(512, 512, (c) => { c.fillStyle = "#808080"; c.fillRect(0, 0, 512, 512); c.lineWidth = 2; for (let i = 0; i < 900; i++) { const x = rnd(i) * 512, y = rnd(i, 1) * 512, r = 3 + rnd(i, 2) * 9, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(40,40,40,0.5)"); g.addColorStop(1, "rgba(128,128,128,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); } for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(60,60,60,${0.1 + 0.16 * rnd(i, 4)})`; const x = rnd(i, 5) * 512, y = rnd(i, 6) * 512, a = (rnd(i, 7) > 0.5 ? 0.9 : -0.7) + 0.5 * (rnd(i, 8) - 0.5), l = 16 + 34 * rnd(i, 9); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }); pores.colorSpace = T.NoColorSpace; pores.wrapS = pores.wrapT = T.RepeatWrapping; pores.repeat.set(3, 4);
    this.skin = add(this.macro, sg, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, bumpMap: pores, bumpScale: 2.6, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new T.Color("#FFB79A"), clearcoat: 0.12, clearcoatRoughness: 0.5 }), 0, 0, 0, false);
    const hair = new T.MeshPhysicalMaterial({ color: "#5A3520", roughness: 0.45 });
    for (let i = 0; i < 26; i++) { const x = (rnd(i, 11) - 0.5) * 5, z = (rnd(i, 12) - 0.5) * 7 - 0.6; if (Math.hypot(x, z) < 0.95) continue; const l = 0.5 + 0.6 * rnd(i, 13), y = 0.09 * Math.sin(x * 1.1 + z * 0.5) + 0.05 * Math.sin(z * 1.9 - x * 0.6) - 0.008 * x * x; add(this.macro, new T.TubeGeometry(new T.QuadraticBezierCurve3(V(x, y - 0.03, z), V(x + 0.05, y + l * 0.55, z + 0.1), V(x + 0.34 * l + 0.1, y + l * 0.72, z + 0.55 * l)), 14, 0.014, 6), hair); }

    // ---- the sandfly: a hunched back, short legs with pale rings, clear wings
    const shell = new T.MeshPhysicalMaterial({ color: "#1D1712", roughness: 0.42, sheen: 0.7, sheenColor: new T.Color("#8A7458"), sheenRoughness: 0.35, clearcoat: 0.35, clearcoatRoughness: 0.3 }), eye = new T.MeshPhysicalMaterial({ color: "#6E1512", roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }), pale = dull("#D8C9A6", 0.6), f = this.fly;
    const ball = (to: T.Object3D, m: T.Material, x: number, y: number, z: number, a: number, b: number, d: number) => { const o = add(to, new T.SphereGeometry(1, 36, 26), m, x, y, z); o.scale.set(a, b, d); return o; };
    ball(f, shell, 0.06, 0.6, 0, 0.36, 0.35, 0.3); this.bellyMat = shell.clone(); this.belly = ball(f, this.bellyMat, -0.42, 0.42, 0, 0.42, 0.24, 0.24); this.belly.rotation.z = 0.24;
    this.head.position.set(0.4, 0.44, 0); f.add(this.head); ball(this.head, shell, 0, 0, 0, 0.15, 0.17, 0.18); for (const s of [-1, 1]) { ball(this.head, eye, 0.035, 0.035, s * 0.11, 0.125, 0.145, 0.1); const an = add(this.head, new T.TubeGeometry(new T.QuadraticBezierCurve3(V(0.1, 0.1, s * 0.05), V(0.2, 0.2, s * 0.09), V(0.3, 0.16, s * 0.12)), 10, 0.021, 8), shell); void an; }
    const snout = add(this.head, new T.ConeGeometry(0.045, 0.22, 14), shell, 0.06, -0.2, 0); snout.rotation.z = Math.PI + 0.12;
    const vein = picture(256, 128, (c) => { c.fillStyle = "rgba(235,240,250,0.34)"; c.fillRect(0, 0, 256, 128); c.strokeStyle = "rgba(70,60,50,0.55)"; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 60); c.quadraticCurveTo(90, 10 + i * 22, 250, 18 + i * 20); c.stroke(); } });
    const ws = new T.Shape(); ws.moveTo(0, 0); ws.bezierCurveTo(0.2, 0.26, 0.75, 0.32, 0.95, 0.08); ws.bezierCurveTo(1, -0.1, 0.6, -0.2, 0, 0); const wg = new T.ShapeGeometry(ws, 18), uv = wg.getAttribute("uv"), wp = wg.getAttribute("position"); for (let i = 0; i < uv.count; i++) uv.setXY(i, wp.getX(i), wp.getY(i) * 1.8 + 0.45);
    const wm = new T.MeshPhysicalMaterial({ map: vein, transparent: true, side: T.DoubleSide, roughness: 0.15, iridescence: 1, iridescenceIOR: 1.4, clearcoat: 0.6, depthWrite: false });
    for (const s of [-1, 1]) { const g = new T.Group(); g.position.set(0.02, 0.86, s * 0.1); const w = add(g, wg, wm); w.rotation.x = -Math.PI / 2; w.scale.set(-1.05, s * -1.15, 1); f.add(g); this.wings.push(g); }
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      const x = [0.26, 0.06, -0.12][k], fx = [0.62, 0.12, -0.56][k], c = new T.CatmullRomCurve3([V(x, 0.45, s * 0.18), V(lerp(x, fx, 0.45), 0.56, s * 0.42), V(lerp(x, fx, 0.85), 0.2, s * 0.6), V(fx, 0.0, s * 0.7), V(fx + (k === 2 ? -0.1 : 0.1), -0.01, s * 0.76)]), m = add(f, new T.TubeGeometry(c, 40, 0.032, 10), shell);
      const ring = add(f, new T.TubeGeometry(new T.CatmullRomCurve3([c.getPointAt(0.55), c.getPointAt(0.62), c.getPointAt(0.69)]), 10, 0.0345, 10), pale); this.legs.push({ mesh: m, ring, side: s, k });
    }
    this.macro.add(f);
    const lamp = new T.DirectionalLight("#FFF1DD", 3.1); lamp.position.set(-2.8, 5, 2.4); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0008; lamp.shadow.normalBias = 0.02; Object.assign(lamp.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 14 }); const back = new T.DirectionalLight("#FF9A6A", 1.6); back.position.set(3, 2, -4); this.macro.add(lamp, back);

    // ---- the Eiffel tower: 330 m tall, 3.3 units; its iron as thin bars, sorted from the ground up
    const half = (h: number) => 0.625 * Math.exp(-h / 0.95) + 0.004, bars: { a: T.Vector3; b: T.Vector3; r: number }[] = [], bar = (a: T.Vector3, b: T.Vector3, r = 0.011) => { bars.push({ a, b, r }); }, levels = [0, 0.14, 0.28, 0.42, 0.57, 0.72, 0.87, 1.01, 1.15, 1.3, 1.46, 1.62, 1.8, 1.98, 2.17, 2.36, 2.56, 2.76, 3.0];
    for (let i = 0; i < levels.length - 1; i++) {
      const h0 = levels[i], h1 = levels[i + 1], w0 = half(h0), w1 = half(h1), leg = (h: number) => (h < 1.15 ? half(h) * lerp(0.42, 0.62, h / 1.15) : half(h) * 2), i0 = leg(h0), i1 = leg(h1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        bar(V(sx * w0, h0, sz * w0), V(sx * w1, h1, sz * w1), h0 < 1.15 ? 0.017 : 0.013); if (h0 >= 1.15) continue;
        // (each leg is a little tower: its inner edges, its crosses)
        const p = (h: number, w: number, d: number, u: number, v: number) => V(sx * (w - d * u), h, sz * (w - d * v)); for (const [u, v] of [[1, 0], [0, 1], [1, 1]]) bar(p(h0, w0, i0, u, v), p(h1, w1, i1, u, v), 0.012);
        for (const [[u0, v0], [u1, v1]] of [[[0, 0], [1, 0]], [[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 1], [1, 1]]]) { bar(p(h0, w0, i0, u0, v0), p(h1, w1, i1, u1, v1), 0.0075); bar(p(h0, w0, i0, u1, v1), p(h1, w1, i1, u0, v0), 0.0075); bar(p(h1, w1, i1, u0, v0), p(h1, w1, i1, u1, v1), 0.0085); }
      }
      if (h0 >= 1.15) for (let s = 0; s < 4; s++) { const r = (x: number, h: number, w: number) => { const a = (s * Math.PI) / 2; return V(x * Math.cos(a) - w * Math.sin(a), h, x * Math.sin(a) + w * Math.cos(a)); }; bar(r(-w0, h0, w0), r(w1, h1, w1), 0.0075); bar(r(w0, h0, w0), r(-w1, h1, w1), 0.0075); bar(r(-w1, h1, w1), r(w1, h1, w1), 0.008); }
    }
    // the arches between its feet
    for (let s = 0; s < 4; s++) for (const d of [0, 0.045]) for (let i = 0; i < 16; i++) { const w = 0.5, q = (j: number) => { const a = Math.PI * (j / 16), x = -Math.cos(a) * 0.36, h = 0.16 + Math.sin(a) * (0.33 + d), z = half(h) - 0.012, k = (s * Math.PI) / 2; return V(x * Math.cos(k) - z * Math.sin(k), h, x * Math.sin(k) + z * Math.cos(k)); }; void w; bar(q(i), q(i + 1), 0.0115); }
    bars.sort((p, q) => p.a.y + p.b.y - q.a.y - q.b.y); const iron = new T.MeshPhysicalMaterial({ color: "#D98A3E", metalness: 0.35, roughness: 0.42, clearcoat: 0.4 }), mist = new T.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.3, depthWrite: false }), unit = new T.CylinderGeometry(1, 1, 1, 6), decks = [[0.57, 0.4, 0.06], [1.15, 0.225, 0.05], [2.76, 0.055, 0.05]], M4 = new T.Matrix4(), Q = new T.Quaternion(), up = V(0, 1, 0);
    for (let n = 0; n < 3; n++) { const g = new T.Group(), solid = new T.InstancedMesh(unit, iron, bars.length), ghost = new T.InstancedMesh(unit, mist, bars.length); bars.forEach(({ a, b, r }, i) => { const d = b.clone().sub(a), l = d.length(); Q.setFromUnitVectors(up, d.normalize()); M4.compose(a.clone().add(b).multiplyScalar(0.5), Q, V(r, l + r, r)); solid.setMatrixAt(i, M4); ghost.setMatrixAt(bars.length - 1 - i, M4); }); solid.frustumCulled = ghost.frustumCulled = false; g.add(solid, ghost);
      for (const [h, w, th] of decks) { const o = add(g, new T.BoxGeometry(w * 2, th, w * 2), iron, 0, h, 0, false); o.userData.h = h; const e = add(g, new T.BoxGeometry(w * 2.06, th * 0.3, w * 2.06), cream, 0, h + th * 0.5, 0, false); e.userData.h = h; } const top = add(g, new T.CylinderGeometry(0.018, 0.034, 0.3, 10), iron, 0, 3.15, 0, false); top.userData.h = 3; this.pile.add(g); this.high.push({ g, solid, ghost, mids: bars.map((q) => (q.a.y + q.b.y) / 2) }); }
    // a hut: boards, an orange roof, its door
    { const h = this.hut, wall = dull("#F4E6CC", 0.8); add(h, new T.BoxGeometry(0.86, 0.42, 0.62), wall, 0, 0.21, 0); for (const s of [-1, 1]) { const r = add(h, new T.BoxGeometry(1.02, 0.05, 0.52), orange, 0, 0.56, s * 0.2); r.rotation.x = s * 0.72; } const gb = add(h, slab([[-0.31, 0], [0, 0.29], [0.31, 0]], 0.84, 0.01, 0.01), wall, 0, 0.41, 0); gb.rotation.y = Math.PI / 2; add(h, new T.BoxGeometry(0.18, 0.3, 0.03), dull("#8A4A1C"), 0.2, 0.15, 0.31); add(h, new T.BoxGeometry(0.22, 0.17, 0.03), glass, -0.2, 0.25, 0.31); add(h, new T.CylinderGeometry(0.045, 0.045, 0.3, 14), dull("#454C5A"), -0.26, 0.78, -0.08); this.pile.add(h); }
    this.pile.environment = this.road.environment; this.pile.environmentIntensity = 1.1; const key = new T.DirectionalLight("#FFF3E0", 2.6); key.position.set(-3, 4, 5); const rim = new T.DirectionalLight("#9CC4FF", 1.4); rim.position.set(4, 2, -3); this.pile.add(key, rim);
  }

  /** the towers on each other; the height of each foot on the canvas (0..1 from its top), how far it has come (0..1) and the metres there */
  towers(p: Stack, W: number, H: number): { feet: [number, number, number][] } {
    this.size(W, H); const c = this.far, each = 3.3, n = p.marks.length, high = each * (n - 1 + p.half) + 1.2, wide = (high * W) / H, feet: [number, number, number][] = [], mid = high / 2 - 0.14; c.left = -wide / 2; c.right = wide / 2; c.top = high / 2; c.bottom = -high / 2; c.position.set(0, mid + 1.6, 12); c.lookAt(0, mid, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const bounce = (q: number) => 1 - Math.exp(-7.5 * q) * Math.cos(15 * q); let foot = 0;
    p.marks.forEach((m, i) => { const q = p.t - m, z = this.high[i], full = i < n - 1, part = full ? 1 : p.half, top = each * part; z.g.visible = q > 0; if (q <= 0) { foot += top; return; } const s = Math.max(0.01, bounce(q)); z.g.position.set(0, foot + (i ? (1 - clamp(q / 0.14)) * 1.2 : 0), 0); z.g.scale.set(lerp(1.12, 1, clamp(q * 5)), s, lerp(1.12, 1, clamp(q * 5))); z.g.rotation.y = 0.5 + 0.35 * Math.sin(p.t * 0.7) + (1 - clamp(q / 0.5)) * 1.1;
      const cut = full ? z.mids.length : z.mids.findIndex((h) => h > top); z.solid.count = cut < 0 ? z.mids.length : cut; z.ghost.count = full ? 0 : z.mids.length - z.solid.count; z.ghost.visible = !full && p.t < p.hut; z.g.children.forEach((o) => { if (o.userData.h) o.visible = o.userData.h < top; }); feet.push([0, clamp((q - 0.12) / 0.3), Math.round(foot * 100)]); foot += top; if (!full) feet.push([0, clamp((q - 0.3) / 0.3), Math.round(foot * 100)]); });
    const y = (h: number) => 0.5 - V(0, h, 0).project(c).y / 2; let f = 0; feet.forEach((q, i) => { q[0] = y(f); f += i < n - 1 ? each : each * p.half; });
    const q = p.t - p.hut, h = this.hut, tall = each * (n - 1 + p.half); h.visible = q > 0; if (q > 0) { h.position.set(0, tall, 0); h.scale.setScalar(Math.max(0.01, 0.92 * bounce(q))); h.rotation.y = 0.45 + 0.2 * Math.sin(p.t * 0.7); }
    this.pile.position.y = -p.out * high; this.gl.render(this.pile, c); this.check(); return { feet };
  }

  // day 8's (toys8.ts), built the first time they are shown
  private needle?: Scene8<Compass>;
  private ground?: Scene8<Biome>;
  private show<P>(s: Scene8<P>, p: P, W: number, H: number) { this.size(W, H); s.cam.aspect = W / H; s.at(p); this.gl.render(s.scene, s.cam); this.check(); }
  compass(p: Compass, W: number, H: number) { this.show((this.needle ??= makeCompass(this.road.environment!)), p, W, H); }
  biome(p: Biome, W: number, H: number) { this.show((this.ground ??= makeBiome(this.road.environment!)), p, W, H); }

  // days 2 and 3's (toys9.ts)
  private beast?: Scene9<Possum>;
  private lunch?: Scene9<Wrap>;
  private food?: Scene9<Sacks>;
  private see<P>(s: Scene9<P>, p: P, W: number, H: number) { this.size(W, H); if (s.cam instanceof T.PerspectiveCamera) s.cam.aspect = W / H; s.at(p); this.gl.render(s.scene, s.cam); this.check(); }
  possum(p: Possum, W: number, H: number) { this.see((this.beast ??= makePossum(this.road.environment!)), p, W, H); }
  wrap(p: Wrap, W: number, H: number) { this.see((this.lunch ??= makeWrap(this.road.environment!)), p, W, H); }
  sacks(p: Sacks, W: number, H: number) { this.see((this.food ??= makeSacks(this.road.environment!)), p, W, H); }

  private size(W: number, H: number) { if (this.canvas.width !== W || this.canvas.height !== H) this.gl.setSize(W, H, false); this.cam.aspect = W / H; }
  private check() { if (this.failed) throw new Error(this.failed); }

  /** the camper on the table; where its roof is on the frame (0..1), and how big a unit is there (frame widths) */
  camper(p: Van, W: number, H: number): { x: number; y: number; k: number; back: number } {
    this.size(W, H); const c = this.cam; c.fov = 69; c.position.set(0, 1, 0); c.rotation.set(-0.11, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const go = clamp(p.go), a = this.way.getPointAt(go), d = this.way.getTangentAt(go), v = this.van, moving = go > 0.002 && go < 0.998 ? 1 : 0;
    v.position.set(a.x, 0.006 * moving * Math.abs(Math.sin(p.t * 23)), a.z); v.rotation.set(0, Math.atan2(-d.z, d.x), 0.018 * moving * Math.sin(p.t * 17)); const roll = go * this.way.getLength() / (0.115 * 0.6); for (const w of this.wheels) w.rotation.z = -roll;
    const pos = this.flag.geometry.getAttribute("position"); for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, 0.035 * Math.sin(x * 22 + p.t * 16) * Math.min(1, -x * 8)); } pos.needsUpdate = true; this.flag.geometry.computeVertexNormals();
    this.dashes.forEach((m, i) => { const u = (i + 0.5) / 34, k = out((p.t - 0.1 - u * 0.55) / 0.22); m.visible = k > 0.01 && u > go; m.scale.setScalar(Math.max(0.01, k)); });
    this.signs.forEach((s, i) => { const text = i ? p.to : p.from; if (s.text !== text) { s.text = text; s.mat.map?.dispose(); s.mat.map = picture(620, 200, (x) => { x.fillStyle = "#FBF4E4"; x.fillRect(0, 0, 620, 200); const [f, e] = text.split("|"); x.fillStyle = "#1F1712"; x.textAlign = "center"; x.textBaseline = "middle"; let px = 104; face(x, `900 ${px}px ${archivo(100)}`); const w = x.measureText(f).width; if (w > 570) { px *= 570 / w; face(x, `900 ${px}px ${archivo(100)}`); } x.fillText(f, 310, e ? 82 : 106); if (e) { face(x, `800 46px ${archivo(100)}`); x.fillStyle = "#C2480A"; x.fillText(e, 310, 162); } }); s.mat.needsUpdate = true; } const q = p.t - 0.15 - i * 0.45, k = q <= 0 ? 0.001 : 1 - Math.exp(-7 * q) * Math.cos(13 * q); s.g.scale.setScalar(Math.max(0.001, k)); s.g.rotation.z = 0.12 * Math.exp(-3 * Math.max(0, q)) * Math.sin(16 * q); });
    this.van.scale.setScalar(0.6 * Math.max(0.001, out((p.t - 0.3) / 0.3, 2)));
    this.gl.render(this.road, c); this.check(); const top = V(a.x, 0.46, a.z).add(d.clone().multiplyScalar(0.13)).project(c), q = V(a.x, 0.46, a.z).applyMatrix4(c.matrixWorldInverse); return { x: top.x / 2 + 0.5, y: 0.5 - top.y / 2, k: 1 / (2 * Math.tan((69 * Math.PI) / 360) * c.aspect * -q.z), back: d.x };
  }

  /** the sandfly on the skin, over the whole frame; where it sits (0..1) */
  sandfly(p: Fly, W: number, H: number): { x: number; y: number } {
    this.size(W, H); const c = this.cam, f = this.fly, t = p.t; c.fov = 38; const push = ease(t / 9); c.position.set(lerp(1.5, 0.9, push), lerp(3.1, 2.6, push), lerp(6.4, 5.4, push)); c.lookAt(0, -0.1, 0.25); c.updateProjectionMatrix(); c.updateMatrixWorld();
    // it comes down, sits, bends to bite, fills up, goes
    const land = 0.75, a = ease(t / land), g = Math.max(0, t - p.leave), biting = ease((t - p.bite) / 0.35) * (1 - ease((t - p.leave + 0.35) / 0.3)), full = ease((t - p.bite - 0.3) / Math.max(0.4, p.leave - p.bite - 0.6)), air = t < land ? 1 - a : clamp(g / 0.15);
    f.visible = g < 1.1; f.position.set(lerp(2.4, 0, a) - g * g * 5 + 0.05 * air * Math.sin(t * 31), lerp(3, 0.02, a) + g * 1.2 + g * g * 5 + 0.05 * air * Math.sin(t * 43), lerp(-2.4, 0, a) - g * 1.4); f.rotation.set(0.1 * air * Math.sin(t * 27), -0.5 + 0.7 * (1 - a), -0.18 * biting + 0.3 * clamp(g * 3)); f.scale.setScalar(1.2);
    this.head.rotation.z = -0.42 * biting; this.head.position.set(0.4, 0.44 - 0.1 * biting + 0.012 * biting * Math.sin(t * 15), 0); this.belly.scale.set(0.42 + 0.12 * full, 0.24 + 0.15 * full, 0.24 + 0.13 * full); this.bellyMat.color.set("#1D1712").lerp(new T.Color("#A3140F"), full * 0.85);
    this.wings.forEach((w, i) => { const s = i ? 1 : -1, buzz = air > 0.02 ? 0.55 + 0.5 * Math.sin(t * 190 + i) : 0; w.rotation.set(-s * buzz * 0.9, s * lerp(0.13, 0.85, clamp(air * 4)), 0); });
    this.legs.forEach((l) => { l.mesh.rotation.x = 0; if (l.k === 0 && t > land + 0.2 && t < p.bite) l.mesh.rotation.y = 0.09 * l.side * Math.sin(t * 26); else l.mesh.rotation.y = 0; l.ring.rotation.y = l.mesh.rotation.y; });
    // the bump: it swells and reddens where it bit
    const up = ease((t - p.leave + 0.5) / 1), itch = t > p.itch ? 0.06 * Math.exp(-1.2 * ((t - p.itch) % 0.75)) * Math.sin((t - p.itch) * 38) : 0, geo = this.skin.geometry, P = geo.getAttribute("position"), C = geo.getAttribute("color"), R = this.rest, bx = 0.52, bz = 0.28, base = new T.Color("#E3A685"), red = new T.Color("#D2382A"), col = new T.Color();
    for (let i = 0; i < P.count; i++) { const x = R[i * 3], z = R[i * 3 + 2], d = Math.hypot(x - bx, (z - bz) * 1.05), h = Math.exp(-((d / 0.42) ** 2)), wide = Math.exp(-((d / 0.95) ** 2)), dip = -0.05 * biting * Math.exp(-((d / 0.13) ** 2)); P.setY(i, R[i * 3 + 1] + (0.36 * up + itch * up) * h + dip); col.copy(base).lerp(red, clamp(up * (0.3 * wide + 0.72 * h)) * 0.92); C.setXYZ(i, col.r, col.g, col.b); }
    P.needsUpdate = C.needsUpdate = true; geo.computeVertexNormals();
    this.gl.setClearColor("#E9B594", 1); this.gl.render(this.macro, c); this.gl.setClearColor(0, 0); this.check(); const q = V(bx, 0.25, bz).project(c); return { x: q.x / 2 + 0.5, y: 0.5 - q.y / 2 };
  }
}

let one: Toys | null = null, never = false;
function toys(): Toys | null { if (never || typeof document === "undefined") return null; try { if (!one || one.lost) one = new Toys(); return one; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function camper(p: Van, W: number, H: number) { const s = toys(); if (!s) return null; try { const at = s.camper(p, W, H); return { canvas: s.canvas, ...at }; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function sandfly(p: Fly, W: number, H: number) { const s = toys(); if (!s) return null; try { const at = s.sandfly(p, W, H); return { canvas: s.canvas, ...at }; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function towers(p: Stack, W: number, H: number) { const s = toys(); if (!s) return null; try { const at = s.towers(p, W, H); return { canvas: s.canvas, ...at }; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
/** the compass, the block of ground: their canvas, or null where there is no 3D */
export function compass(p: Compass, W: number, H: number) { const s = toys(); if (!s) return null; try { s.compass(p, W, H); return s.canvas; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function biome(p: Biome, W: number, H: number) { const s = toys(); if (!s) return null; try { s.biome(p, W, H); return s.canvas; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function possum(p: Possum, W: number, H: number) { const s = toys(); if (!s) return null; try { s.possum(p, W, H); return s.canvas; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function wrap(p: Wrap, W: number, H: number) { const s = toys(); if (!s) return null; try { s.wrap(p, W, H); return s.canvas; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
export function sacks(p: Sacks, W: number, H: number) { const s = toys(); if (!s) return null; try { s.sacks(p, W, H); return s.canvas; } catch (e) { console.warn("toys", e); never = true; one = null; return null; } }
