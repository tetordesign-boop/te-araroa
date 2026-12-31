"""Habiller une vidéo d'Ewan : sous-titres, Claude, scènes, sons, musique → le fichier que Rushs récupère.
Tous les temps donnés ici sont ceux de SA vidéo (s) ; les pauses décalent la suite toutes seules (T()). Pendant une pause,
on écrit T(at) + n secondes, ou P(at, n)."""
import difflib, json, os, re, subprocess, sys, unicodedata, uuid, wave
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import musique, parle

KIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/media/sfx-kit.ts")).read()
SONS = set(re.findall(r'^\s*"([a-z0-9-]+)":', KIT, re.M))
FX = re.findall(r'"(\w+)"', re.search(r"export const FX[^=]*= \[(.*?)\]", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/render/mots.ts")).read())[1])
# un bruit discret pour les mots qui jouent (nom, retard, dB)
ACTS = re.findall(r'"(\w+)"', re.search(r"export const ACTS = \[(.*?)\]", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/render/bot.ts")).read(), re.S)[1])
BRUITS = {"feu": ("whoosh-medium-soft", 0, -20), "glisse": ("swish-soft", .02, -17), "eau": ("props-splash", .05, -23), "lourd": ("impact-medium-soft", .17, -17), "casse": ("impact-medium-soft", .02, -18), "tombe": ("notification-failure-deflate", .4, -25), "brille": ("shimmer-short-soft", .15, -25), "froid": ("shimmer-short-soft", .1, -27), "compte": ("data-countup-short", 0, -22), "tampon": ("impact-medium-soft", .06, -18), "vite": ("whoosh-fast-soft", .08, -20)}
# Claude parle familier, sans insultes (Ewan, 29 déc.) : un gros mot est rare (un par vidéo au plus) et toujours masqué
GROS = r"\b(putain|merde|bordel|chi(?:er|ant|asse)|conn?(?:ard|asse|erie)?s?|cul|foutre|gueule|encul\w*|salop\w*|couilles?|bite|fuck\w*|shit\w*|damn|bitch|ass(?:hole)?|bloody)\b"
def masque(texte):
    """« putain » → « p*tain » ; (texte, combien)"""
    n = 0
    def m(x):
        nonlocal n; n += 1; w = x[0]; return re.sub(r"(?<=.)[aeiouy]", "*", w, count=1, flags=re.I)
    return re.sub(GROS, m, texte, flags=re.I), n
nu_ = lambda w: re.sub(r"[^a-z0-9]", "", "".join(c for c in unicodedata.normalize("NFD", w.lower().replace("œ", "oe").replace("€", "euros")) if not unicodedata.combining(c)))
def calme(dossier, a, b):
    """l'instant le plus silencieux entre a et b : là où une pause ne coupe pas un mot"""
    with wave.open(f"{dossier}/audio.wav") as w: x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    q = np.arange(int(a * 100), int(b * 100)); return round(float(q[np.argmin([np.mean(x[max(0, i * 160 - 800):i * 160 + 800] ** 2) for i in q])]) / 100, 2)
def filtre(f):
    """son 16 kHz, comme src/media/voice.ts le rend"""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-af", "highpass=f=95,highpass=f=95,equalizer=f=2900:t=q:w=0.8:g=3", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout; return np.frombuffer(r, np.float32).copy()
gain = lambda db: round(10 ** ((db + 1.94) / 20), 3)


class Vlog:
    def __init__(self, dossier, pauses=()):
        self.d = dossier; self.meta = json.load(open(f"{dossier}/meta.json")); self.dur = self.meta["video"]["duration"]; self.pauses = sorted(pauses)
        with wave.open(f"{dossier}/audio.wav") as w: self.voix = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        self.E = np.array([np.sqrt(np.mean(self.voix[i:i + 160] ** 2) + 1e-12) for i in range(0, len(self.voix), 160)])
        self.subs, self.motion, self.sfx, self.parle, self.piste = [], [], [], [], None; self.voix_claude, self.ton, self.gros = "marmonne", 0, 0; self.brut, self.niv = [], None; self.vus = set(); self.nets = set()
        self.vrais = json.load(open(f"{dossier}/mots.json")) if os.path.exists(f"{dossier}/mots.json") else []
        if not self.vrais: print("  ! pas de mots.json : lancer entendre.py, sinon les mots tombent à côté")
        self.longueur = self.dur + sum(p[1] for p in self.pauses)

    # ---- le temps
    def T(self, s): return round(s + sum(l for a, l in self.pauses if s > a + 1e-6), 3)
    def P(self, at, n): return round(at + sum(l for a, l in self.pauses if a < at - 1e-6) + n, 3)

    def mots(self, a, b, ws):
        """(début de chaque mot, fin du dernier). Avec mots.json (entendre.py) : le vrai instant de chacun, a et b ne servent qu'à chercher
        au bon endroit. Sans lui : les mots étalés sur les instants sonores de la phrase, selon leur longueur."""
        n = len(ws); lettres = [max(1, len(nu_(w))) for w in ws]
        if self.vrais:
            V = [(i, w, t) for i, (w, t) in enumerate(self.vrais) if a - .9 <= t <= b + .7]; m = len(V); D = np.zeros((n + 1, m + 1)); D[:, 0] = np.arange(n + 1) * .8; D[0] = np.arange(m + 1) * .3
            sim = lambda x, y: 1.0 if x == y else difflib.SequenceMatcher(None, x, y).ratio()
            CH = dict(zip("1 2 3 4 5 6 7 8 9 10".split(), "un deux trois quatre cinq six sept huit neuf dix".split())); tete = [nu_(re.split(r"[ \u00a0]", w)[0]) for w in ws]; pareil = lambda i, y: max(sim(q, y) for q in {nu_(ws[i]), tete[i], CH.get(tete[i], tete[i])} if q)  # (« 9 jours » se dit « neuf »)
            C = [[1.5 * (1 - pareil(i, nu_(v[1]))) + .12 * abs(v[2] - (a + (b - a) * (i + .3) / n)) for v in V] for i in range(n)]
            for i in range(1, n + 1):
                for j in range(1, m + 1): D[i, j] = min(D[i - 1, j - 1] + C[i - 1][j - 1], D[i - 1, j] + .8, D[i, j - 1] + .3)
            i, j, T = n, m, [None] * n
            while i and j:
                if D[i, j] == D[i - 1, j - 1] + C[i - 1][j - 1]: i, j = i - 1, j - 1; T[i] = V[j][2]; self.vus.add(V[j][0])
                elif D[i, j] == D[i - 1, j] + .8: i -= 1
                else: j -= 1
            if any(t is not None for t in T):
                ok = [k for k in range(n) if T[k] is not None]; seul = [ws[k] for k in range(n) if T[k] is None and lettres[k] > 3]
                if seul: print(f"  ? {a:.1f}s sans instant sûr : {' '.join(seul)}")
                for k in range(n):  # (un mot sans instant : entre ses voisins, selon les lettres)
                    if T[k] is None:
                        g, d = [x for x in ok if x < k], [x for x in ok if x > k]; l = lambda x, y: sum(lettres[x:y]) + (y - x)
                        T[k] = T[g[-1]] + (T[d[0]] - T[g[-1]]) * l(g[-1], k) / l(g[-1], d[0]) if g and d else max(a, T[d[0]] - .065 * l(k, d[0])) if d else T[g[-1]] + .065 * l(g[-1], k)
                T = [round(max(0, t - .05), 2) for t in T]; suite = [t for _, t in self.vrais if t > T[-1] + .1]; return T, round(min(suite[0] if suite else self.dur, T[-1] + .16 + .062 * lettres[-1]), 2)
        fa, fb = int(a * 100), max(int(a * 100) + 1, int(b * 100)); e = self.E[fa:fb]; v = (e > max(np.median(e) * .35, .004)).astype(float); c = np.cumsum(v); tot = c[-1] if len(c) and c[-1] > 0 else 1
        w8 = [x + 1 for x in lettres]; acc = np.cumsum([0] + w8[:-1]) / sum(w8); first = int(np.argmax(v > 0)) if v.any() else 0
        return [round(a + max(first, min(int(np.searchsorted(c, f * tot)), len(e) - 1)) / 100, 2) for f in acc], b

    # ---- ce que dit Ewan : "deux ou trois|bouts de *phrase*" ; *orange*, ^plus gros^, !SECOUÉ!
    #      <eau:l'eau> : le mot prend la forme de ce qu'il dit (src/render/mots.ts : eau monte descend dort casse tombe lourd
    #      marche brille froid compte tampon vite cri) ; <pin:mot> avec pins={"mot": (x, y, fin, "anglais")} : son ruban
    #      s'envole et devient une étiquette, jusqu'à `fin` (temps de la vidéo finie) ; look="pile" : une affiche
    #      Un par phrase au plus, et pas à chaque phrase : c'est la surprise qui marche.
    def sub(self, a, b, fr, en, y=None, at=None, pins=None, look=None, bruit=True, tient=0, net=False):
        fr = re.sub(r"<(\w+):([^>]*)>", lambda m: f"<{m[1]}:{m[2].strip().replace(' ', chr(160))}>", fr)
        F, N = [parle.mots(x) for x in fr.split("|")], en.split("|"); assert len(F) == len(N), (fr, en)
        def nu(w):
            m = re.match(r"^([^<]*)<(\w+):([^>]*)>(.*)$", w)
            if m: w = m[1] + m[3] + m[4]
            return re.sub(r"[*^!]", "", w) if re.search(r"[*^]|![^\s]+!", w) else w
        ws = [w for x in F for w in x]; ts, b = (at, b) if at else self.mots(a, b, [nu(w) for w in ws]); a = ts[0]; i = 0
        self.brut.append((a, b)); self.parle.append((self.T(a), self.T(a) + b - a))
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
        if net: self.nets.add(s["id"])  # (il part avec l'image : la suivante montre autre chose, ou son visage)
        for s in self.subs[-len(F):]:
            for w in s["words"]:
                if "fx" in w and s["end"] - w["t"] < .95: print(f"  ! {w['s']!r} n'a que {s['end'] - w['t']:.2f} s pour jouer : fondre deux sous-titres, ou tient=")

    # ---- sa voix à lui (temps de SA vidéo) : chaque phrase ramenée au même volume, le vent ou un moteur baissé
    def egalise(self, cible=-17.0, calme=(), haut=22, bas=-9, force=.92):
        """après tous les sub(). Chaque morceau de phrase au même volume (0,4 s à la fois, sur la voix SEULE : le bruit autour ne compte pas),
        les graves du vent et des moteurs coupés, comme Rushs le fera (src/media/voice.ts). calme : [(début, fin, dB)] quand il se tait dans
        le bruit ; un 4e élément (True) : même s'il commence déjà à parler. Jour 4 : la voix était baissée dans le van à cause du moteur, et des phrases restaient 8 dB trop bas."""
        x = filtre(self.d + "/audio.wav"); f = self.d + "/audio-mix.wav"; r = filtre(f) - x if os.path.exists(f) else np.zeros_like(x); n = int(self.dur * 50) + 2
        e, b2 = [np.array([np.mean(y[i * 320:i * 320 + 320] ** 2) if i * 320 < len(y) else 0 for i in range(n)]) for y in (x, r)]; m = np.zeros(n)
        S = [(t - .06, min(t + .16 + .062 * len(nu_(w)), self.vrais[i + 1][1] if i + 1 < len(self.vrais) else self.dur)) for i, (w, t) in enumerate(self.vrais)] or self.brut
        for a, b in S: m[max(0, int(a * 50)):int(b * 50) + 1] = 1
        # (dans un mot, les creux entre deux syllabes ne comptent pas)
        haute = np.array([e[max(0, i - 15):i + 16].max() for i in range(n)]); m *= (e > haute * .03) & (e > 1e-7); k = np.exp(-.5 * (np.arange(-40, 41) / 10) ** 2); num, den = np.convolve(e * m, k, "same"), np.convolve(m, k, "same")
        q = np.full(n, np.nan); on = den > .35; q[on] = np.clip(force * (cible - 10 * np.log10(num[on] / den[on] + 1e-12)), bas, haut); parole = np.zeros(n, bool)
        for a, b in S: parole[max(0, int((a - .1) * 50)):int((b + .12) * 50) + 1] = True
        q[~parole] = np.nan
        for a, b, g, *tout in calme: i, j = int(a * 50), int(b * 50); q[i:j] = g if tout else np.where(parole[i:j], q[i:j], g)
        c = np.zeros(n); i = 0  # (entre deux phrases proches, on glisse de l'une à l'autre ; dans un vrai silence, son volume d'origine)
        while i < n:
            if not np.isnan(q[i]): c[i] = q[i]; i += 1; continue
            j = i
            while j < n and np.isnan(q[j]): j += 1
            g0, g1 = c[i - 1] if i else (q[j] if j < n else 0), q[j] if j < n else 0
            if (j - i) / 50 < 1.2: c[i:j] = np.linspace(g0, g1, j - i)
            else: d = np.arange(j - i) / 50; c[i:j] = np.where(d < .3, g0 * (1 - d / .3), np.where(d[::-1] < .2, g1 * (1 - d[::-1] / .2), 0))
            i = j
        pic = np.array([np.abs((x + r)[max(0, i * 320 - 960):i * 320 + 1280]).max() if i * 320 < len(x) else 0 for i in range(n)]); trop = c + 20 * np.log10(pic + 1e-6)
        if trop.max() > 4: j = int(trop.argmax()); print(f"  (un choc à {j / 50:.1f} s aurait dépassé de {trop.max():.0f} dB : retenu)")
        c = np.minimum(c, 1 - 20 * np.log10(pic + 1e-6))  # (un choc, un rire : jamais poussé au-delà du plein)
        k = np.hanning(11); c = np.convolve(np.pad(c, 5, mode="edge"), k / k.sum(), "valid"); out = [[0.0, round(float(c[0]), 1)]]
        for pas in (.5, .7, .9, 1.2, 1.6):  # (une longue vidéo : des points un peu plus espacés, Rushs en garde 2000)
            out = out[:1]
            for i in range(1, n):
                if abs(c[i] - out[-1][1]) >= pas or i == n - 1:
                    if i / 50 - out[-1][0] > .05: out.append([round((i - 1) / 50, 2), out[-1][1]])
                    out.append([round(i / 50, 2), round(float(c[i]), 1)])
            if len(out) < 2000: break
        self.niv = out; assert len(out) < 2000; db = lambda z: 10 * np.log10(z + 1e-9); fin = db(e) + c
        for a, b in sorted(self.brut):  # ce qui reste faible ou couvert, phrase par phrase
            i, j = int(a * 50), int(b * 50); w = m[i:j] > 0
            if not w.any(): continue
            v, z = db(np.mean(10 ** (fin[i:j][w] / 10))), db(np.mean(b2[i:j] * 10 ** (c[i:j] / 10)))
            if v < cible - 2.5 or v - z < 12: print(f"  ! voix {a:.1f}-{b:.1f} s : {v:.0f} dB, le bruit {v - z:.0f} dB dessous")

    # ---- les sons
    def son(self, kind, t, db=-14.0, rate=None):
        assert kind in SONS, kind
        c = {"id": f"x{len(self.sfx)}", "kind": kind, "t": round(t, 3), "gain": gain(db)}
        if rate: c["rate"] = rate
        self.sfx.append(c)

    # ---- Claude (temps de la vidéo finie). say : (t, fin, français, anglais, {hot, w, humeur, db, speed, tag, over})
    #      over=True : ses mots au-dessus de sa tête. enter="zip" : en tyrolienne, avec track=[x, y, 1, balancement]×30/s (sa poulie sur un
    #      câble de l'image) et data=[pente du câble] par image (jour 7, /tmp/j7/pistes.py : la ligne du câble trouvée image par image)
    def claude(self, a, b, x=.24, y=.67, size=1.0, enter="left", leave=None, acts=((0, "idle"),), say=(), bruit=True, aparte=False, **kw):
        for q in acts: assert q[1] in ACTS, f"geste inconnu : {q[1]} (src/render/bot.ts)"  # (Rushs le compterait comme « pas connu » et réclamerait une mise à jour)
        L = []
        for t, fin, fr, en, *o in say:
            fr, k1 = masque(fr); en, _ = masque(en); self.gros += k1; o = dict(o[0]) if o else {}; h, db, sp = o.pop("humeur", 0), o.pop("db", None), o.get("speed", 1); need = parle.duree(fr, sp)
            if fin - t < need + .55: print(f"  ! trop court pour lire : {fr!r} ({fin - t:.1f} s, il en faut {need + .55:.1f})")
            if not aparte and any(x < fin - .1 and q > t + .1 for x, q in self.parle): print(f"  ! deux textes à la fois : {fr!r} pendant qu'Ewan parle. Une mimique sans texte, ou une pause.")
            if db is None: db = -18 if any(x < t + need and y > t for x, y in self.parle) else -13  # plus bas s'il coupe la parole
            L.append({"t": round(t - a, 3), "end": round(fin - a, 3), "fr": fr, "en": en, **o})
            if bruit: self.sfx += [{"id": f"v{len(self.sfx)}-{i}", **c} for i, c in enumerate(parle.cues(fr, t, db, sp, h, self.voix_claude, self.ton))]
        m = {"id": f"c{len(self.motion)}", "kind": "bot", "start": a, "end": b, "x": x, "y": y, "size": size, "enter": enter, "leave": leave or enter, "beats": [{"t": round(q[0] - a, 3) if q[0] else 0, "act": q[1], **({"dir": q[2]} if len(q) > 2 else {})} for q in acts], "lines": L, **kw}
        self.motion.append(m)
        if enter in ("left", "right"):
            for i in range(3): self.son("click-tap-soft", a + .2 + i * .24, -27)   # (ses petits pas, à peine)
        elif enter == "sac": pass  # (il sort de son sac : les bruits sont dans le script)
        elif enter == "zip": self.son("zip-in-soft", a + .05, -11); self.son("mechanical-ratchet-light", a + .9, -19)
        elif enter == "fall": self.son("whoosh-fast-soft", a + .3, -22); self.son("impact-medium-soft", a + .46, -16)
        else: self.son("swish-soft", a + .08, -25)

    def presente(self, a, b, fr, en, x=.21, y=.72, size=1.25, acts=None, text=None, **o):
        """sa première apparition, dans chaque vidéo : l'image s'arrête (une pause), il tombe du haut, son nom en gros, une ligne qui dit qui il
        est (Ewan, 30 déc. : « il faut que le Claude s'introduise sinon c'est bizarre »). « Son IA de poche. Il … , je … »"""
        self.claude(a, b, x=x, y=y, size=size, enter="fall", leave="left", acts=acts or [(0, "idle"), (a + .5, "wave"), (a + 1.5, "sly")], **({"text": text} if text else {}), say=[(a + .5, b - .15, fr, en, {"name": True, "w": 660, **o})]); self.son("boom-hit-medium", a + .56, -15)

    def fin(self, a, fr, en, texte="LIEN EN BIO|LINK IN BIO", say=1.0, **o):
        """la carte de fin, la même à chaque vidéo : l'écran passe à l'orange à `a`, LIEN EN BIO, et l'au revoir de Claude"""
        b = self.longueur - .02; self.motion.append({"id": f"m{len(self.motion)}", "kind": "outro", "start": a, "end": b, "x": .5, "y": .335, "size": 1, "text": texte})
        self.son("whoosh-fast-medium", a + .1, -16); self.son("boom-hit-medium", a + .56, -13); self.son("impact-medium-soft", a + .4, -17)
        self.claude(a + .45, b, x=.27, y=.775, size=1.25, enter="left", leave="pop", acts=[(0, "idle"), (a + say, "bow"), (a + say + 1.5, "sly")], say=[(a + say, b - .02, fr, en, {"w": 560, **o})])

    def coeurs(self, a, b, touche=(), reste=5, total=5, nom=None, x=.5, y=.11, size=1.0, bruit=True):
        """ses cœurs, comme dans un jeu : touche = [(instant, combien)] (0.5 : à moitié cassé). Pour les bobos dont il se moque lui-même, jamais
        pour un vrai coup dur."""
        self.motion.append({"id": f"m{len(self.motion)}", "kind": "coeurs", "start": a, "end": b, "x": x, "y": y, "size": size, "from": reste, "to": total, **({"text": nom} if nom else {}), "marks": [round(t - a, 3) for t, _ in touche] or [900], "data": [k for _, k in touche] or [0]})
        if bruit:
            self.son("pop-medium-in", a + .08, -22)
            for t, _ in touche: self.son("verre-fissure", t + .02, -21); self.son("pop-medium-out", t + .03, -17)

    def ticket(self, a, b, titre, lignes, total, tampon=None, x=.27, y=.5, size=1.0):
        """un ticket de caisse qui s'imprime depuis le haut de l'écran ; lignes : ["FRANÇAIS|ENGLISH"], ce qu'on voit ou ce qu'il dit"""
        n = len(lignes); q = [.25 + i * .24 for i in range(n)]; t = q[-1] + .4; self.motion.append({"id": f"m{len(self.motion)}", "kind": "ticket", "start": a, "end": b, "x": x, "y": y, "size": size, "text": titre, "items": lignes, "to": total, **({"sub": tampon} if tampon else {}), "marks": [round(z, 2) for z in q + [t, t + 1.0]]})
        self.son("mechanical-ratchet-light", a + .06, -21)
        for z in q: self.son("mechanical-ratchet-light", a + z, -22)
        self.son("data-countup-short", a + t, -21); self.son("data-number-land", a + t + .5, -17)
        if tampon: self.son("impact-medium-soft", a + t + 1.1, -13)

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

    def musique(self, plan, dossier, volume=None, creux=-13.0, devant=4.0):
        """18 dB sous la voix quand il parle ou qu'on explique, 5 dB dessous dans un silence, presque aussi forte que la voix (1 dB
        dessous) quand il montre sans parler : 2,5 s et plus, ou v.montre(a, b) (Ewan, 28 et 30 déc.)"""
        if volume is None:
            f = f"{self.d}/audio.wav"
            if self.niv:
                t, g = zip(*self.niv); y = filtre(f); y = y * 10 ** (np.interp(np.arange(len(y)) / 16000, t, g) / 20); f = f"{self.d}/voix-egale.wav"
                with wave.open(f, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
            volume = round(musique.lufs(f) + 3 - 5, 1); print("musique à", volume, "LUFS")
        self.piste = (plan, dossier, volume, creux, devant)

    def chanson(self, fichier, titre, parties):
        """un vrai morceau, envoyé par Ewan, posé sur la musique libre (TikTok seulement) ; à appeler une fois par morceau (deux ou trois dans une
        vidéo, ça marche). parties : [{"de": s dans le morceau, "a": début, "fin": fin, "entree": s, "sortie": s}], 59 s au plus EN TOUT
        (TikTok compte une minute de musique sous licence par vidéo, pas par morceau ; au-delà, le son est coupé).
        Seuls les instants et les niveaux partent dans le pack : le fichier reste sur son téléphone, il le choisit une fois dans Rushs, qui le
        reconnaît à sa durée. JAMAIS de copie dans le dépôt."""
        L = self.vrai = (getattr(self, "vrai", None) or []) + [(fichier, titre, parties)]; tot = sum(p["fin"] - p["a"] for _, _, P in L for p in P); assert tot <= 59.3, f"{tot:.0f} s de vrais morceaux : 59 au plus"; assert "te-araroa" not in os.path.abspath(fichier), "ce fichier ne doit pas être dans le dépôt"
        print(f"« {titre} » : {sum(p['fin'] - p['a'] for p in parties):.1f} s ({tot:.1f} s en tout)")

    def legende(self, titre, texte, *tags):
        """de quoi la poster (onglet Publier de Rushs) : titre YouTube (100 signes), légende, hashtags sans #. C'est Ewan qui
        parle, à la première personne ; il relit et change ce qu'il veut."""
        assert len(titre) <= 100, f"titre trop long ({len(titre)})"; assert len(texte) <= 2000, "légende trop longue"
        self.post = {"title": titre, "text": texte, "tags": list(tags)}

    def ecrire(self, sortie, nom, note="", titre=None):
        stops = sorted([self.P(x, 0) for x, _ in self.pauses] + [m["start"] for m in self.motion if m["kind"] == "outro"] + [self.longueur])
        for i, q in enumerate(self.subs):
            if q["id"] in self.nets: continue
            # (le temps de finir de lire, jusqu'au suivant ou jusqu'à la pause)
            lim = min([self.subs[i + 1]["start"] - .02] if i + 1 < len(self.subs) else [self.longueur]); q["end"] = min(q["end"], lim); q["end"] = round(max(q["end"], min([lim, q["end"] + .45] + [z for z in stops if z > q["start"] + .1])), 3)
        oubli = [f"{w}@{t:.1f}" for i, (w, t) in enumerate(self.vrais) if i not in self.vus and not any(a - .1 <= t <= b for a, b in self.brut)]
        if oubli: print("  ? entendu mais pas écrit :", " ".join(oubli))
        ap = [m for m in self.motion if m["kind"] == "bot" and m.get("lines")]
        if ap and not any(l.get("name") or l.get("tag") for l in min(ap, key=lambda m: m["start"])["lines"]): print("  ! Claude parle sans s'être présenté : une arrivée jamais vue, et {\"tag\": \"CLAUDE, SON IA\"} sur sa première réplique")
        if ap and not any(m["kind"] == "outro" for m in self.motion): print("  ! pas de carte de fin : v.fin(...)")
        self.sfx.sort(key=lambda c: c["t"]); e = {"pauses": [{"at": a, "len": l} for a, l in self.pauses], "subs": self.subs, "motion": self.motion, "sfx": self.sfx}
        if self.niv: e["voice"] = self.niv
        if getattr(self, "detourages", None): e["mattes"] = self.detourages
        if getattr(self, "post", None): e["post"] = self.post
        else: print("  ! pas de légende pour la poster : v.legende(titre, texte, *tags)")
        if self.piste:
            plan, dos, vol, creux, dev = self.piste; vues, exp = getattr(self, "vues", []), getattr(self, "explications", []); exp = exp + [(m["start"], m["end"]) for m in self.motion if m["kind"] == "bot" and m.get("lines")]; print("la musique passe devant :", musique.niveaux(self.longueur, self.parle, creux, dev, vues, exp)[1]); r = musique.bande(plan, self.longueur, f"{sortie}/{nom}.m4a", dos, self.parle, vol, creux, None, dev, vues, exp); e["music"] = {"file": f"{nom}.m4a", "title": titre or " + ".join(dict.fromkeys(p["m"] for p in plan))}; print("musique", r)
            if getattr(self, "vrai", None):
                d = musique.niveaux(self.longueur, self.parle, creux, dev, vues, exp)[0] + vol; duree = [round(len(musique.lire(f, 22050, 1)) / 22050, 2) for f, _, _ in self.vrai]; P = sorted(((p, k) for k, (_, _, q) in enumerate(self.vrai) for p in q), key=lambda z: z[0]["a"])
                for i, (p, k) in enumerate(P):  # (réglé sur le passage joué, pas sur tout le morceau : un couplet calme sonnerait trop bas)
                    f = self.vrai[k][0]; a, b = int(max(p["a"] - .5, P[i - 1][0]["fin"] if i else 0) * 200), int(p["fin"] * 200); d[max(0, a):b] -= max(musique.lufs(f, p.get("de", 0), p["fin"] - p["a"]), musique.lufs(f) - 8) - p.get("db", 0)
                    if i == len(P) - 1: d[b:] = d[b - 1]
                L = [[0.0, round(float(d[0]), 1)]]
                for i in range(10, len(d), 10):  # (des points seulement là où ça bouge)
                    if abs(d[i] - L[-1][1]) >= .5:
                        if i / 200 - L[-1][0] > .06: L.append([round((i - 10) / 200, 2), L[-1][1]])
                        L.append([round(i / 200, 2), round(float(d[i]), 1)])
                e["music"]["song"] = {"title": " + ".join(t for _, t, _ in self.vrai), "duration": duree[0], "levels": L, **({"files": [{"title": t, "duration": q} for (_, t, _), q in zip(self.vrai, duree)]} if len(self.vrai) > 1 else {}), "parts": [{"from": p.get("de", 0), "at": p["a"], "end": p["fin"], "in": p.get("entree", .02), "out": p.get("sortie", .6), **({"file": k} if k else {})} for p, k in P]}
        elif getattr(self, "vrai", None): raise SystemExit("v.chanson demande aussi v.musique : la musique libre joue ailleurs, et partout sur les autres réseaux")
        # Claude trop bavard ? (Ewan, 28 déc. : « intervenir un peu moins souvent »)
        ap = [m for m in self.motion if m["kind"] == "bot"]; dit = sum(len(m["lines"]) for m in ap)
        if len(ap) > 2 + self.longueur / 20: print(f"  ! Claude apparaît {len(ap)} fois en {self.longueur:.0f} s : trop")
        if dit > 3 + self.longueur / 15: print(f"  ! Claude dit {dit} répliques : trop")
        if self.gros > 1: print(f"  ! {self.gros} gros mots (masqués) : un au plus par vidéo")
        if dit and not any("maître" in q["fr"].lower() for m in ap for q in m["lines"]): print("  ! il ne dit jamais « maître »")
        json.dump({"kind": "rushs-edit", "app": "Rushs", "v": 1, "note": note, "edit": e}, open(f"{sortie}/{nom}.json", "w"), ensure_ascii=False, separators=(",", ":"))
        print(f"{nom} : {self.longueur:.1f} s, {len(self.subs)} sous-titres, {len(self.motion)} motions, {len(self.sfx)} sons, {os.path.getsize(f'{sortie}/{nom}.json') // 1000} Ko")
