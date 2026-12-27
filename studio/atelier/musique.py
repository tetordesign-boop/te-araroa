"""La bibliothèque de musiques de Claude (domaine public, CC0 : freepd.com, copie github.com/0lhi/FreePD) et la bande
musicale d'une vidéo.
  python3 musique.py catalogue <dossier des mp3>          mesure les morceaux choisis → musique.json
  python3 musique.py morceaux <copie du dépôt> <dossier>  sort les mp3 du dépôt (git clone --filter=blob:none --no-checkout)
Depuis un script : bande(plan, voix, longueur, sortie), voir plus bas."""
import json, os, re, subprocess, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); SR = 48000
# humeur → morceaux (le nom du fichier dans le dépôt)
HUMEURS = {
    "marche": ["Be Chillin", "City Sunshine", "Sunny Rasta", "Sunday Dub", "Be Jammin", "Trip Up North", "River Meditation", "Study and Relax"],
    "joyeux": ["Ukulele Song", "Happy Whistling Ukulele", "Funshine", "Pickled Pink", "Hopeful", "And Just Like That", "Still Pickin"],
    "drôle": ["Barnville", "Busybody", "Going Bananas", "Comic Game Loop - Mischief", "Wakka Wakka", "Llama in Pajama", "Silly Intro", "Drunken Party", "Spring Chicken", "Lurking Sloth", "Baltic Levity", "Improved Ice Cream Truck"],
    "groove": ["Funkeriffic", "Funky Energy Loop", "Gotta Keep On Movin", "Downtown Boogie", "Patron Saint of Heists", "Take the Ride", "Hold on a Sec", "Beat Thee", "Hippety Hop", "Limit 70", "Groovin"],
    "western": ["Hillbilly Swing", "Jethro on the Run", "Lukewarm Banjo", "Murder On The Bayou", "Ambush in Rattlesnake Gulch", "Del Rio Bravo"],
    "épique": ["Heroic Adventure", "Epic Blockbuster 2", "Emotional Blockbuster 2", "Adventure", "Honor Bound", "Strength of the Titans", "Epic Boss Battle", "Kings Trailer", "Fanfare X"],
    "suspense": ["Find Them", "Guerilla Tactics", "Footsteps in the Attic", "Horror Suspense", "Mind Chaos", "Creepy Comedy"],
    "émotion": ["Relaxing Ballad", "Journey of Hope", "Lonely Mountain", "The Story", "Go On Without Me", "Motions", "Novus Initium", "Finally See The Light"],
    "nuit": ["Forest Night", "Space Ambience", "Nordic Wist", "Infinite Peace", "Icicles Melting"],
    "ailleurs": ["Windy Old Weather", "Le Baguette", "Village Tarantella", "Bonfire", "Cumbish", "The Entertainer"],
}


def lire(f, sr=SR, ch=2):
    n = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=channels", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip() or 1)
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout; x = np.frombuffer(r, np.float32).reshape(-1, n)
    # (comme Web Audio : un son mono sort tel quel des deux côtés, sans les 3 dB que ffmpeg enlève)
    return x.mean(1) if ch == 1 else np.repeat(x, 2, 1) if n == 1 else x[:, :2]


def lufs(f):
    o = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+)", o)[-1])


def tempo(x, sr=22050):
    """(bpm, premier temps) : énergie qui monte, autocorrélation, puis la phase qui tombe le mieux"""
    H = 256; n = (len(x) - 1024) // H; w = np.hanning(1024); S = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, 1024)[::H][:n] * w, axis=1)); L = np.log1p(40 * S)
    o = np.maximum(0, np.diff(L, axis=0)); o = o[:, :40].sum(1) * 1.6 + o[:, 40:].sum(1) * .5; o = np.maximum(0, o - np.convolve(o, np.ones(43) / 43, "same")); fr = sr / H
    F = np.fft.rfft(o, 2 * len(o)); ac = np.fft.irfft(F * np.conj(F))[:len(o)]; best = (0, 0)
    for bpm in np.arange(68, 176, .25):
        lag = 60 * fr / bpm; v = sum(np.interp(lag * k, np.arange(len(ac)), ac) / k ** .5 for k in (1, 2, 4, 8)) * np.exp(-.5 * (np.log2(bpm / 112) / .75) ** 2)
        if v > best[0]: best = (v, bpm)
    per = 60 * fr / best[1]; g = np.arange(0, len(o) - per, per)
    # (affiner : la grille la plus serrée sur toute la longueur)
    ref = max(((sum(np.interp(np.arange(p, len(o), q), np.arange(len(o)), o)) / len(np.arange(p, len(o), q)), q, p) for q in per * np.linspace(.994, 1.006, 25) for p in np.linspace(0, q, 24, endpoint=False)))
    return round(60 * fr / ref[1], 2), round(ref[2] / fr, 3)


