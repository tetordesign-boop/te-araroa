// Days 2 and 3's objects in real 3D (31 December 2026): a brushtail possum (his whole length on a tape measure, then his nose far too
// close), a wrap that fills itself, nine bags of food. Built when first needed, drawn by toy3d.ts's renderer.

import * as T from "three";
import { archivo, setFace as face } from "./faces";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const rnd = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
const bounce = (q: number, w = 14, d = 6.5) => (q <= 0 ? 0 : 1 - Math.exp(-d * q) * Math.cos(w * q));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const k = document.createElement("canvas"); k.width = w; k.height = h; draw(k.getContext("2d")!); const x = new T.CanvasTexture(k); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; return x;
}
export interface Possum { t: number; /** seen from very close, his nose to the right */ near: boolean; /** 0..1 eyes shut */ blink: number; /** he sniffs */ sniff: number }
export interface Wrap { t: number; /** when the tuna, the crisps, the parmesan fall, when it rolls up: s */ marks: number[] }
export interface Sacks { t: number; /** when each one lands, s; where: x, y (units of the 1080 frame), angle */ marks: number[]; spots: [number, number, number][]; high: number }
export interface Scene9<P> { scene: T.Scene; cam: T.PerspectiveCamera | T.OrthographicCamera; at(p: P): void }

function lights(scene: T.Scene, env: T.Texture, k = 2.6, size = 3) {
  scene.environment = env; scene.environmentIntensity = 0.9; const key = new T.DirectionalLight("#FFF2DE", k); key.position.set(-2.6, 5, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.03; Object.assign(key.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: 16 }); scene.add(key); const rim = new T.DirectionalLight("#9CC4FF", 1.6); rim.position.set(3, 3, -4); scene.add(rim); return key;
}

