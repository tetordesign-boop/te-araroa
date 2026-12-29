"""Claude en vrai volume (Blender). Usage : python3 modele.py <style figurine|peluche|creature> <sortie.png> [largeur] [echantillons] [pose]
ESSAI du 29 déc. 2026, montré à Ewan en trois versions ; Rushs garde le dessin (src/render/bot.ts) tant qu'il n'a pas choisi.
Besoin : pip install bpy (Python 3.13). SCENE=herbe : soleil et ombre portée ; SCENE=portrait : gros plan.
Unités : 1 = 100 unités du dessin ; sol à z = 0 ; il regarde vers -Y."""
import os, tempfile
import bpy, math, sys, random, numpy as np
from mathutils import Vector, noise, Euler, Matrix
from PIL import Image
STYLE, OUT = sys.argv[1], sys.argv[2]; RES = int(sys.argv[3]) if len(sys.argv) > 3 else 600; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 48; POSE = sys.argv[5] if len(sys.argv) > 5 else "sly"
TEX = os.path.join(tempfile.mkdtemp(), "knit.png")
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; random.seed(3); np.random.seed(3)
HZ = 1.67; RX, RY, RZ, N = .96, .84, .80, 2.25

# ------------------------------------------------------------------ outils
def mesh(name, V, F, mat=None, uv=None, smooth=True, col=None, mw=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F]); m.update()
    o = bpy.data.objects.new(name, m); sc.collection.objects.link(o)
    if uv is not None:
        l = m.uv_layers.new(name="UV"); idx = np.zeros(len(m.loops), np.int32); m.loops.foreach_get("vertex_index", idx); l.data.foreach_set("uv", np.asarray(uv, np.float32)[idx].ravel())
    if col is not None:
        a = m.color_attributes.new("C", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.asarray(col, np.float32).ravel())
    import bmesh; bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free()
    if smooth: m.shade_smooth()
    if mat: m.materials.append(mat)
    if mw is not None: o.matrix_world = mw
    return o
def grid(fn, nu, nv, closed=True):
    """fn(u 0..1, v 0..1) -> point ; tableau (nv+1, nu(+1))"""
    cu = nu if closed else nu + 1; V, UV = [], []
    for j in range(nv + 1):
        for i in range(cu + (1 if closed else 0)): u = i / nu; V.append(fn(u, j / nv)); UV.append((u, j / nv))
    w = cu + (1 if closed else 0); F = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(w - 1)]
    return V, F, UV