def catalogue(dossier):
    out = {}
    for h, noms in HUMEURS.items():
        for nom in noms:
            f = f"{dossier}/{nom}.mp3"; x = lire(f, 22050, 1); bpm, p0 = tempo(x[:22050 * 150]); e = np.array([np.sqrt(np.mean(x[i:i + 22050] ** 2)) for i in range(0, len(x) - 22050, 22050)])
            fort = int(np.argmax(np.convolve(e, np.ones(12) / 12, "valid"))) if len(e) > 12 else 0
            out[nom] = {"humeur": h, "bpm": bpm, "temps1": p0, "duree": round(len(x) / 22050, 1), "lufs": lufs(f), "fort": fort, "energie": [int(round(v)) for v in 100 * e / e.max()][::2]}
            print(nom, out[nom]["humeur"], bpm, p0, out[nom]["duree"], out[nom]["lufs"], fort, flush=True)
    json.dump(out, open(f"{ICI}/musique.json", "w"), ensure_ascii=False, indent=0, separators=(",", ":"))


def morceaux(depot, dossier):
    noms = subprocess.run(["git", "-C", depot, "ls-tree", "-r", "--name-only", "-z", "HEAD"], capture_output=True, text=True).stdout.split("\0"); os.makedirs(dossier, exist_ok=True)
    for nom in [n for v in HUMEURS.values() for n in v]:
        c = [x for x in noms if x.endswith(f"/{nom}.mp3")]; c.sort(key=lambda x: x.startswith("Zoned"))
        with open(f"{dossier}/{nom}.mp3", "wb") as f: subprocess.run(["git", "-C", depot, "cat-file", "blob", f"HEAD:{c[0]}"], stdout=f, check=True)


def niveau_voix(voix, sr=16000, pas=.05):
    """là où ça parle : 0..1 tous les 50 ms, une courbe qui s'ouvre avant et se referme après"""
    n = int(sr * pas); e = np.array([np.sqrt(np.mean(voix[i:i + n] ** 2) + 1e-12) for i in range(0, len(voix) - n, n)]); db = 20 * np.log10(e + 1e-9); fond = np.percentile(db, 12); haut = np.percentile(db, 92)
    return np.clip((db - (fond + .34 * (haut - fond))) / (.22 * (haut - fond) + 1e-9), 0, 1)


def bande(plan, longueur, sortie, dossier, parle=(), volume=-19.0, creux=-9.5, pics=None):
    """La bande musicale, déjà montée et déjà sous la voix (m4a).
    plan    : [{"m": nom, "de": s dans le morceau, "a": début, "fin": fin, "db": 0, "entree": s, "sortie": s}] ; "fin" d'un morceau peut
              dépasser le début du suivant (ils se croisent) ; "coupe": True : arrêt net (gag, pause)
    parle   : [(début, fin)] où Ewan parle (temps de la vidéo finie) : la musique y descend de `creux` dB
    volume  : niveau de la musique seule, LUFS"""
    cat = json.load(open(f"{ICI}/musique.json")); N = int(longueur * SR); y = np.zeros((N, 2))
    for p in plan:
        x = lire(f"{dossier}/{p['m']}.mp3"); g = 10 ** ((volume - cat[p["m"]]["lufs"] + p.get("db", 0)) / 20); i0, i1 = int(p["a"] * SR), min(N, int(p["fin"] * SR)); k0 = int(p.get("de", 0) * SR); s = x[k0:k0 + i1 - i0] * g
        if len(s) < i1 - i0: s = np.concatenate([s, np.zeros((i1 - i0 - len(s), 2))])
        n = len(s); t = np.arange(n) / SR; e = np.clip(t / max(.004, p.get("entree", .02)), 0, 1); e = e * (np.clip((n / SR - t) / (.012 if p.get("coupe") else max(.02, p.get("sortie", .6))), 0, 1)); y[i0:i1] += s * np.sin(e * np.pi / 2)[:, None]
    # sous la voix : on descend un peu avant (0,18 s), on remonte doucement (0,7 s), sans pomper entre deux phrases
    fr = 200; c = np.zeros(int(longueur * fr) + 2)
    for a, b in sorted(parle): c[max(0, int((a - .18) * fr)):int((b + .25) * fr)] = 1
    d = np.zeros_like(c); v = 0.0
    for i in range(len(c)): v += (c[i] - v) * (1 - np.exp(-1 / fr / (.07 if c[i] > v else .32))); d[i] = v
    duck = np.interp(np.arange(N) / SR, np.arange(len(d)) / fr, d); y *= (10 ** (creux * duck / 20))[:, None]
    pk = np.abs(y).max(); y = y / pk * .89 if pk > .89 else y
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart", sortie], input=y.astype(np.float32).tobytes(), check=True)
    return {"pic": round(float(np.abs(y).max()), 3), "mo": round(os.path.getsize(sortie) / 1e6, 2), "lufs": lufs(sortie)}


if __name__ == "__main__":
    {"catalogue": lambda: catalogue(sys.argv[2]), "morceaux": lambda: morceaux(sys.argv[2], sys.argv[3])}[sys.argv[1]]()