// ------------------------------------------------------------------ the possum: he looks towards +x, his feet on y = 0, about 1.9 long with his tail
export function possum(env: T.Texture): Scene9<Possum> {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.05, 40), g = new T.Group(), head = new T.Group(), tail = new T.Group(); lights(scene, env, 2.9); scene.add(g); g.add(head, tail);
  const fur = new T.MeshPhysicalMaterial({ color: "#7E746B", roughness: 0.95, sheen: 0.8, sheenColor: new T.Color("#D9CDBE"), sheenRoughness: 0.5 }), skin = new T.MeshPhysicalMaterial({ color: "#E7A39A", roughness: 0.55, clearcoat: 0.2 }), black = new T.MeshPhysicalMaterial({ color: "#120D0B", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 }), claw = new T.MeshPhysicalMaterial({ color: "#F1E8D6", roughness: 0.3, clearcoat: 0.6 });
  const ball = (to: T.Object3D, m: T.Material, x: number, y: number, z: number, a: number, b: number, d: number, rz = 0) => { const o = new T.Mesh(new T.SphereGeometry(1, 30, 22), m); o.position.set(x, y, z); o.scale.set(a, b, d); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const tube = (to: T.Object3D, m: T.Material, p: T.Vector3[], r: number, r2 = r) => { const c = new T.CatmullRomCurve3(p), geo = new T.TubeGeometry(c, 26, 1, 12), P = geo.getAttribute("position"), q = V(0, 0, 0); for (let i = 0; i < P.count; i++) { const u = Math.floor(i / 13) / 26, k = c.getPointAt(Math.min(1, u)); q.fromBufferAttribute(P, i).sub(k).multiplyScalar(lerp(r, r2, u)).add(k); P.setXYZ(i, q.x, q.y, q.z); } geo.computeVertexNormals(); const o = new T.Mesh(geo, m); o.castShadow = o.receiveShadow = true; to.add(o); return c; };
  // body, chest, rump; the head with its long nose
  ball(g, fur, -0.12, 0.47, 0, 0.43, 0.29, 0.27, 0.1); ball(g, fur, 0.2, 0.45, 0, 0.27, 0.25, 0.22, 0.2); head.position.set(0.47, 0.64, 0);
  ball(head, fur, 0, 0, 0, 0.21, 0.185, 0.18); ball(head, fur, 0.15, -0.045, 0, 0.17, 0.105, 0.108, -0.22); const nose = ball(head, skin, 0.305, -0.07, 0, 0.034, 0.03, 0.045); for (const s of [-1, 1]) ball(head, black, 0.328, -0.075, s * 0.02, 0.01, 0.009, 0.009);
  const lids: T.Mesh[] = []; for (const s of [-1, 1]) { ball(head, black, 0.115, 0.045, s * 0.13, 0.05, 0.052, 0.036); const l = ball(head, fur, 0.116, 0.045, s * 0.133, 0.056, 0.058, 0.041); lids.push(l); const e = ball(head, fur, -0.05, 0.215, s * 0.12, 0.045, 0.135, 0.085); e.rotation.set(s * 0.32, 0, 0.16); const f = ball(head, skin, -0.026, 0.215, s * 0.125, 0.034, 0.108, 0.064); f.rotation.set(s * 0.32, 0, 0.16); }
  // whiskers
  const hair = new T.MeshBasicMaterial({ color: "#1D1714" }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.2, x = 0.24 - 0.02 * (i % 2); tube(head, hair, [V(x, -0.07 + 0.012 * (i - 2), s * 0.07), V(x + 0.02, -0.06 + a * 0.1, s * 0.17), V(x - 0.03, -0.09 + a * 0.24, s * 0.3)], 0.0035, 0.001); }
  // legs, feet, the claws he is afraid of
  const paws: T.Group[] = []; for (const [x, z, k] of [[0.3, 0.15, 0], [0.3, -0.15, 1], [-0.3, 0.18, 2], [-0.3, -0.18, 3]] as [number, number, number][]) { const l = new T.Group(); l.position.set(x, 0.34, z); g.add(l); tube(l, fur, [V(0, 0.05, 0), V(k < 2 ? 0.03 : -0.05, -0.14, 0.01), V(k < 2 ? 0.02 : 0.04, -0.29, 0)], k < 2 ? 0.075 : 0.1, 0.045); const y = -0.31; ball(l, skin, 0.06, y, 0, 0.085, 0.028, 0.05); for (let i = 0; i < 4; i++) { const q = (i - 1.5) * 0.026; tube(l, claw, [V(0.125, y + 0.005, q), V(0.165, y + 0.018, q * 1.2), V(0.195, y - 0.02, q * 1.3)], 0.0095, 0.002); } paws.push(l); }
  const tc = tube(tail, new T.MeshPhysicalMaterial({ color: "#2A2320", roughness: 0.95, sheen: 0.6, sheenColor: new T.Color("#8A7A6C") }), [V(-0.48, 0.5, 0), V(-0.72, 0.42, 0.02), V(-0.98, 0.36, 0), V(-1.22, 0.42, -0.03), V(-1.38, 0.56, -0.05)], 0.1, 0.05);
  // the fur itself: thousands of tufts, lying backwards, paler under
  const tuft = new T.ConeGeometry(0.0072, 0.1, 4); tuft.translate(0, 0.042, 0); const M = new T.Matrix4(), Q = new T.Quaternion(), up = V(0, 1, 0), col = new T.Color();
  const coat = (to: T.Object3D, n: number, at: (i: number) => { p: T.Vector3; d: T.Vector3; c: string; l: number } | null) => { const L: { p: T.Vector3; d: T.Vector3; c: string; l: number }[] = []; for (let i = 0; i < n; i++) { const q = at(i); if (q) L.push(q); } const o = new T.InstancedMesh(tuft, new T.MeshPhysicalMaterial({ roughness: 0.9, sheen: 0.5, sheenColor: new T.Color("#FFF1DE") }), L.length); L.forEach((q, i) => { Q.setFromUnitVectors(up, q.d.normalize()); M.compose(q.p, Q, V(q.l, q.l, q.l)); o.setMatrixAt(i, M); o.setColorAt(i, col.set(q.c).multiplyScalar(0.8 + 0.4 * rnd(i, 9))); }); o.frustumCulled = false; to.add(o); };
  const on = (E: [number, number, number, number, number, number][], back: number, tone: (n: T.Vector3) => string, l = 1, keep: (p: T.Vector3) => boolean = () => true) => (i: number) => { const e = E[Math.floor(rnd(i, 1) * E.length)], u = rnd(i, 2) * 2 - 1, a = rnd(i, 3) * 6.283, r = Math.sqrt(1 - u * u), n = V(r * Math.cos(a), u, r * Math.sin(a)), p = V(e[0] + n.x * e[3], e[1] + n.y * e[4], e[2] + n.z * e[5]); if (!keep(p)) return null; const d = V(n.x / e[3], n.y / e[4], n.z / e[5]).normalize(); return { p, d: d.add(V(-back * (1 - 0.75 * Math.max(0, n.x)), -0.28 - 0.5 * Math.max(0, n.x), 0)), c: tone(n), l: l * (0.75 + 0.5 * rnd(i, 4)) }; };
  const grey = ["#8D8279", "#7A6F66", "#9C9187", "#6C625A"], tone = (n: T.Vector3) => (n.y < -0.35 ? "#D8CBB8" : grey[Math.floor(Math.abs(n.x * 91 + n.z * 47)) % 4]);
  coat(g, 5600, on([[-0.12, 0.47, 0, 0.42, 0.28, 0.26], [0.2, 0.45, 0, 0.26, 0.24, 0.21]], 1.5, tone)); coat(head, 4600, on([[0, 0, 0, 0.205, 0.18, 0.175], [0.15, -0.045, 0, 0.158, 0.1, 0.103], [0.15, -0.045, 0, 0.158, 0.1, 0.103]], 1.7, (n) => (n.y < -0.3 ? "#E2D6C4" : grey[Math.floor(Math.abs(n.x * 91 + n.z * 47)) % 4]), 0.4, (p) => [-1, 1].every((s) => Math.hypot(p.x - 0.115, p.y - 0.045, (p.z - s * 0.13) * 1.1) > 0.062) && p.x < 0.285));
  coat(tail, 2600, (i) => { const u = rnd(i, 1), p = tc.getPointAt(u), d = tc.getTangentAt(u), a = rnd(i, 2) * 6.283, n = V(0, Math.cos(a), Math.sin(a)), r = lerp(0.09, 0.05, u); return { p: p.clone().addScaledVector(n, r), d: n.clone().addScaledVector(d, 0.95), c: ["#2B2421", "#3A302B", "#1E1917"][i % 3], l: 1.15 * (0.8 + 0.5 * rnd(i, 4)) }; });
  paws.forEach((l, k) => coat(l, 420, (i) => { const u = rnd(i, 1), y = 0.02 - 0.29 * u, a = rnd(i, 2) * 6.283, r = lerp(k < 2 ? 0.074 : 0.096, 0.044, u), x = k < 2 ? 0.03 * Math.sin(u * 3.1) : lerp(-0.02, 0.04, u) - 0.05 * Math.sin(u * 3.1); return { p: V(x + Math.cos(a) * r, y, Math.sin(a) * r), d: V(Math.cos(a) - 0.5, -1.6, Math.sin(a)), c: grey[i % 4], l: 0.55 }; }));
  return { scene, cam, at(p) {
    const t = p.t; if (p.near) { cam.fov = (Math.atan((Math.tan(0.2269) * 1.111) / cam.aspect) * 360) / Math.PI; cam.position.set(0.95, 0.72, 1.95); cam.lookAt(0.52, 0.62, 0); } else { cam.fov = 24; cam.position.set(-0.25, 0.95, 5.1); cam.lookAt(-0.35, 0.42, 0); } cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const s = p.sniff * Math.sin(t * 19); head.rotation.set(0, (p.near ? -0.12 : -0.42) + 0.12 * Math.sin(t * 1.3), 0.05 * Math.sin(t * 2.1) + 0.03 * s); head.position.set(0.47 + 0.012 * s, 0.64 + 0.01 * Math.sin(t * 2.6), 0); nose.scale.set(0.034, 0.03 + 0.004 * s, 0.045); g.scale.y = 1 + 0.012 * Math.sin(t * 2.6);
    tail.rotation.set(0, 0.1 * Math.sin(t * 1.7), 0.05 * Math.sin(t * 2.3)); lids.forEach((l) => { l.visible = p.blink > 0.05; l.scale.y = 0.058 * clamp(p.blink); }); paws.forEach((l, i) => { l.rotation.z = p.near ? 0 : 0.05 * Math.sin(t * 2.6 + i * 1.6); });
  } };
}