def tube(P, R, nu=40, k=14, wr=0):
    """un tuyau le long de points (bezier déjà échantillonné) ; R(t)"""
    P = [Vector(p) for p in P]; n = len(P); T = [(P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized() for i in range(n)]; up = Vector((0, 1, 0)) if abs(T[0].y) < .9 else Vector((1, 0, 0)); A = []
    for i in range(n): s = T[i].cross(up).normalized(); A.append((s, s.cross(T[i]).normalized()))
    V, UV = [], []
    for i in range(n):
        for j in range(nu + 1):
            a = j / nu * 2 * math.pi; q = R(i / (n - 1)); d = A[i][0] * math.cos(a) + A[i][1] * math.sin(a); p = P[i] + d * q
            if wr: p += d * wr * (noise.noise(Vector((d.x * 1.3, d.y * 1.3, i / n * 11))) * .8 + .5 * noise.noise(Vector((d.x * 3, d.z * 3, i / n * 20))))
            V.append(p); UV.append((j / nu, i / (n - 1)))
    F = [(i * (nu + 1) + j, i * (nu + 1) + j + 1, (i + 1) * (nu + 1) + j + 1, (i + 1) * (nu + 1) + j) for i in range(n - 1) for j in range(nu)]
    c0, c1 = len(V), len(V) + 1; V += [P[0], P[-1]]; UV += [(0, 0), (0, 1)]; F += [(c0, j + 1, j) for j in range(nu)] + [(c1, (n - 1) * (nu + 1) + j, (n - 1) * (nu + 1) + j + 1) for j in range(nu)]
    return V, F, UV
def bez(a, b, c, d, n=24): a, b, c, d = map(Vector, (a, b, c, d)); return [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in [i / n for i in range(n + 1)]]
def ball(name, loc, r, mat, seg=64): V, F, UV = grid(lambda u, v: (loc[0] + r[0] * math.cos(2 * math.pi * u) * math.sin(math.pi * v), loc[1] + r[1] * math.sin(2 * math.pi * u) * math.sin(math.pi * v), loc[2] + r[2] * math.cos(math.pi * v)), seg, seg // 2); return mesh(name, V, F, mat, UV)
def srgb(h): h = h.lstrip("#"); return tuple(((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) + (1,)

# ------------------------------------------------------------------ textures : une maille en V, un molleton
def knit():
    n = 128; y, x = np.mgrid[0:n, 0:n] / n; h = np.zeros((n, n))
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            for s, cx in ((1, .27), (-1, .73)):
                dx, dy = x - cx - ox, y - .5 - oy; a = s * .48; u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a); q = 1 - (u / .235) ** 2 - (v / .66) ** 2; h = np.maximum(h, np.sqrt(np.clip(q, 0, 1)) * (.93 + .07 * np.sin(v * 60 + u * 40)))
    Image.fromarray((h * 255).astype(np.uint8)).save(TEX)
knit()

def material(name, color, rough=.6, sheen=0, coat=0, sss=0, sss_r=(1, .3, .3), metal=0, spec=.5, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; I = b.inputs
    I["Base Color"].default_value = srgb(color); I["Roughness"].default_value = rough; I["Metallic"].default_value = metal; I["Specular IOR Level"].default_value = spec
    I["Sheen Weight"].default_value = sheen; I["Sheen Roughness"].default_value = .45; I["Coat Weight"].default_value = coat; I["Coat Roughness"].default_value = .12
    I["Subsurface Weight"].default_value = sss; I["Subsurface Radius"].default_value = sss_r; I["Subsurface Scale"].default_value = .09
    if emit: I["Emission Color"].default_value = srgb(color); I["Emission Strength"].default_value = emit
    return m
def nodes(m): return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes["Principled BSDF"]
def bump_img(m, path, su, sv, strength=.6, dist=.02, shade=.45):
    n, l, b = nodes(m); tc = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (su, sv, 1); im = n.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(path, check_existing=True); im.image.colorspace_settings.name = "Non-Color"
    bu = n.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = strength; bu.inputs["Distance"].default_value = dist; l.new(tc.outputs["UV"], mp.inputs[0]); l.new(mp.outputs[0], im.inputs[0]); l.new(im.outputs[0], bu.inputs["Height"]); l.new(bu.outputs[0], b.inputs["Normal"])
    # le creux entre les mailles est plus sombre
    c = b.inputs["Base Color"].default_value[:]; mx = n.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[6].default_value = tuple(q * (1 - shade) for q in c[:3]) + (1,); mx.inputs[7].default_value = tuple(min(1, q * 1.25) for q in c[:3]) + (1,); l.new(im.outputs[0], mx.inputs[0]); l.new(mx.outputs[2], b.inputs["Base Color"])
def bump_noise(m, scales, vary=.12):
    n, l, b = nodes(m); prev = None; tc = n.new("ShaderNodeTexCoord")
    for sc_, st, di in scales:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = sc_; t.inputs["Detail"].default_value = 4; l.new(tc.outputs["Object"], t.inputs["Vector"]); bu = n.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = st; bu.inputs["Distance"].default_value = di; l.new(t.outputs[0], bu.inputs["Height"])
        if prev: l.new(prev.outputs[0], bu.inputs["Normal"])
        prev = bu
    l.new(prev.outputs[0], b.inputs["Normal"])

SKIN = "#8A3FE8"
skin = {"figurine": lambda: material("peau", SKIN, .38, coat=.25, sss=.12, sss_r=(.6, .3, 1)), "peluche": lambda: material("peau", SKIN, .9, sheen=.6), "creature": lambda: material("peau", "#7E3DD2", .44, coat=.06, sss=.45, sss_r=(1, .35, .55), spec=.6)}[STYLE]()
if STYLE == "creature": bump_noise(skin, [(9, .2, .05), (46, .4, .016), (150, .6, .006)])
if STYLE == "figurine": bump_noise(skin, [(260, .06, .002)])
wool = material("laine", "#1E2026", .95, sheen=.5); bump_img(wool, TEX, 74, 20, .9, .03)
rib = material("cotes", "#1E2026", .95, sheen=.5); bump_img(rib, TEX, 92, 9, .9, .03)
fleece = material("molleton", "#23262D", .95, sheen=.55); bump_noise(fleece, [(420, .5, .004), (90, .25, .006)])
cuffm = material("bord", "#1C1F25", .95, sheen=.4); bump_img(cuffm, TEX, 84, 7, .8, .010)
denim = material("pantalon", "#474D59", .95, sheen=.25); bump_noise(denim, [(300, .4, .004)])
white = material("cuir", "#EFEAE0", .5, coat=.05); bump_noise(white, [(160, .18, .003)])
sole = material("semelle", "#FF7A29", .55); tag = material("etiquette", "#FF6F18", .85, sheen=.2); bump_img(tag, TEX, 40, 26, .35, .004, .15)
paper = material("blanc", "#FFFFFF", .7); cord = material("cordon", "#EDE6D8", .9); bump_img(cord, TEX, 3, 40, .8, .004, .3)
metal = material("metal", "#B9BCC4", .28, metal=1); black = material("noir", "#0B0708", .12, coat=1); bulb = material("boule", "#FFB51F", .18, coat=.8, emit=.35); print_ = material("impression", "#FF7A29", .7)

# ------------------------------------------------------------------ la tête
def sup(d):
    x, y, z = d; k = (abs(x / RX) ** N + abs(y / RY) ** N + abs(z / RZ) ** N) ** (-1 / N); x, y, z = x * k, y * k, z * k; w = 1 - .055 * z / RZ; return x * w, y * w, z
def half(z): q = max(0, 1 - abs(z / RZ) ** N) ** (1 / N) * (1 - .055 * z / RZ); return RX * q, RY * q
smile = [(x, -.41 + .085 * (x / .15) ** 2 - .012 * x / .15) for x in np.linspace(-.15, .15, 40)] if POSE != "open" else None
def head():
    nu, nv = 420, 260; V, F, UV = grid(lambda u, v: (math.cos(2 * math.pi * u) * math.sin(math.pi * v), math.sin(2 * math.pi * u) * math.sin(math.pi * v), math.cos(math.pi * v)), nu, nv); col = []; S = np.array(smile)
    base = np.array(srgb(SKIN)[:3]); pink = np.array(srgb("#F08CC0")[:3]); out = []
    for d in V:
        p = Vector(sup(d)); nrm = Vector((p.x / RX ** 2, p.y / RY ** 2, p.z / RZ ** 2)).normalized(); c = base.copy()
        if p.y < 0:
            dd = np.hypot(S[:, 0] - p.x, S[:, 1] - p.z); q = dd.min(); s = abs(p.x) / .15; w = .017 * (1 - .4 * min(1, s) ** 4); g = math.exp(-(q / w) ** 2); lip = math.exp(-((q - .045) / .022) ** 2); p -= nrm * (.05 * g) ; p += nrm * .012 * lip; c = c * (1 - .86 * g)
            for sx in (-1, 1):
                r = math.hypot((p.x - sx * .60) / .17, (p.z + .22) / .11); k = math.exp(-r * r * 1.1) * (.55 if STYLE != "creature" else .42); c = c * (1 - k) + pink * k
                # le logement des yeux, un pli au-dessus
                e = math.hypot((p.x - sx * .22) / .25, (p.z + .03) / .25); p -= nrm * .035 * math.exp(-e ** 4)
        if STYLE == "creature": p += nrm * .012 * noise.noise(p * 2.1); c = c * (1 + .16 * noise.noise(p * 5.5) + .1 * noise.noise(p * 17))
        out.append(p + Vector((0, 0, HZ))); col.append((*np.clip(c, 0, 1), 1))
    o = mesh("tete", out, F, None, UV, col=col); return o
sk = skin.copy(); sk.name = "peau_tete"; n, l, b = nodes(sk); a = n.new("ShaderNodeVertexColor"); a.layer_name = "C"; l.new(a.outputs[0], b.inputs["Base Color"])
H = head(); H.data.materials.append(sk)
for s in (-1, 1):  # les oreilles
    V, F, UV = grid(lambda u, v: (lambda r, a, t: (s * (.955 + .055 * math.cos(t)), .02 + .07 * math.cos(a) * 1.2 * r, -.09 + .155 * math.sin(a) * r))(math.sin(math.pi * v) * .5 + .5 if v < .5 else 1, 2 * math.pi * u, math.pi * v), 48, 24); 
    o = ball("oreille", (s * .965, .02, HZ - .10), (.085, .115, .155), skin); 
# les yeux : globe, iris, cornée, paupières
OPEN = {"sly": (.30, .16), "idle": (.34, 0), "serve": (.95, -.1), "judge": (.02, .05)}.get(POSE, (.34, 0)); LOOK = {"sly": (.35, -.05), "serve": (.1, .3), "judge": (.3, -.1)}.get(POSE, (0, -.05))
scl = material("sclere", "#F6F1EC", .18, coat=.6, sss=.15, sss_r=(1, .5, .4)); ER = .205
if STYLE == "creature":
    n, l, b = nodes(scl); tc = n.new("ShaderNodeTexCoord"); nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 30; nz.inputs["Detail"].default_value = 8; cr = n.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = .32; cr.color_ramp.elements[0].color = srgb("#E7B9AE"); cr.color_ramp.elements[1].position = .48; cr.color_ramp.elements[1].color = srgb("#F4EEE6"); l.new(tc.outputs["Object"], nz.inputs["Vector"]); l.new(nz.outputs[0], cr.inputs[0]); l.new(cr.outputs[0], b.inputs["Base Color"])
for s in (-1, 1):
    C = Vector((s * .215, -.655, HZ - .035)); aim = Euler((math.radians(LOOK[1] * 55), 0, math.radians(LOOK[0] * 38 - s * 4)))
    M = Matrix.Translation(C) @ aim.to_matrix().to_4x4(); e = ball("oeil", (0, 0, 0), (ER, ER, ER), scl); e.matrix_world = M
    def cap(r0, ang, bulge=0, depth=1.0): return grid(lambda u, v: (lambda t: (r0 * math.sin(t) * math.cos(2 * math.pi * u), -r0 * math.cos(t) - bulge * (1 - v * v), r0 * math.sin(t) * math.sin(2 * math.pi * u)))(ang * v), 72, 16)
    big = STYLE == "creature"
    if big:
        iris = material("iris", "#E8A52B", .3, coat=1); n, l, b = nodes(iris); tc = n.new("ShaderNodeUVMap") if False else n.new("ShaderNodeTexCoord"); sp = n.new("ShaderNodeSeparateXYZ"); l.new(tc.outputs["UV"], sp.inputs[0]); cb = n.new("ShaderNodeCombineXYZ"); mu = n.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; mu.inputs[1].default_value = 34; l.new(sp.outputs[0], mu.inputs[0]); l.new(mu.outputs[0], cb.inputs[0]); m2 = n.new("ShaderNodeMath"); m2.operation = "MULTIPLY"; m2.inputs[1].default_value = 2.2; l.new(sp.outputs[1], m2.inputs[0]); l.new(m2.outputs[0], cb.inputs[1]); nz = n.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 1.6; nz.inputs["Detail"].default_value = 5; l.new(cb.outputs[0], nz.inputs["Vector"]); cr = n.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[0].color = srgb("#7A3B08"); cr.color_ramp.elements[1].position = .7; cr.color_ramp.elements[1].color = srgb("#FFC04A"); l.new(nz.outputs[0], cr.inputs[0]); ed = n.new("ShaderNodeValToRGB"); ed.color_ramp.elements[0].position = .78; ed.color_ramp.elements[0].color = (1, 1, 1, 1); ed.color_ramp.elements[1].position = 1; ed.color_ramp.elements[1].color = (.08, .03, .01, 1); l.new(sp.outputs[1], ed.inputs[0]); mx = n.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1; l.new(cr.outputs[0], mx.inputs[6]); l.new(ed.outputs[0], mx.inputs[7]); l.new(mx.outputs[2], b.inputs["Base Color"])
        V, F, UV = cap(ER * 1.004, .62); mesh("iris", V, F, iris, UV, mw=M); V, F, UV = cap(ER * 1.009, .3); mesh("pupille", V, F, black, UV, mw=M)
        glass = material("cornee", "#FFFFFF", .02); b = glass.node_tree.nodes["Principled BSDF"]; b.inputs["Transmission Weight"].default_value = 1; b.inputs["IOR"].default_value = 1.2; V, F, UV = cap(ER * 1.013, .74, .016); mesh("cornee", V, F, glass, UV, mw=M)
    else: V, F, UV = cap(ER * 1.006, .44); mesh("pupille", V, F, black, UV, mw=M)
    # paupières : deux calottes épaisses, couleur de peau
    def lid(up, edge, tilt):
        R = ER * 1.07; V, F, UV = grid(lambda u, v: (R * math.sin(math.pi / 2 * v) * math.cos(2 * math.pi * u), R * math.sin(math.pi / 2 * v) * math.sin(2 * math.pi * u), R * math.cos(math.pi / 2 * v)), 72, 20)
        o = mesh("paupiere", V, F, skin, UV); so = o.modifiers.new("e", "SOLIDIFY"); so.thickness = .022; so.offset = 1; bv = o.modifiers.new("b", "SUBSURF"); bv.levels = bv.render_levels = 1
        o.matrix_world = Matrix.Translation(C) @ Euler((0, tilt, 0)).to_matrix().to_4x4() @ Euler(((edge if up else math.pi + edge), 0, 0)).to_matrix().to_4x4()
    lid(True, -OPEN[0], s * OPEN[1]); lid(False, .62 if POSE != "sly" else .5, 0)
    # sourcils
    if POSE in ("sly", "judge", "serve"):
        bz = .285 + (.05 if (POSE == "judge" and s > 0) else 0) + (.02 if POSE == "serve" else 0); sl = {"sly": .05, "judge": 0, "serve": -.05}[POSE]; P = []
        for t in np.linspace(-1, 1, 14): x = s * .24 + .115 * t; z = -.035 + bz - .03 * t * t + sl * t * s; d = sup((x, -math.sqrt(max(.01, 1 - (x / RX) ** 2 - (z / RZ) ** 2)) * RY, z)); P.append((d[0], d[1] - .012, d[2] + HZ))
        V, F, UV = tube(P, lambda t: .019 * (math.sin(math.pi * (t * .9 + .05)) ** .5), 12); mesh("sourcil", V, F, material("sourcil", "#1B1230", .9), UV)

# ------------------------------------------------------------------ le bonnet
def cuffz(a): return .215 + .075 * max(-1, min(1, -math.sin(a))) # plus haut devant
def ring(a, z): rx, ry = half(z); return rx * math.cos(a), ry * math.sin(a)
CH, CT = .29, .085
def cuff(u, v):
    a = 2 * math.pi * u; z0 = cuffz(a); t = 2 * math.pi * v; q = 3.2; cx = math.copysign(abs(math.cos(t)) ** (2 / q), math.cos(t)); cz = math.copysign(abs(math.sin(t)) ** (2 / q), math.sin(t)); x, y = ring(a, z0 + .06); r = math.hypot(x, y); k = (r + .035 + CT * .5 * (1 + cx) + .008 * math.cos(a * 92) * max(0, cx) + .012 * noise.noise(Vector((x * 2, y * 2, 4)))) / r
    return x * k, y * k, HZ + z0 + CH * .5 * (1 + cz) + .008 * noise.noise(Vector((x * 3, y * 3, 1)))
V, F, UV = grid(cuff, 736, 40); C1 = mesh("revers", V, F, rib, UV)
def crown(u, v):
    a = 2 * math.pi * u; z0 = cuffz(a) + CH * .72; x, y = ring(a, .30); t = v * math.pi / 2; k = max(0, math.cos(t)) ** .56 * 1.02; h = .76 * math.sin(t) ** .95; sl = .06 * v; fold = .028 * noise.noise(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, v * 2.4))) * math.sin(math.pi * min(1, v * 1.15)) - .035 * math.exp(-((v - .55) / .09) ** 2) * max(0, math.sin(a * 1 + .9)) 
    return x * k * (1 + fold * 1.6) + sl, y * k * (1 + fold * 1.6) + .05 * v, HZ + z0 + (h - (cuffz(a) - .215) * v) + fold * .8
V, F, UV = grid(crown, 480, 120); C2 = mesh("bonnet", V, F, wool, UV)
# l'étiquette tissée, cousue sur le revers
def on_cuff(a, dz, off): z0 = cuffz(a); x, y = ring(a, z0 + .06); r = math.hypot(x, y); k = (r + .035 + CT + off) / r; return Vector((x * k, y * k, HZ + z0 + CH * .5 + dz))
def patch(a0, w, h, off, mat, tri=False, n=20):
    V, F, UV = [], [], []
    for j in range(n + 1):
        for i in range(n + 1): u, v = i / n, j / n; W = (1 - v) if tri else 1; V.append(on_cuff(a0 + (u - .5) * w * W, (v - .5) * h, off + .006 * (1 - max(abs(2 * u - 1), abs(2 * v - 1)) ** 6))); UV.append((u, v))
    F = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)]; o = mesh("etiquette", V, F, mat, UV)
    if not tri: m = o.modifiers.new("e", "SOLIDIFY"); m.thickness = .018
