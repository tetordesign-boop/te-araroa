"""Habiller une vidéo d'Ewan : sous-titres, Claude, scènes, sons, musique → le fichier que Rushs récupère.
Tous les temps donnés ici sont ceux de SA vidéo (s) ; les pauses décalent la suite toutes seules (T()). Pendant une pause,
on écrit T(at) + n secondes, ou P(at, n)."""
import json, os, re, sys, uuid, wave
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import musique, parle

KIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/media/sfx-kit.ts")).read()
SONS = set(re.findall(r'^\s*"([a-z0-9-]+)":', KIT, re.M))
FX = re.findall(r'"(\w+)"', re.search(r"export const FX[^=]*= \[(.*?)\]", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/render/mots.ts")).read())[1])
# un bruit discret pour les mots qui jouent (nom, retard, dB)
BRUITS = {"eau": ("props-splash", .05, -23), "lourd": ("impact-medium-soft", .17, -17), "casse": ("impact-medium-soft", .02, -18), "tombe": ("notification-failure-deflate", .4, -25), "brille": ("shimmer-short-soft", .15, -25), "froid": ("shimmer-short-soft", .1, -27), "compte": ("data-countup-short", 0, -22), "tampon": ("impact-medium-soft", .06, -18), "vite": ("whoosh-fast-soft", .08, -20)}
# Claude parle familier, sans insultes (Ewan, 29 déc.) : un gros mot est rare (un par vidéo au plus) et toujours masqué
GROS = r"\b(putain|merde|bordel|chi(?:er|ant|asse)|conn?(?:ard|asse|erie)?s?|cul|foutre|gueule|encul\w*|salop\w*|couilles?|bite|fuck\w*|shit\w*|damn|bitch|ass(?:hole)?|bloody)\b"
def masque(texte):
    """« putain » → « p*tain » ; (texte, combien)"""
    n = 0
    def m(x):
        nonlocal n; n += 1; w = x[0]; return re.sub(r"(?<=.)[aeiouy]", "*", w, count=1, flags=re.I)
    return re.sub(GROS, m, texte, flags=re.I), n
gain = lambda db: round(10 ** ((db + 1.94) / 20), 3)


class Vlog:
    def __init__(self, dossier, pauses=()):
        self.d = dossier; self.meta = json.load(open(f"{dossier}/meta.json")); self.dur = self.meta["video"]["duration"]; self.pauses = sorted(pauses)
        with wave.open(f"{dossier}/audio.wav") as w: self.voix = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        self.E = np.array([np.sqrt(np.mean(self.voix[i:i + 160] ** 2) + 1e-12) for i in range(0, len(self.voix), 160)])
        self.subs, self.motion, self.sfx, self.parle, self.piste = [], [], [], [], None; self.voix_claude, self.ton, self.gros = "marmonne", 0, 0; self.brut, self.niv = [], None
        self.longueur = self.dur + sum(p[1] for p in self.pauses)

    # ---- le temps
    def T(self, s): return round(s + sum(l for a, l in self.pauses if s > a + 1e-6), 3)
    def P(self, at, n): return round(at + sum(l for a, l in self.pauses if a < at - 1e-6) + n, 3)

    def mots(self, a, b, ws):
        """le début de chaque mot : les mots d'une phrase étalés sur ses instants sonores, selon leur longueur"""
        fa, fb = int(a * 100), max(int(a * 100) + 1, int(b * 100)); e = self.E[fa:fb]; v = (e > max(np.median(e) * .35, .004)).astype(float); c = np.cumsum(v); tot = c[-1] if len(c) and c[-1] > 0 else 1
        w8 = [max(1, len(re.sub(r"[^\wÀ-ÿ']", "", w))) + 1 for w in ws]; acc = np.cumsum([0] + w8[:-1]) / sum(w8); first = int(np.argmax(v > 0)) if v.any() else 0
        return [round(a + max(first, min(int(np.searchsorted(c, f * tot)), len(e) - 1)) / 100, 2) for f in acc]

    # ---- ce que dit Ewan : "deux ou trois|bouts de *phrase*" ; *orange*, ^plus gros^, !SECOUÉ!
    #      <eau:l'eau> : le mot prend la forme de ce qu'il dit (src/render/mots.ts : eau monte descend dort casse tombe lourd
    #      marche brille froid compte tampon vite cri) ; <pin:mot> avec pins={"mot": (x, y, fin, "anglais")} : son ruban
    #      s'envole et devient une étiquette, jusqu'à `fin` (temps de la vidéo finie) ; look="pile" : une affiche
    #      Un par phrase au plus, et pas à chaque phrase : c'est la surprise qui marche.
    def sub(self, a, b, fr, en, y=None, at=None, pins=None, look=None, bruit=True, tient=0):
        fr = re.sub(r"<(\w+):([^>]*)>", lambda m: f"<{m[1]}:{m[2].strip().replace(' ', chr(160))}>", fr)
        self.brut.append((a, b)); self.parle.append((self.T(a), self.T(a) + b - a)); F, N = [parle.mots(x) for x in fr.split("|")], en.split("|"); assert len(F) == len(N), (fr, en)
        def nu(w):
            m = re.match(r"^([^<]*)<(\w+):([^>]*)>(.*)$", w)
            if m: w = m[1] + m[3] + m[4]
            return re.sub(r"[*^!]", "", w) if re.search(r"[*^]|![^\s]+!", w) else w
        ws = [w for x in F for w in x]; ts = at or self.mots(a, b, [nu(w) for w in ws]); i = 0
        for k, x in enumerate(F):
            t = ts[i:i + len(x)]; fin = ts[i + len(x)] if i + len(x) < len(ts) else b + .22; i += len(x); out = []
            for w, q in zip(x, t):
                o = {"s": nu(w), "t": self.T(q)}; m = re.search(r"!\w[^\s]*!", w) and "boom" or "^" in w and "big" or "*" in w and "hot"
                if m: o["k"] = m
                f = re.search(r"<(\w+):", w)
                if f and f[1] == "pin":
                    x, yy, til, e2 = (pins or {})[o["s"].replace(chr(160), " ")]; o["pin"] = {"x": x, "y": yy, "until": til, "en": e2}; o["k"] = o.get("k", "hot")
                    if bruit: self.son("swish-soft", o["t"] + .5, -22); self.son("pop-small-bubble", o["t"] + .92, -21)
                elif f:
                    assert f[1] in FX, f[1]; o["fx"] = f[1]; br = BRUITS.get(f[1])
                    if br and bruit: self.son(br[0], o["t"] + br[1], br[2])
                out.append(o)
            s = {"id": f"s{len(self.subs)}", "start": max(0, self.T(t[0]) - .03), "end": round(self.T(t[0]) + max(.35, fin - t[0]), 3), "words": out, "en": N[k].strip()}
            if y: s["y"] = y
            if look: s["look"] = look
            if self.subs and self.subs[-1]["end"] > s["start"]: self.subs[-1]["end"] = s["start"]
            self.subs.append(s)
        s["end"] = round(s["end"] + tient, 3)
        for s in self.subs[-len(F):]:
            for w in s["words"]:
                if "fx" in w and s["end"] - w["t"] < .95: print(f"  ! {w['s']!r} n'a que {s['end'] - w['t']:.2f} s pour jouer : fondre deux sous-titres, ou tient=")

    # ---- sa voix à lui (temps de SA vidéo) : chaque phrase ramenée au même volume, le vent ou un moteur baissé
    def egalise(self, cible=-18.0, calme=(), haut=9, bas=-5):
        """après tous les sub(). cible : dB RMS des moments où il parle ; calme : [(début, fin, dB)] pour un bruit de fond trop fort"""
        f = f"{self.d}/audio-mix.wav" if os.path.exists(f"{self.d}/audio-mix.wav") else f"{self.d}/audio.wav"
        with wave.open(f) as w: x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        L = []
        for a, b in sorted(self.brut):
            e = np.array([np.sqrt(np.mean(x[i:i + 320] ** 2) + 1e-12) for i in range(int(a * 16000), int(b * 16000) - 320, 320)]); e = e[e > e.max() * .16]; L.append([a, b, float(np.clip(cible - 20 * np.log10(np.sqrt((e ** 2).mean())), bas, haut))])
        print("voix :", " ".join(f"{a:.0f}s{g:+.0f}" for a, b, g in L)); n = int(self.dur * 50) + 2; c = np.zeros(n); q = np.full(n, np.nan)
        for a, b, g in L: q[max(0, int((a - .12) * 50)):int((b + .15) * 50)] = g
        for a, b, g in calme: q[int(a * 50):int(b * 50)] = g
        i = 0  # (entre deux phrases proches, on glisse de l'une à l'autre ; dans un vrai silence, son volume d'origine)
        while i < n:
            if not np.isnan(q[i]): c[i] = q[i]; i += 1; continue
            j = i
            while j < n and np.isnan(q[j]): j += 1
            c[i:j] = np.linspace(c[i - 1] if i else 0, q[j] if j < n else 0, j - i) if (j - i) / 50 < 1.2 else 0; i = j
        k = np.hanning(9); c = np.convolve(np.pad(c, 4, mode="edge"), k / k.sum(), "valid"); out = [[0.0, round(float(c[0]), 1)]]
        for i in range(1, n):
            if abs(c[i] - out[-1][1]) >= .6 or i == n - 1:
                if i / 50 - out[-1][0] > .05: out.append([round((i - 1) / 50, 2), out[-1][1]])
                out.append([round(i / 50, 2), round(float(c[i]), 1)])
        self.niv = out

    # ---- les sons
    def son(self, kind, t, db=-14.0, rate=None):
        assert kind in SONS, kind
        c = {"id": f"x{len(self.sfx)}", "kind": kind, "t": round(t, 3), "gain": gain(db)}
        if rate: c["rate"] = rate
        self.sfx.append(c)

    # ---- Claude (temps de la vidéo finie). say : (t, fin, français, anglais, {hot, w, humeur, db, speed})
    def claude(self, a, b, x=.24, y=.67, size=1.0, enter="left", leave=None, acts=((0, "idle"),), say=(), bruit=True, **kw):
        L = []
        for t, fin, fr, en, *o in say:
            fr, k1 = masque(fr); en, _ = masque(en); self.gros += k1; o = dict(o[0]) if o else {}; h, db, sp = o.pop("humeur", 0), o.pop("db", None), o.get("speed", 1); need = parle.duree(fr, sp)
            if fin - t < need + .55: print(f"  ! trop court pour lire : {fr!r} ({fin - t:.1f} s, il en faut {need + .55:.1f})")
            if any(x < fin - .1 and q > t + .1 for x, q in self.parle): print(f"  ! deux textes à la fois : {fr!r} pendant qu'Ewan parle. Une mimique sans texte, ou une pause.")
            if db is None: db = -18 if any(x < t + need and y > t for x, y in self.parle) else -13  # plus bas s'il coupe la parole
            L.append({"t": round(t - a, 3), "end": round(fin - a, 3), "fr": fr, "en": en, **o})
            if bruit: self.sfx += [{"id": f"v{len(self.sfx)}-{i}", **c} for i, c in enumerate(parle.cues(fr, t, db, sp, h, self.voix_claude, self.ton))]
        m = {"id": f"c{len(self.motion)}", "kind": "bot", "start": a, "end": b, "x": x, "y": y, "size": size, "enter": enter, "leave": leave or enter, "beats": [{"t": round(q[0] - a, 3) if q[0] else 0, "act": q[1], **({"dir": q[2]} if len(q) > 2 else {})} for q in acts], "lines": L, **kw}
        self.motion.append(m)
        if enter in ("left", "right"):
            for i in range(3): self.son("click-tap-soft", a + .2 + i * .24, -27)   # (ses petits pas, à peine)
        elif enter == "fall": self.son("whoosh-fast-soft", a + .3, -22); self.son("impact-medium-soft", a + .46, -16)
        else: self.son("swish-soft", a + .08, -25)

    def scene(self, kind, a, b, **kw):
        self.motion.append({"id": f"m{len(self.motion)}", "kind": kind, "start": a, "end": b, "x": .5, "y": .5, "size": 1, **kw})
        if kind in ("brief", "tally", "fiche"): self.son("whoosh-medium-soft", a + .28, -14); self.son("boom-hit-soft", a + .5, -13); self.son("reverse-whoosh-short-soft", b, -16)

    # ---- le montage « documentaire » (docs dans la BIBLE) : des plans refaits à partir de son image détourée. plans : des
    #      dict(t, end, look, words, ...) en temps de la vidéo finie ; détourages : [(fichier.mp4, instant de SA vidéo)]
    def doc(self, plans, detourages=(), bruit=True):
        W = []
        for i, s in enumerate(plans):
            ap = plans[i + 1] if i + 1 < len(plans) else None; assert s["end"] > s["t"] and (not ap or ap["t"] >= s["end"] - 1e-6), f"plan {i} : temps"
            if not s.get("en"): print(f"  ! plan {i} sans anglais")
            if s["end"] - s["t"] > 3.6: print(f"  ! plan {i} trop long ({s['end'] - s['t']:.1f} s) : une coupe toutes les 2 à 3 s")
            if s.get("look", "poster") != "object" and any(w.get("front") for w in s.get("words", [])): print(f"  ! plan {i} : un mot devant lui. Jamais sur son visage")
            for w in s.get("words", []): W.append((w["t"], w, s))
            if not bruit: continue
            if s.get("out") == "whip": self.son("whoosh-fast-medium", s["end"] - .02, -19)
            if s.get("out") == "shatter": n = s.get("outLen", .75); self.son("verre-fissure", s["end"] - n, -18); self.son("verre-casse", s["end"] - n * .58, -13); self.son("bass-sub-drop-short", s["end"] - n * .56, -15)
            if s.get("object") == "peaks":
                for k, m in enumerate(s["marks"]): self.son("impact-deep-soft", m + .12, -17 + k, 1.12 - .1 * k)
            if s.get("object") == "island": self.son("whoosh-slow-soft", s["t"] + .3, -21); self.son("shimmer-medium-soft", s["marks"][-1], -24)
        if bruit:
            dernier = -9
            for t, w, s in sorted(W, key=lambda x: x[0]):
                if w.get("to") is not None: self.son("data-countup-short", t, -22); t += w.get("len", .9) * .8
                if t - dernier < .3 or s.get("object") == "peaks" and not w.get("front"): continue
                self.son(*(("click-snap-soft", t, -22) if w.get("front") else ("cinematic-drum-big", t, -15) if s.get("dark") or not self.motion and dernier < 0 else ("boom-hit-medium", t, -17))); dernier = t
        a, b = plans[0]["t"], plans[-1]["end"]; self.motion.append({"id": f"m{len(self.motion)}", "kind": "doc", "start": a, "end": b, "x": .5, "y": .5, "size": 1, "shots": plans})
        self.detourages = getattr(self, "detourages", []) + [{"file": f, "at": x} for f, x in detourages]

    def montre(self, a, b):
        """il montre quelque chose (temps de la vidéo finie) : la musique passe devant dès qu'il se tait, même peu de temps"""
        self.vues = getattr(self, "vues", []) + [(a, b)]

    def explique(self, a, b):
        """une explication à l'écran sans sa voix : la musique reste derrière (Claude qui parle est compté tout seul)"""
        self.explications = getattr(self, "explications", []) + [(a, b)]

    def musique(self, plan, dossier, volume=None, creux=-12.0, devant=4.0):
        """17 dB sous la voix quand il parle ou qu'on explique, 5 dB dessous dans un silence, presque aussi forte que la voix (1 dB
        dessous) quand il montre sans parler : 2,5 s et plus, ou v.montre(a, b) (Ewan, 28 et 30 déc.)"""
        if volume is None:
            f = f"{self.d}/audio.wav"
            if self.niv:
                t, g = zip(*self.niv); y = self.voix * 10 ** (np.interp(np.arange(len(self.voix)) / 16000, t, g) / 20); f = f"{self.d}/voix-egale.wav"
                with wave.open(f, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
            volume = round(musique.lufs(f) + 3 - 5, 1); print("musique à", volume, "LUFS")
        self.piste = (plan, dossier, volume, creux, devant)

    def chanson(self, fichier, titre, parties):
        """un vrai morceau, acheté et envoyé par Ewan, posé sur la musique libre (TikTok seulement). parties : [{"de": s dans le
        morceau, "a": début, "fin": fin, "entree": s, "sortie": s}], 55 s au plus en tout. Seuls les instants et les niveaux partent
        dans le pack : le fichier reste sur son téléphone, il le choisit une fois dans Rushs. JAMAIS de copie dans le dépôt."""
        tot = sum(p["fin"] - p["a"] for p in parties); assert tot <= 55, f"{tot:.0f} s de « {titre} » : 55 au plus"; assert "te-araroa" not in os.path.abspath(fichier), "ce fichier ne doit pas être dans le dépôt"
        self.vrai = (fichier, titre, parties); print(f"« {titre} » : {tot:.1f} s")

    def legende(self, titre, texte, *tags):
        """de quoi la poster (onglet Publier de Rushs) : titre YouTube (100 signes), légende, hashtags sans #. C'est Ewan qui
        parle, à la première personne ; il relit et change ce qu'il veut."""
        assert len(titre) <= 100, f"titre trop long ({len(titre)})"; assert len(texte) <= 2000, "légende trop longue"
        self.post = {"title": titre, "text": texte, "tags": list(tags)}

    def ecrire(self, sortie, nom, note="", titre=None):
        self.sfx.sort(key=lambda c: c["t"]); e = {"pauses": [{"at": a, "len": l} for a, l in self.pauses], "subs": self.subs, "motion": self.motion, "sfx": self.sfx}
        if self.niv: e["voice"] = self.niv
        if getattr(self, "detourages", None): e["mattes"] = self.detourages
        if getattr(self, "post", None): e["post"] = self.post
        else: print("  ! pas de légende pour la poster : v.legende(titre, texte, *tags)")
        if self.piste:
            plan, dos, vol, creux, dev = self.piste; vues, exp = getattr(self, "vues", []), getattr(self, "explications", []); exp = exp + [(m["start"], m["end"]) for m in self.motion if m["kind"] == "bot" and m.get("lines")]; print("la musique passe devant :", musique.niveaux(self.longueur, self.parle, creux, dev, vues, exp)[1]); r = musique.bande(plan, self.longueur, f"{sortie}/{nom}.m4a", dos, self.parle, vol, creux, None, dev, vues, exp); e["music"] = {"file": f"{nom}.m4a", "title": titre or " + ".join(dict.fromkeys(p["m"] for p in plan))}; print("musique", r)
            if getattr(self, "vrai", None):
                f, t, parts = self.vrai; x = musique.lire(f, 22050, 1); d = musique.niveaux(self.longueur, self.parle, creux, dev, vues, exp)[0] + vol
                for p in parts:  # (réglé sur le passage joué, pas sur tout le morceau : un couplet calme sonnerait trop bas)
                    a, b = int((p["a"] - .5) * 200), int(p["fin"] * 200); d[max(0, a):b] -= max(musique.lufs(f, p.get("de", 0), p["fin"] - p["a"]), musique.lufs(f) - 8)
                    if p is parts[-1]: d[b:] = d[b - 1]
                L = [[0.0, round(float(d[0]), 1)]]
                for i in range(10, len(d), 10):  # (des points seulement là où ça bouge)
                    if abs(d[i] - L[-1][1]) >= .5:
                        if i / 200 - L[-1][0] > .06: L.append([round((i - 10) / 200, 2), L[-1][1]])
                        L.append([round(i / 200, 2), round(float(d[i]), 1)])
                e["music"]["song"] = {"title": t, "duration": round(len(x) / 22050, 2), "levels": L, "parts": [{"from": p.get("de", 0), "at": p["a"], "end": p["fin"], "in": p.get("entree", .02), "out": p.get("sortie", .6)} for p in parts]}
        elif getattr(self, "vrai", None): raise SystemExit("v.chanson demande aussi v.musique : la musique libre joue ailleurs, et partout sur les autres réseaux")
        # Claude trop bavard ? (Ewan, 28 déc. : « intervenir un peu moins souvent »)
        ap = [m for m in self.motion if m["kind"] == "bot"]; dit = sum(len(m["lines"]) for m in ap)
        if len(ap) > 2 + self.longueur / 20: print(f"  ! Claude apparaît {len(ap)} fois en {self.longueur:.0f} s : trop")
        if dit > 3 + self.longueur / 15: print(f"  ! Claude dit {dit} répliques : trop")
        if self.gros > 1: print(f"  ! {self.gros} gros mots (masqués) : un au plus par vidéo")
        if dit and not any("maître" in q["fr"].lower() for m in ap for q in m["lines"]): print("  ! il ne dit jamais « maître »")
        json.dump({"kind": "rushs-edit", "app": "Rushs", "v": 1, "note": note, "edit": e}, open(f"{sortie}/{nom}.json", "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"{nom} : {self.longueur:.1f} s, {len(self.subs)} sous-titres, {len(self.motion)} motions, {len(self.sfx)} sons, {os.path.getsize(f'{sortie}/{nom}.json') // 1000} Ko")