// ------------------------------------------------------------------ the wrap: flat, then tuna, crisps, parmesan, then rolled
export function wrap(env: T.Texture): Scene9<Wrap> {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 40), g = new T.Group(); lights(scene, env, 2.5); scene.add(g);
  const toast = picture(512, 512, (c) => { c.fillStyle = "#F0DDB4"; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { const x = rnd(i) * 512, y = rnd(i, 1) * 512, r = 4 + 26 * Math.pow(rnd(i, 2), 3), q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rnd(i, 3) > 0.6 ? "150,86,34" : "202,150,86"},${0.3 + 0.4 * rnd(i, 4)})`); q.addColorStop(1, "rgba(202,150,86,0)"); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); } });
  const N = 44, geo = new T.PlaneGeometry(2.56, 2.56, N, N); geo.rotateX(-Math.PI / 2); { const P = geo.getAttribute("position"), uv = geo.getAttribute("uv"); for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 1.28, z = P.getZ(i) / 1.28, r = Math.max(Math.abs(x), Math.abs(z)), h = Math.hypot(x, z) || 1, k = (r / h) * 1.28; P.setX(i, x * k); P.setZ(i, z * k); uv.setXY(i, 0.5 + (x * r) / h / 2, 0.5 + (z * r) / h / 2); } }
  const rest = Float32Array.from(geo.getAttribute("position").array as ArrayLike<number>), bread = new T.Mesh(geo, new T.MeshPhysicalMaterial({ map: toast, roughness: 0.85, side: T.DoubleSide })); bread.castShadow = bread.receiveShadow = true; g.add(bread);
  const things: { o: T.Mesh; x: number; y: number; z: number; at: number; k: number; r: number }[] = [], put = (geo2: T.BufferGeometry, m: T.Material, n: number, k: number, far: number, h: number) => { for (let i = 0; i < n; i++) { const a = rnd(i, k * 9) * 6.283, d = far * Math.sqrt(rnd(i, k * 9 + 1)), o = new T.Mesh(geo2, m); o.castShadow = o.receiveShadow = true; const s = 0.7 + 0.6 * rnd(i, k * 9 + 2); o.scale.setScalar(s); g.add(o); things.push({ o, x: Math.cos(a) * d * 0.62, y: h * (0.4 + 0.6 * rnd(i, k * 9 + 3)), z: Math.sin(a) * d, at: 0.3 * rnd(i, k * 9 + 4), k, r: rnd(i, k * 9 + 5) * 6 }); } };
  const chunk = new T.IcosahedronGeometry(0.14, 1); { const P = chunk.getAttribute("position"); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = 0.75 + 0.5 * rnd(Math.round(x * 40) + Math.round(y * 40) * 7 + Math.round(z * 40) * 13); P.setXYZ(i, x * q * 1.4, y * q * 0.75, z * q); } chunk.computeVertexNormals(); }
  put(chunk, new T.MeshPhysicalMaterial({ color: "#D9A78B", roughness: 0.7, clearcoat: 0.3 }), 34, 0, 0.95, 0.2);
  const crisp = new T.CircleGeometry(0.33, 30, 0, Math.PI * 2); { const P = crisp.getAttribute("position"); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, x * x * 1.15 - y * y * 0.5 + 0.014 * Math.sin(x * 46)); } crisp.computeVertexNormals(); crisp.rotateX(-Math.PI / 2); }
  put(crisp, new T.MeshPhysicalMaterial({ color: "#F5B83A", roughness: 0.5, clearcoat: 0.35, side: T.DoubleSide }), 15, 1, 0.9, 0.42); put(new T.BoxGeometry(0.15, 0.014, 0.045), new T.MeshPhysicalMaterial({ color: "#FFF3CC", roughness: 0.6 }), 110, 2, 1.0, 0.52);
  return { scene, cam, at(p) {
    const t = p.t, fold = smooth((t - p.marks[3]) / 0.42); cam.fov = (Math.atan(Math.tan(0.2618) / cam.aspect) * 360) / Math.PI; cam.position.set(0, 3.6, 5.1); cam.lookAt(0, 0.25, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const inn = Math.max(0.001, bounce(t - 0.02, 13, 7)); g.scale.setScalar(inn); g.rotation.set(0, 0.35 + t * 0.32, 0.03 * Math.sin(t * 2));
    // flat, then curling round what's inside
    const P = geo.getAttribute("position"), K = 0.001 + 2.45 * fold; let hit = 0; for (const m of p.marks.slice(0, 2)) hit += t > m + 0.3 ? 0.06 * Math.exp(-7 * (t - m - 0.3)) * Math.sin(26 * (t - m - 0.3)) : 0;
    for (let i = 0; i < P.count; i++) { const x = rest[i * 3], z = rest[i * 3 + 2], r = Math.hypot(x, z), wave = (1 - fold) * (0.05 * Math.sin(x * 3 + 1) * Math.cos(z * 2.6) + 0.09 * r * r * 0.35 - hit * (1.3 - r)); P.setXYZ(i, Math.sin(x * K) / K, (1 - Math.cos(x * K)) / K + wave, z); } P.needsUpdate = true; geo.computeVertexNormals();
    for (const q of things) { const a = t - p.marks[q.k] - q.at * (q.k === 2 ? 1.5 : 1), T1 = 0.34; q.o.visible = a > 0; if (a <= 0) continue; const f = clamp(a / T1), y = lerp(2.6, q.y, f * f) + (a > T1 ? 0.16 * Math.exp(-9 * (a - T1)) * Math.abs(Math.sin(16 * (a - T1))) : 0), s = lerp(1, 0.42, fold); q.o.position.set(q.x * s, lerp(y, 0.34 + q.y * 0.3, fold), q.z); q.o.rotation.set(q.r + (1 - f) * 5, q.r * 2, q.k === 1 ? (q.r % 1) * 0.7 - 0.35 + (1 - f) * 4 : q.r * 3); }
  } };
}

// ------------------------------------------------------------------ nine days of food: roll-top bags, a number on each
export function sacks(env: T.Texture): Scene9<Sacks> {
  const scene = new T.Scene(), cam = new T.OrthographicCamera(0, 1080, 0, -1920, 1, 4000); cam.position.set(0, 0, 1500); scene.environment = env; scene.environmentIntensity = 0.95; const key = new T.DirectionalLight("#FFF2DE", 2.5); key.position.set(200, 900, 1400); key.target.position.set(540, -900, 0); scene.add(key, key.target); const rim = new T.DirectionalLight("#9CC4FF", 1.3); rim.position.set(1500, 200, -600); scene.add(rim);
  const cols = ["#FF6B12", "#1E8FD0", "#F2B21E", "#D8332A", "#2FA66A", "#7C46F0", "#FF8A3A", "#17A3A8", "#E5A50A"], bags = cols.map((c, n) => {
    const g = new T.Group(), m = new T.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 }), dark = new T.MeshPhysicalMaterial({ color: "#1B2028", roughness: 0.6 }), add = (geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
    // the body: soft, a little creased
    const R = 132, H = 236, geo = new T.CylinderGeometry(1, 1, 1, 56, 26), P = geo.getAttribute("position"); for (let i = 0; i < P.count; i++) { const y = P.getY(i) + 0.5, a = Math.atan2(P.getZ(i), P.getX(i)), r0 = Math.hypot(P.getX(i), P.getZ(i)), edge = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 1 - y / 0.16), 2)))), neck = 1 - 0.42 * smooth((y - 0.78) / 0.22), r = r0 * R * (0.22 + 0.78 * edge) * neck * (1 + 0.035 * Math.sin(a * 5 + n + y * 6) + 0.02 * Math.sin(a * 11 + y * 17)) * (1 + 0.05 * Math.sin(y * 3.1)); P.setXYZ(i, Math.cos(a) * r, y * H, Math.sin(a) * r * 0.82); } geo.computeVertexNormals(); add(geo, m);
    // rolled down, clipped into a handle
    const roll = add(new T.CapsuleGeometry(21, 142, 6, 18), m, 0, H + 14, 0); roll.rotation.z = Math.PI / 2; const h = add(new T.TorusGeometry(54, 8, 12, 40, Math.PI), dark, 0, H + 22, 0); h.scale.y = 0.95; for (const s of [-1, 1]) add(new T.BoxGeometry(30, 26, 20), dark, s * 60, H + 18, 10);
    // its label
    const tex = picture(256, 256, (k) => { k.fillStyle = "#FFFFFF"; k.beginPath(); k.roundRect(10, 10, 236, 236, 34); k.fill(); k.fillStyle = "#14171E"; k.textAlign = "center"; k.textBaseline = "alphabetic"; face(k, `850 44px ${archivo(112)}`); k.fillText("JOUR", 128, 66); face(k, `900 176px ${archivo(110)}`); k.fillText(String(n + 1), 128, 214); }), lab = add(new T.CylinderGeometry(R * 1.16, R * 1.16, 132, 24, 1, true, -0.47, 0.94), new T.MeshPhysicalMaterial({ map: tex, transparent: true, roughness: 0.6 }), 0, H * 0.44, 0); lab.scale.z = 0.86;
    scene.add(g); return g;
  });
  return { scene, cam, at(p) {
    cam.bottom = -p.high; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const FALL = 0.36;
    bags.forEach((g, i) => { const [x, y, a] = p.spots[i] ?? [540, 1200, 0], q = p.t - (p.marks[i] ?? 0), f = clamp((q + FALL) / FALL); g.visible = q > -FALL; if (!g.visible) return; let nudge = 0; for (let j = i + 1; j < bags.length; j++) { const d = p.t - (p.marks[j] ?? 1e9), n = p.spots[j]; if (d > 0 && n && Math.hypot(n[0] - x, n[1] - y) < 380) nudge += 0.05 * Math.exp(-6 * d) * Math.sin(24 * d); }
      const sq = q > 0 ? 0.16 * Math.exp(-7 * q) * Math.cos(22 * q) : -0.05 * f; g.position.set(x, -(y - (1 - f * f) * (y + 500)), (i % 3) * 60 - i * 26); g.rotation.set(0.1, 0.12 * Math.sin(i * 2.1) + (1 - f) * 0.9, a + nudge + (1 - f) * (i % 2 ? 0.5 : -0.5)); g.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6); });
  } };
}