patch(-math.pi / 2 + .42, .31, .17, .022, tag); patch(-math.pi / 2 + .42, .115, .075, .034, paper, True)
# l'antenne
P = [(.06 + .02 * t * t, .05, HZ + 1.21 + .28 * t) for t in np.linspace(0, 1, 8)]; V, F, UV = tube(P, lambda t: .016, 16); mesh("antenne", V, F, metal, UV); ball("boule", (.085, .05, HZ + 1.53), (.075, .075, .075), bulb); V, F, UV = tube([(.06, .05, HZ + 1.16), (.06, .05, HZ + 1.225)], lambda t: .04, 24); mesh("embase", V, F, metal, UV)

# ------------------------------------------------------------------ le hoodie
prof = [(.24, .40), (.30, .435), (.42, .485), (.55, .47), (.70, .42), (.84, .36), (.94, .29), (1.0, .22)]
def bw(z): return float(np.interp(z, [p[0] for p in prof], [p[1] for p in prof]))
def pocket(x, z): # la poche kangourou
    if not .30 < z < .56: return 0
    w = .27 if z < .42 else .27 - .11 * ((z - .42) / .14) ** 1.3; e = min(w - abs(x), z - .30, .56 - z); return max(0, min(1, e / .012))
def torso(u, v):
    a = 2 * math.pi * u; z = .24 + .78 * v; w = bw(z); x, y = w * math.cos(a), w * .84 * math.sin(a); f = .020 * noise.noise(Vector((x * 5, y * 5, z * 3.0))) + .026 * noise.noise(Vector((x * 2.2, y * 2.2, z * 7 + 3))) + .014 * math.sin(z * 34 + 3 * noise.noise(Vector((x * 3, y * 3, z)))) * math.exp(-((z - .33) / .09) ** 2); k = 1 + f / max(.1, w); p = pocket(x, z) if y < 0 else 0
    return x * k, y * k - .026 * p, z + .015 * noise.noise(Vector((x * 4, y * 4, 9)))
