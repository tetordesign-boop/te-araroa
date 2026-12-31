// Day 8's two objects in real 3D: a brass compass that has lost the north, and the ground of the mineral belt as a block of a game
// (rust-red rock, golden tussock, no tree, him walking on it). Built when first needed, drawn by toy3d.ts's renderer.

import * as T from "three";
import { archivo, setFace as face } from "./faces";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const rnd = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const k = document.createElement("canvas"); k.width = w; k.height = h; draw(k.getContext("2d")!); const x = new T.CanvasTexture(k); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 8; return x;
}
const bounce = (q: number, w = 14, d = 6.5) => (q <= 0 ? 0 : 1 - Math.exp(-d * q) * Math.cos(w * q));

export interface Compass { t: number; /** the needle, rad (0: up the dial) */ needle: number; /** 0..1: the north is found */ found: number }
export interface Biome { t: number }
export interface Scene8<P> { scene: T.Scene; cam: T.PerspectiveCamera; at(p: P): void }

// ------------------------------------------------------------------ the compass
export function compass(env: T.Texture): Scene8<Compass> {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 40), g = new T.Group(); scene.environment = env; scene.environmentIntensity = 1.0; scene.add(g);
  const add = (to: T.Object3D, geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; to.add(o); return o; };
  const brass = new T.MeshPhysicalMaterial({ color: "#E8A53A", metalness: 1, roughness: 0.24, clearcoat: 0.5 }), dark = new T.MeshPhysicalMaterial({ color: "#1A212E", roughness: 0.5 }), steel = new T.MeshPhysicalMaterial({ color: "#F2F5F9", metalness: 0.4, roughness: 0.25, clearcoat: 1 });
  // the case: turned on a lathe, its grooved edge, the ring it hangs by
  const prof = [[0, -0.34], [1.02, -0.34], [1.16, -0.27], [1.2, -0.14], [1.2, 0.1], [1.15, 0.2], [1.06, 0.23], [1.0, 0.19], [0.985, 0.1]].map(([x, y]) => new T.Vector2(x, y)); add(g, new T.LatheGeometry(prof, 90), brass);
  for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, o = add(g, new T.BoxGeometry(0.035, 0.2, 0.05), brass, Math.cos(a) * 1.2, -0.02, Math.sin(a) * 1.2); o.rotation.y = -a; }
  add(g, new T.CylinderGeometry(0.09, 0.09, 0.2, 20), brass, 0, -0.02, -1.27).rotation.x = Math.PI / 2; const loop = add(g, new T.TorusGeometry(0.2, 0.042, 14, 40), brass, 0, -0.02, -1.52); loop.rotation.x = Math.PI / 2 - 0.25;
  // the dial
  const dial = picture(1024, 1024, (c) => {
    c.fillStyle = "#FBF5E6"; c.fillRect(0, 0, 1024, 1024); c.translate(512, 512); c.strokeStyle = "#1A212E"; c.fillStyle = "#1A212E"; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 452, 0, 7); c.stroke();
    for (let i = 0; i < 72; i++) { const big = i % 6 === 0; c.save(); c.rotate((i / 72) * Math.PI * 2); c.lineWidth = big ? 12 : 5; c.beginPath(); c.moveTo(0, -452); c.lineTo(0, big ? -396 : -424); c.stroke(); c.restore(); }
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 176 : 290; c.save(); c.rotate((i / 8) * Math.PI * 2); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -r); c.lineTo(s * 46, -46); c.lineTo(0, 0); c.closePath(); c.fillStyle = s > 0 ? (i ? "#33405A" : "#FF6B12") : i ? "#C9CFDA" : "#FFB680"; c.fill(); } c.restore(); }
    c.textAlign = "center"; c.textBaseline = "middle"; ["N", "E", "S", "O"].forEach((s, i) => { c.save(); c.rotate((i * Math.PI) / 2); c.translate(0, -342); c.rotate((-i * Math.PI) / 2); face(c, `900 104px ${archivo(110)}`); c.fillStyle = i ? "#1A212E" : "#E4500A"; c.fillText(s, 0, 6); c.restore(); });
  });
  const face0 = add(g, new T.CircleGeometry(0.985, 80), new T.MeshPhysicalMaterial({ map: dial, roughness: 0.65 }), 0, 0.02, 0); face0.rotation.x = -Math.PI / 2;
  // the needle, on its pin
  const n = new T.Group(); n.position.y = 0.12; g.add(n); const half = (s: number) => { const q = new T.Shape(); q.moveTo(-0.11, 0); q.lineTo(0, s * 0.8); q.lineTo(0.11, 0); q.closePath(); const e = new T.ExtrudeGeometry(q, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 }); e.rotateX(-Math.PI / 2); return e; };
  const red = new T.MeshPhysicalMaterial({ color: "#FF3B1F", roughness: 0.25, clearcoat: 1, emissive: "#FF2A00", emissiveIntensity: 0.15 }); add(n, half(1), red); add(n, half(-1), steel); add(n, new T.CylinderGeometry(0.075, 0.09, 0.09, 28), brass, 0, 0.05, 0); add(n, new T.SphereGeometry(0.04, 18, 12), dark, 0, 0.1, 0);
  // the glass
  const glass = add(g, new T.SphereGeometry(1.9, 60, 20, 0, Math.PI * 2, 0, 0.545), new T.MeshPhysicalMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.13, roughness: 0.03, clearcoat: 1, envMapIntensity: 2.4, depthWrite: false }), 0, -1.45, 0); glass.castShadow = false;
  const halo = add(g, new T.TorusGeometry(1.03, 0.03, 12, 90), new T.MeshBasicMaterial({ color: "#58F07A", transparent: true, opacity: 0 }), 0, 0.24, 0); halo.rotation.x = Math.PI / 2; halo.castShadow = false;
  const key = new T.DirectionalLight("#FFF4E0", 2.4); key.position.set(-2.4, 5, 2.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 }); scene.add(key); const rim = new T.DirectionalLight("#9CC4FF", 1.2); rim.position.set(3, 2, -4); scene.add(rim);
  return { scene, cam, at(p) {
    const mad = 1 - p.found, t = p.t; cam.position.set(0, 5.1, 3.9); cam.lookAt(0, -0.05, -0.12); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const k = Math.max(0.001, bounce(t, 13, 7)); g.scale.setScalar(k); g.rotation.set(0.05 * Math.sin(t * 2.1) + 0.05 * mad * Math.sin(t * 9), 0.05 * mad * Math.sin(t * 11), 0.06 * Math.sin(t * 1.7) + 0.05 * mad * Math.sin(t * 13));
    n.rotation.set(0.06 * mad * Math.sin(t * 17), -p.needle, 0.05 * mad * Math.sin(t * 21)); red.emissiveIntensity = 0.15 + 0.5 * p.found; (halo.material as T.MeshBasicMaterial).opacity = clamp(p.found * 1.4);
  } };
}

