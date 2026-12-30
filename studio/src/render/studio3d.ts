// The objects of the documentary scenes (doc.ts), in real 3D: the South Island cut out of a black slab with the trail
// lighting up along it, and black mountains rising out of the floor. Drawn on nothing: the colour is behind, in 2D.

import * as T from "three";
import { island } from "./island";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const out = (t: number, p = 3) => 1 - Math.pow(1 - clamp(t), p);
function noise(x: number, y: number): number {
  const h = (a: number, b: number) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const i = Math.floor(x), j = Math.floor(y), s = (q: number) => q * q * (3 - 2 * q), u = s(x - i), v = s(y - j); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
}
const PX = (lng: number, lat: number): [number, number] => [(lng - 170.55) * 0.7206 * 0.46, (lat + 43.75) * 0.46];

export interface Prop { kind: "island" | "peaks"; /** s since the shot began, and how long it lasts */ t: number; len: number; /** the cues, s (peaks: when each one rises; island: when the trail starts and ends) */ marks: number[]; tint: string }

class Studio {
  canvas = document.createElement("canvas");
  lost = false;
  private gl: T.WebGLRenderer;
  private cam = new T.PerspectiveCamera(30, 1, 0.1, 60);
  private isle = new T.Scene();
  private land = new T.Group();
  private trail: { mesh: T.Mesh; from: number; to: number }[] = [];
  private head: T.Mesh;
  private pts: T.Vector3[] = [];
  private range = new T.Scene();
  private peaks: T.Mesh[] = [];
  private rims: T.DirectionalLight[] = [];
  constructor() {
    this.canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    const gl = (this.gl = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true })); gl.setClearColor(0, 0); gl.toneMapping = T.NeutralToneMapping; gl.localClippingEnabled = true; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    let failed = ""; gl.debug.onShaderError = (g, p) => { failed = g.getProgramInfoLog(p) ?? "shader"; }; this.failed = () => failed;
    const env = new T.Scene(), pane = (x: number, y: number, z: number, w: number, h: number, k: number, col = "#fff") => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    env.background = new T.Color("#2a0d02"); pane(-7, 8, 3, 9, 3, 9, "#FFE9D6"); pane(8, 4, 6, 2, 9, 6, "#FFB37A"); pane(0, 9, -6, 12, 2, 5); pane(0, -6, 0, 20, 20, 0.55, "#FF5A0A");
    const pm = new T.PMREMGenerator(gl); this.isle.environment = this.range.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
    for (const s of [this.isle, this.range]) { const k = new T.DirectionalLight("#FFF2E4", 3.4), r = new T.DirectionalLight("#FF7A2A", 3); k.position.set(-3, 5, 3); r.position.set(4, 2.4, -3); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2 }); k.shadow.radius = 6; k.shadow.normalBias = 0.02; s.add(k, r); this.rims.push(r); }

    // ---- the island: a slab, its edge catching the light
    const g = island(); this.isle.add(this.land);
    const black = new T.MeshPhysicalMaterial({ color: "#050302", roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.16, envMapIntensity: 0.42 }), hot = new T.MeshBasicMaterial({ color: new T.Color("#FFF3E6").multiplyScalar(1.25) });
    this.head = new T.Mesh(new T.SphereGeometry(0.036, 20, 16), hot);
    if (g) {
      for (const ring of g.coast) { const s = new T.Shape(ring.map(([a, b]) => new T.Vector2(...PX(a, b)))); const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012, bevelSegments: 3, curveSegments: 1 }), black); m.castShadow = m.receiveShadow = true; this.land.add(m); }
      const total = g.trail.reduce((n, l) => n + l.length, 0); let n = 0;
      for (const l of g.trail) { const p = l.map(([a, b]) => new T.Vector3(...PX(a, b), 0.19)); if (p.length < 2) continue; this.pts.push(...p); const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p), p.length * 2, 0.0125, 8), hot); this.land.add(m); this.trail.push({ mesh: m, from: n / total, to: (n + l.length) / total }); n += l.length; }
      this.land.add(this.head);
    }
    // ---- the mountains: three faces, ridges, snow at the top; cut by the floor
    const N = 150, geo = new T.PlaneGeometry(3, 3, N, N); geo.rotateX(-Math.PI / 2); const P = geo.getAttribute("position"), C = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), ridge = Math.abs(Math.sin(1.5 * a + 0.5)), f = (q: number) => 1 - Math.abs(2 * noise(x * q + 7, z * q + 3) - 1);
      let y = 1.62 * Math.pow(Math.max(0, 1 - r * (0.72 + 0.34 * ridge)), 1.22); const k = Math.min(1, r * 3.2) * Math.max(0, 1.1 - r * 0.8); y += k * (0.30 * (f(2.1) - 0.55) + 0.15 * (f(4.7) - 0.5) + 0.075 * (f(10.5) - 0.5)); y -= 0.16 * clamp((r - 0.62) / 0.4) + Math.max(0, r - 1.02) * 3;
      P.setY(i, y); const snow = clamp((y - 0.6 + 0.26 * (noise(x * 5, z * 5) - 0.5) + 0.13 * (f(9) - 0.5)) * 7); const v = lerp(0.012, 0.93, snow); C.set([v, v * lerp(0.7, 0.975, snow), v * lerp(0.55, 0.95, snow)], i * 3);
    }
    geo.setAttribute("color", new T.BufferAttribute(C, 3)); const flat = geo.toNonIndexed(); flat.computeVertexNormals();
    const rock = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.8, clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 0)] });
    for (let i = 0; i < 6; i++) { const m = new T.Mesh(flat, rock); m.castShadow = m.receiveShadow = true; this.range.add(m); this.peaks.push(m); }
    const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.5 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.range.add(floor);
  }
  private failed: () => string;
  render(p: Prop, W: number, H: number): HTMLCanvasElement {
    if (this.canvas.width !== W || this.canvas.height !== H) this.gl.setSize(W, H, false);
    const u = clamp(p.t / p.len), c = this.cam; c.aspect = W / H;
    if (p.kind === "island") {
      const inn = out(p.t / 0.7, 4), k = clamp((p.t - (p.marks[0] ?? 0.5)) / Math.max(0.2, (p.marks[1] ?? p.len - 0.4) - (p.marks[0] ?? 0.5))), e = k * k * (3 - 2 * k);
      this.land.rotation.set(lerp(-1.25, -0.78, inn) + 0.08 * u, 0, lerp(-0.75, -0.12, inn) + 0.22 * u); this.land.position.set(0.05, lerp(-1.1, -0.46, inn), 0); this.land.scale.setScalar(0.79);
      for (const s of this.trail) { const q = clamp((e - s.from) / (s.to - s.from)); s.mesh.visible = q > 0; const n = s.mesh.geometry.getIndex()!.count; s.mesh.geometry.setDrawRange(0, Math.floor((q * n) / 48) * 48); }
      const i = e * (this.pts.length - 1), a = this.pts[Math.floor(i)], b = this.pts[Math.min(this.pts.length - 1, Math.floor(i) + 1)]; this.head.visible = k > 0 && !!a; if (a) this.head.position.lerpVectors(a, b, i % 1); this.head.scale.setScalar(1 + 0.18 * Math.sin(p.t * 9));
      c.fov = 30; c.position.set(0, 0.35, lerp(8.8, 7.5, out(u, 2))); c.lookAt(0, 0.05, 0); c.updateProjectionMatrix(); this.rims[0].intensity = 2 + 2.5 * inn; this.gl.render(this.isle, c);
    } else {
      const n = Math.min(this.peaks.length, p.marks.length || 1), X = n === 1 ? [0] : n === 2 ? [-0.62, 0.66] : [0, -0.98, 0.98, -1.7, 1.75, 0.1], Z = n === 1 ? [0] : n === 2 ? [0.1, -0.2] : [-0.55, 0.42, 0.3, -1.1, -1.2, -1.6], S = [1.06, 0.86, 0.8, 0.8, 0.84, 1];
      this.peaks.forEach((m, i) => { const q = i < n ? (p.t - (p.marks[i] ?? 0)) / 0.55 : -1; m.visible = q > 0; if (q <= 0) return; const b = 1 - Math.exp(-5.2 * q) * Math.cos(7.5 * q); m.position.set(X[i], (b - 1) * 1.7 * S[i], Z[i]); m.rotation.y = i * 2.1 + 0.3; m.scale.setScalar(S[i]); });
      const e = out(u, 1.6); c.fov = 32; c.position.set(lerp(-0.7, 0.45, e), lerp(0.62, 0.95, e), lerp(7.4, 6.5, e)); c.lookAt(0, 0.62, 0); c.updateProjectionMatrix(); this.gl.render(this.range, c);
    }
    if (this.failed()) throw new Error(this.failed()); return this.canvas;
  }
}
let one: Studio | null = null, never = false;
export function studio(p: Prop, W: number, H: number): HTMLCanvasElement | null {
  if (never || !island()) return null;
  try { if (!one || one.lost) one = new Studio(); return one.render(p, W, H); } catch (e) { console.warn("studio", e); never = true; one = null; return null; }
}