V, F, UV = grid(torso, 360, 220); body = mesh("hoodie", V, F, fleece, UV)
V, F, UV = grid(lambda u, v: (lambda a, t: ((.40 + .018 + .022 * math.cos(t) + .006 * math.cos(a * 60)) * math.cos(a), (.40 + .018 + .022 * math.cos(t) + .006 * math.cos(a * 60)) * .84 * math.sin(a), .225 + .055 * math.sin(t)))(2 * math.pi * u, 2 * math.pi * v), 480, 20); mesh("bas", V, F, cuffm, UV)
# la capuche repliée derrière la nuque
def hood(u, v):
    a = 2 * math.pi * u; back = .5 + .5 * math.sin(a); t = 2 * math.pi * v; R = .30 + .14 * back; th = .085 + .075 * back; r = R + th * math.cos(t) * 1.15; f = 1 + .12 * noise.noise(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, v * 3)))
    return r * f * math.cos(a) * 1.12, r * f * .92 * math.sin(a) + .02 - .0 * back, .955 + .02 * back + th * .85 * math.sin(t) * f - .09 * max(0, -math.sin(a)) ** 3
V, F, UV = grid(hood, 200, 60); mesh("capuche", V, F, fleece, UV)
for s in (-1, 1): # les cordons
    P = bez((s * .10, -.335, .90), (s * .115, -.40, .86), (s * .12, -.405, .78), (s * .115 + .01, -.40, .66)); V, F, UV = tube(P, lambda t: .0135, 14); mesh("cordon", V, F, cord, UV); V, F, UV = tube([(s * .115 + .01, -.40, .665), (s * .115 + .01, -.40, .615)], lambda t: .015, 14); mesh("ferret", V, F, metal, UV)
