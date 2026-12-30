"""Ce que dit Claude → le son de sa voix. Les mots de la bulle et sa bouche suivent les mêmes syllabes que src/render/claude.ts.
Deux voix : « marmonne » (un seul marmonnement grave et court par réplique, choisi le 28 déc.) et « notes » (quelques notes
douces, accordées à la musique avec `ton`). Pas un son par syllabe : ça agace."""
import os, random, re, unicodedata

KIT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../src/media/sfx-kit.ts")).read()
DUR = {k: float(d) for k, d in re.findall(r'"(bot-[mq]\d)": \{ at: 0, dur: ([\d.]+)', KIT)}
GAMME = [0, 2, 4, 7, 9, 12]
_dit = []


def mots(texte):
    """les mots d'une réplique ; un « ? » ou un « ! » reste avec le sien (comme wordsIn, src/render/claude.ts)"""
    return [w for w in re.sub("« ", "«\u00a0", re.sub(r" ([?!:;»])", "\u00a0\\1", texte.replace("\n", " ").strip())).split(" ") if w]


def syllabes(texte, vitesse=1.0):
    out, t = [], .1
    for w, mot in enumerate(mots(texte)):
        nu = "".join(c for c in unicodedata.normalize("NFD", mot) if not unicodedata.combining(c)).lower()
        vs = re.findall(r"[aeiouy]+", nu) or (["o", "a"] if re.search(r"\d", mot) else ["e"])
        for v in vs[:5]:
            out.append((t, w, v[0])); t += .108 / vitesse
        t += (.24 if re.search(r"[.!?…]$", mot) else .13 if re.search(r"[,;:]$", mot) else .018) / vitesse
    return out


def duree(texte, vitesse=1.0):
    s = syllabes(texte, vitesse); return s[-1][0] + .16 if s else 0


def cues(texte, debut, db=-19.0, vitesse=1.0, humeur=0.0, voix="marmonne", ton=0):
    """humeur > 0 : un peu plus aigu ; ton : demi-tons entre la et la tonique de la musique (« notes »)"""
    r = random.Random(texte); g = lambda d: round(10 ** ((d + 1.94) / 20), 3); q = texte.rstrip().endswith("?")
    if voix == "marmonne":
        vise = min(1.75, .62 * duree(texte, vitesse)); c = [k for k in DUR if k.startswith("bot-q") == q and k not in _dit[-3:]] or [k for k in DUR if k.startswith("bot-q") == q]
        k = min(c, key=lambda k: abs(DUR[k] - vise)); _dit.append(k)
        return [{"kind": k, "t": round(debut + .06, 3), "gain": g(db), "rate": round(1 + .07 * humeur + r.uniform(-.025, .025), 3)}]
    deb, vus = [], set()
    for t, w, _ in syllabes(texte, vitesse):
        if w not in vus: vus.add(w); deb.append(t)
    deb = deb[:5]; n = len(deb); i = r.choice([3, 4]); suite = []
    for k in range(n): suite.append(i); i = max(0, min(5, i + r.choice([-2, -1, 1] if not q else [-1, 1, 1])))
    suite[-1] = 4 if q else 0
    return [{"kind": "bot-n1", "t": round(debut + t, 3), "gain": g(db + (0 if k else 1)), "rate": round(2 ** ((GAMME[d] + ton) / 12), 3)} for k, (t, d) in enumerate(zip(deb, suite))]
