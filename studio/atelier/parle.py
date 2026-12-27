"""Ce que dit Claude → les petits sons de sa voix. Les mêmes syllabes que src/render/claude.ts (sa bouche, les mots de la bulle)."""
import math, random, re, unicodedata


def syllabes(texte, vitesse=1.0):
    out, t = [], .1
    for w, mot in enumerate(texte.split()):
        nu = "".join(c for c in unicodedata.normalize("NFD", mot) if not unicodedata.combining(c)).lower()
        vs = re.findall(r"[aeiouy]+", nu) or (["o", "a"] if re.search(r"\d", mot) else ["e"])
        for v in vs[:5]:
            out.append((t, w, v[0])); t += .108 / vitesse
        t += (.24 if re.search(r"[.!?…]$", mot) else .13 if re.search(r"[,;:]$", mot) else .018) / vitesse
    return out


def duree(texte, vitesse=1.0):
    s = syllabes(texte, vitesse); return s[-1][0] + .16 if s else 0


def cues(texte, debut, db=-16.0, vitesse=1.0, humeur=0.0):
    """un son par syllabe ; la mélodie descend sur une phrase, monte sur une question ; humeur > 0 : plus aigu, excité"""
    r = random.Random(texte); s = syllabes(texte, vitesse); mots = texte.split(); out = []; last = ""
    for i, (t, w, v) in enumerate(s):
        fin = next((k for k in range(w, len(mots)) if re.search(r"[.!?…]$", mots[k])), len(mots) - 1); reste = sum(1 for q in s[i:] if q[1] <= fin)
        p = 1 + .05 * math.sin(i * 1.9) + r.uniform(-.035, .035) + humeur * .12
        if mots[fin].endswith("?") and reste <= 3: p += .09 * (4 - reste)
        elif reste <= 2: p -= .06 * (3 - reste)
        if mots[w].isupper() and len(mots[w]) > 2: p += .1
        k = r.choice([x for x in "123" if f"bot-{v}{x}" != last]); last = f"bot-{v}{k}"
        out.append({"kind": last, "t": round(debut + t, 3), "gain": round(10 ** ((db + 1.94) / 20) * (1.12 if reste == 1 else 1), 3), "rate": round(p, 3)})
    return out