def on_body(x, z, off): w = bw(z); y = -w * .84 * math.sqrt(max(0, 1 - (x / w) ** 2)); return (x, y - off, z)
V, F = [], []; m_ = 14
for j in range(m_ + 1):
    for i in range(m_ + 1): v = j / m_; V.append(on_body((i / m_ - .5) * .17 * (1 - v), .625 + .15 * v, .030))
F = [(j * (m_ + 1) + i, j * (m_ + 1) + i + 1, (j + 1) * (m_ + 1) + i + 1, (j + 1) * (m_ + 1) + i) for j in range(m_) for i in range(m_)]; tr = mesh("balise", V, F, print_); sw = tr.modifiers.new("s", "SHRINKWRAP"); sw.target = body; sw.offset = .004; sw.wrap_method = "PROJECT"; sw.use_project_y = True; sw.use_positive_direction = True; sw.use_negative_direction = True
# bras, poignets, moufles
HANDS = {"sly": [(-.10, -.50, .56), (.12, -.55, .50)], "serve": [(-.10, -.52, .55), (.12, -.52, .53)], "idle": [(-.58, -.12, .44), (.58, -.12, .44)], "judge": [(.16, -.47, .55), (-.18, -.50, .62)]}.get(POSE, [(-.58, -.12, .44), (.58, -.12, .44)])
for s, hnd in zip((-1, 1), HANDS):
    h = Vector(hnd); sh = Vector((s * .33, -.02, .82)); el = Vector((s * .56, -.20, .50)) if POSE != "idle" else Vector((s * .52, -.02, .62)); d = (h - el).normalized(); wr = h - d * .13; P = bez(sh, sh.lerp(el, .75), el.lerp(wr, .15) if POSE != "idle" else el, wr, 60)
    V, F, UV = tube(P, lambda t: .135 - .025 * t + .010 * math.sin(t * 40) * (t ** 2), 72, wr=.030); mesh("manche", V, F, fleece, UV)
    V, F, UV = tube([wr - d * .035 + d * .085 * t for t in np.linspace(0, 1, 10)], lambda t: .098 + .012 * math.sin(math.pi * t), 96); mesh("poignet", V, F, cuffm, UV)
    q = d.to_track_quat("Y", "Z").to_matrix().to_4x4(); o = ball("main", (0, 0, 0), (.115, .135, .105), skin); o.matrix_world = Matrix.Translation(h) @ q; o2 = ball("pouce", (0, 0, 0), (.045, .075, .045), skin); o2.matrix_world = Matrix.Translation(h + Vector((-s * .075, -.05, .06))) @ Euler((.5, 0, s * .6)).to_matrix().to_4x4()