// ------------------------------------------------------------------ the ground of the mineral belt
export function biome(env: T.Texture): Scene8<Biome> {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 60), g = new T.Group(); scene.environment = env; scene.environmentIntensity = 0.95; scene.add(g);
  const box = new T.BoxGeometry(1, 1, 1), N = 9, M = new T.Matrix4(), Q = new T.Quaternion(), col = new T.Color(), cubes: { x: number; y: number; z: number; s: [number, number, number]; c: string; d: number }[] = [], h = (x: number, z: number) => Math.round(1.1 + 0.9 * Math.sin(x * 0.7 + 0.6) + 0.8 * Math.cos(z * 0.62 - 0.4));
  const rock = ["#A4502C", "#B9623A", "#8C4326", "#7B4A38"], grass = ["#D9A93F", "#C9932F", "#E6BC57", "#B98A34"], path = "#C9B596";
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = i - 4, z = j - 4, top = h(x, z), way = Math.abs(z - Math.round(1.2 * Math.sin(x * 0.55))) < 1, d = 0.02 * (Math.abs(x) + Math.abs(z)) + 0.05 * rnd(i, j);
    for (let y = -2 - Math.round(rnd(i * 9 + j, 3)); y <= top; y++) cubes.push({ x, y, z, s: [1, 1, 1], c: y === top ? (way ? path : grass[Math.floor(rnd(i * 9 + j, 1) * 4)]) : rock[Math.floor(rnd(i * 31 + j * 7 + y, 2) * 4)], d });
    // (tussock: thin blades; a few bare stones; not one tree)
    if (!way) for (let b = 0; b < 5; b++) { const r = rnd(i * 81 + j * 9 + b, 5); if (r < 0.35) continue; cubes.push({ x: x + (rnd(i * 9 + j, b + 10) - 0.5) * 0.8, y: top + 0.5 + r * 0.42, z: z + (rnd(i * 9 + j, b + 20) - 0.5) * 0.8, s: [0.1, 0.5 + r * 0.75, 0.1], c: grass[b % 4], d: d + 0.12 }); }
    if (!way && rnd(i * 9 + j, 7) > 0.86) cubes.push({ x, y: top + 0.72, z, s: [0.62, 0.45, 0.56], c: "#6E6A66", d: d + 0.15 });
  }
  const mesh = new T.InstancedMesh(box, new T.MeshPhysicalMaterial({ roughness: 0.82 }), cubes.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; cubes.forEach((q, i) => mesh.setColorAt(i, col.set(q.c))); g.add(mesh);
  // him: cap, rucksack, sticks
  const him = new T.Group(); g.add(him); const part = (c: string, x: number, y: number, z: number, a: number, b: number, d: number, to: T.Object3D = him) => { const o = new T.Mesh(box, new T.MeshPhysicalMaterial({ color: c, roughness: 0.7 })); o.position.set(x, y, z); o.scale.set(a, b, d); o.castShadow = true; to.add(o); return o; };
  part("#3E4A5C", 0, 1.05, 0, 0.5, 0.75, 0.62); part("#E7B493", 0.03, 1.72, 0, 0.5, 0.5, 0.5); part("#2F7F8C", 0, 1.98, 0, 0.58, 0.18, 0.58); part("#2F7F8C", 0.38, 1.92, 0, 0.3, 0.07, 0.5); part("#1B1F2A", -0.44, 1.2, 0, 0.42, 0.95, 0.66); part("#FF6B12", -0.44, 1.74, 0, 0.44, 0.16, 0.6);
  const legs = [-0.16, 0.16].map((z) => { const l = new T.Group(); l.position.set(0, 0.7, z); part("#20242E", 0, -0.34, 0, 0.26, 0.68, 0.24, l); part("#F2F2F2", 0.06, -0.66, 0, 0.38, 0.14, 0.26, l); him.add(l); return l; }), arms = [-0.42, 0.42].map((z) => { const l = new T.Group(); l.position.set(0.02, 1.32, z); part("#3E4A5C", 0.12, -0.2, 0, 0.18, 0.5, 0.18, l); part("#C9CFDA", 0.34, -0.62, 0, 0.05, 1.15, 0.05, l); him.add(l); return l; });
  const sun = new T.DirectionalLight("#FFF2D8", 2.9); sun.position.set(-5, 10, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 }); scene.add(sun); const sky = new T.DirectionalLight("#8EBBFF", 1.1); sky.position.set(6, 3, -6); scene.add(sky);
  return { scene, cam, at({ t }) {
    cam.position.set(0, 13.2, 21); cam.lookAt(0, 0.35, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); g.rotation.y = 0.55 + t * 0.42; g.position.y = 0.18 * Math.sin(t * 1.9);
    // (the block builds itself, from the middle out)
    cubes.forEach((q, i) => { const k = Math.max(0.0001, bounce(t - 0.12 - q.d * 1.3, 15, 8)); M.compose(V(q.x, q.y - (1 - Math.min(1, k)) * 2.2, q.z), Q, V(q.s[0] * k, q.s[1] * k, q.s[2] * k)); mesh.setMatrixAt(i, M); }); mesh.instanceMatrix.needsUpdate = true;
    const u = clamp((t - 0.75) / 3.4), x = -3.6 + 7 * u, z = Math.round(1.2 * Math.sin(Math.round(x) * 0.55)), y = h(Math.round(x), z), y1 = h(Math.round(x + 0.5), Math.round(1.2 * Math.sin(Math.round(x + 0.5) * 0.55))), st = u < 1 ? Math.sin(t * 11) : 0; him.visible = t > 0.55; him.scale.setScalar(Math.max(0.001, bounce(t - 0.55, 15, 8) * 0.98)); him.position.set(x, Math.max(y, y1) + 0.5 + 0.09 * Math.abs(st), z); legs.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * 0.55 * st; }); arms.forEach((l, i) => { l.rotation.z = (i ? -1 : 1) * 0.4 * st + 0.2; });
  } };
}