# pantalon et baskets
for s in (-1, 1):
    V, F, UV = tube([(s * .20, 0, .30), (s * .215, 0, .22), (s * .225, -.01, .13)], lambda t: .165 - .012 * t, 64, wr=.02); mesh("jambe", V, F, denim, UV)
    cx, cy = s * .24, -.10
    def outline(a, k=1): x = math.cos(a); y = math.sin(a); r = (abs(x) ** 2.6 + abs(y) ** 2.6) ** (-1 / 2.6); return cx + .165 * r * x * k * (1 - .1 * max(0, y)), cy + .29 * r * y * k
    def sol(u, v): t = 2 * math.pi * v; q = 4; c = math.copysign(abs(math.cos(t)) ** (2 / q), math.cos(t)); z = math.copysign(abs(math.sin(t)) ** (2 / q), math.sin(t)); x, y = outline(2 * math.pi * u, .5 + .5 * c + .02); return x, y, .045 + .045 * z + .02 * max(0, (-(y - cy) / .29) - .6)
    V, F, UV = grid(sol, 96, 40); mesh("semelle", V, F, sole, UV)
    def upper(u, v):
        a = 2 * math.pi * u; x, y = outline(a, .96 * math.cos(v * math.pi / 2) ** .42); f = (y - cy) / .29; top = .15 + .085 * (0.5 + .5 * math.tanh((f + .05) * 4)); return x, y, .075 + top * math.sin(v * math.pi / 2) ** .9
    V, F, UV = grid(upper, 120, 40); mesh("basket", V, F, white, UV)
    V, F, UV = grid(lambda u, v: (lambda x, y: (x, y, .082 + .016 * math.sin(2 * math.pi * v)))(*outline(2 * math.pi * u, .985 + .016 * math.cos(2 * math.pi * v))), 96, 12); mesh("lisere", V, F, white, UV)
    for i in range(3): yy = cy - .055 + .055 * i; zz = .195 + .022 * i; V, F, UV = tube(bez((cx - .085, yy, zz - .028), (cx - .04, yy - .012, zz + .022), (cx + .04, yy + .012, zz + .022), (cx + .085, yy, zz - .028), 14), lambda t: .0115, 10); mesh("lacet", V, F, cord, UV)

# ------------------------------------------------------------------ poils : la fourrure de la peluche, le duvet de la laine
PH = float(os.environ.get('PH', '.5'))
def fur(o, count, length, radius, color, clump_=0, vg=None):
    pm = o.modifiers.new("poils", "PARTICLE_SYSTEM"); p = pm.particle_system.settings; p.type = "HAIR"; p.count = count; p.hair_length = length; p.hair_step = 3; p.render_step = 3; p.root_radius = radius; p.tip_radius = radius * .2; p.radius_scale = 1; p.distribution = 'RAND'; p.use_emit_random = True; p.use_even_distribution = True; p.child_type = "INTERPOLATED" if clump_ else "NONE"; p.brownian_factor = .02 if length > .05 else .008; p.factor_random = .02; p.normal_factor = length * (.13 if clump_ else .3); p.tangent_factor = length * .17 if clump_ else 0; p.tangent_phase = PH
    if clump_: p.child_percent = p.rendered_child_count = clump_; p.clump_factor = .55; p.clump_shape = .1; p.roughness_1 = .012; p.roughness_1_size = .3; p.roughness_2 = .02; p.roughness_endpoint = .03; p.brownian_factor = .012
    if p.hair_length != length: p.hair_length = length
    m = bpy.data.materials.new("poil"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); ou = nt.nodes.new("ShaderNodeOutputMaterial"); hb = nt.nodes.new("ShaderNodeBsdfHairPrincipled"); hb.parametrization = "COLOR"; hb.inputs["Color"].default_value = srgb(color); hb.inputs["Roughness"].default_value = .45; hb.inputs["Radial Roughness"].default_value = .6; hb.inputs["Random Roughness"].default_value = .3; nt.links.new(hb.outputs[0], ou.inputs[0]); o.data.materials.append(m); p.material = len(o.data.materials)
    if vg: pm.particle_system.vertex_group_density = vg; pm.particle_system.vertex_group_length = vg
FU = 1 if RES >= 500 else .5
if STYLE == "peluche":
    g = H.vertex_groups.new(name="poil"); S = np.array(smile)
    for v in H.data.vertices:
        p = v.co; z = p.z - HZ; w = 1.0
        if p.y < 0:
            w *= min(1, max(0, (np.hypot(S[:, 0] - p.x, S[:, 1] - z).min() - .045) / .09))
            for sx in (-1, 1): w *= min(1, max(.0, (math.hypot(p.x - sx * .215, z + .035) - .215) / .10))
        if z > .24: w = 0
        g.add([v.index], w, "REPLACE")
    fur(H, int(36000 * FU), .015, .0030, "#8F4DF5", 18, vg="poil")
    for o in [o for o in sc.objects if o.name.startswith(("oreille", "main", "pouce"))]: fur(o, int(2400 * FU), .010, .0030, "#8F4DF5", 16)
if STYLE == "creature":
    pass
for o, c in ((C1, 16000), (C2, 20000)): fur(o, int(c * FU), .012, .0009, "#2B2E35")

# ------------------------------------------------------------------ lumière et prise de vue
w = bpy.data.worlds.new("ciel"); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]; tc = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); cr = nt.nodes.new("ShaderNodeValToRGB"); mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1
E_ = cr.color_ramp.elements; E_[0].position = 0; E_[0].color = srgb("#3E4A2C"); E_[1].position = 1; E_[1].color = srgb("#5C93E6"); e = E_.new(.47); e.color = srgb("#6E7B54"); e = E_.new(.53); e.color = srgb("#DCEBF5"); nt.links.new(tc.outputs["Generated"], sp.inputs[0]); nt.links.new(sp.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .85
def area(loc, target, size, power, color): d = bpy.data.lights.new("l", "AREA"); d.size = size; d.energy = power; d.color = srgb(color)[:3]; o = bpy.data.objects.new("l", d); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
area((-3.2, -3.6, 4.6), (0, 0, 1.4), 1.3, 330, "#FFF1DC"); area((3.6, 1.8, 3.4), (0, 0, 1.6), 1.6, 260, "#CFE3FF"); area((2.5, -4.5, 1.2), (0, 0, 1.2), 3, 45, "#FFE9D8")
PLEIN = os.environ.get("SCENE") == "herbe"
if PLEIN:
    for o in [o for o in sc.objects if o.type == "LIGHT"]: bpy.data.objects.remove(o)
    d = bpy.data.lights.new("soleil", "SUN"); d.energy = 4.6; d.angle = .009; d.color = srgb("#FFF0D6")[:3]; o = bpy.data.objects.new("soleil", d); sc.collection.objects.link(o); o.rotation_euler = (Vector((0, 0, 0)) - Vector((-2.7, -3.0, 2.9))).to_track_quat("-Z", "Y").to_euler()
    E_[0].color = srgb("#8E9A62"); E_[1].color = srgb("#8A9C78"); E_[2].color = srgb("#CBD3AE"); bg.inputs[1].default_value = 1.0; area((.6, -5, 2.2), (0, 0, 1.4), 3, 60, "#FFF6E8")
    pl = mesh("sol", [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], material("sol", "#7E9A45", 1)); pl.is_shadow_catcher = True
cam = bpy.data.cameras.new("cam"); cam.lens = 85; co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); co.location = (.0, -9.2, 1.75); co.rotation_euler = (Vector((0.02, 0, 1.56)) - co.location).to_track_quat("-Z", "Y").to_euler(); sc.camera = co
if PLEIN: cam.lens = 78; co.location = (0, -8.6, 3.9); co.rotation_euler = (Vector((.16, 0, 1.42)) - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"; c = sc.cycles; c.device = "CPU"; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.max_bounces = 6; c.transparent_max_bounces = 6; sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 1.32);
if PLEIN: cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 47.5; sc.render.resolution_x = int(RES * 1.6); cam.shift_x = .228
if os.environ.get('SCENE') == 'portrait': cam.lens = 135; co.location = (-1.1, -9.2, 2.2); co.rotation_euler = (Vector((0, 0, 1.83)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_y = int(RES * 1.12)
sc.render.film_transparent = True; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.render.image_settings.color_mode = "RGBA"; sc.render.filepath = OUT
import time; t = time.time(); bpy.ops.render.render(write_still=True); print("RENDU", STYLE, round(time.time() - t, 1), "s")
