"""La bibliothèque de musiques de Claude et la bande musicale d'une vidéo. Que du moderne (demandé par Ewan le 28 déc. :
lo-fi, hip-hop, électro, funk, synthé), instrumental, domaine public (CC0) : HoliznaCC0, Loyalty Freak Music, Soft and Furious,
Twelvety9, Zane Little, Rafael Archangel, Sapio, publiés sur freemusicarchive.org ; copie : github.com/SoundSafari/CC0-1.0-Music.
  python3 musique.py morceaux <dossier du dépôt> <dossier des mp3>   prend seulement les morceaux choisis (clone partiel)
  python3 musique.py catalogue <dossier des mp3>                     les mesure → musique.json
Depuis un script : bande(plan, voix, longueur, sortie), voir plus bas."""
import json, os, re, shutil, subprocess, sys
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__)); SR = 48000
# style → morceaux (« artiste - titre », comme dans le dépôt). lofi : le quotidien, le bivouac ; hip-hop : ça avance ; électro, funk :
# bonne humeur ; synthé : route, nuit ; émotion : les vrais moments ; intense : montée, galère, accéléré
HUMEURS = {
    # (sa playlist, 30 déc. : PNL, yukan, PureSnow, fakemink → cloud ; Chief Keef → trap ; Vidéoclub → pop)
    "cloud": ["Sapio - Introvert", "Sapio - Cry", "Sapio - Dreams Are Better Awake", "Sapio - The End", "Sapio - Irreplaceable", "Rafael Archangel - So Cold", "HoliznaCC0 - Lost In Your Eyes", "Twelvety9 - History", "Twelvety9 - Coming Home"],
    "trap": ["Twelvety9 - Hollow Shield", "HoliznaCC0 - Sad Boi", "Sapio - Boogie", "HoliznaCC0 - Please Don't Go", "HoliznaCC0 - Way Of The Samurai"],
    "pop": ["Soft and Furious - Falling into the game", "Soft and Furious - Passionate Ending", "Soft and Furious - Rumbling Roof", "Soft and Furious - Violet Son", "Twelvety9 - No Escape"],
    "lofi": ["HoliznaCC0 - Mushrooms", "HoliznaCC0 - Kids", "HoliznaCC0 - Spring At Last", "HoliznaCC0 - Sense Of Purpose", "HoliznaCC0 - Vintage", "HoliznaCC0 - Laundry On The Wire", "HoliznaCC0 - Blue Skies", "HoliznaCC0 - Ramen", "HoliznaCC0 - Cellar Door", "HoliznaCC0 - Morning Coffee", "HoliznaCC0 - Something In the Air", "HoliznaCC0 - On Foot", "HoliznaCC0 - Credit Cards", "HoliznaCC0 - Day Trips", "HoliznaCC0 - Relax A While", "HoliznaCC0 - Quiet Houses", "HoliznaCC0 - First Snow", "HoliznaCC0 - Not It (Lofi)", "HoliznaCC0 - Unwind"],
    "hip-hop": ["HoliznaCC0 - Bikini Bottom", "HoliznaCC0 - Legends", "HoliznaCC0 - Remember When", "HoliznaCC0 - Coins", "HoliznaCC0 - Never Giving Up", "HoliznaCC0 - Endless Grind", "HoliznaCC0 - Movement", "HoliznaCC0 - Good Vibes", "HoliznaCC0 - Mercury", "Loyalty Freak Music - Walking Shoes", "Loyalty Freak Music - Sunglasses", "Loyalty Freak Music - Take A Break", "Loyalty Freak Music - Friend to friend", "Rafael Archangel - Distant", "Rafael Archangel - Smoke"],
    "électro": ["HoliznaCC0 - Happy Dance", "HoliznaCC0 - Drama", "HoliznaCC0 - Love Love Love", "HoliznaCC0 - transcendental earth people", "HoliznaCC0 - Lost In The City", "HoliznaCC0 - Lost In Thought", "Soft and Furious - Shake me, Baby", "Soft and Furious - Morph", "Soft and Furious - Granular Dreams", "Twelvety9 - Touch The Sky", "Twelvety9 - Unknown Angel", "Loyalty Freak Music - Talk to me"],
    "funk": ["HoliznaCC0 - Make Funk", "HoliznaCC0 - There Ain't Nothin", "HoliznaCC0 - Make Money", "HoliznaCC0 - Breath", "Loyalty Freak Music - Dance Robot ACTIVATE", "Loyalty Freak Music - Dirty shoes blues", "Loyalty Freak Music - Last Energy For The Day", "Loyalty Freak Music - Monarch of the street", "Zane Little - Midnight Cruiser", "Zane Little - Freeway Fumes", "Zane Little - Drive", "Zane Little - Detour", "Zane Little - Barriers", "Zane Little - Empty Stretch"],
    "synthé": ["HoliznaCC0 - Back In The 80s", "HoliznaCC0 - Retro Synths", "HoliznaCC0 - Night Driving", "HoliznaCC0 - Day Dreams", "HoliznaCC0 - Earth", "Twelvety9 - Memories", "Loyalty Freak Music - Once more with you", "Loyalty Freak Music - Sensual Melancholia"],
    "émotion": ["Soft and Furious - You're no good but I love you", "Soft and Furious - Superconnected sleep", "Soft and Furious - Melancholic Ending", "Soft and Furious - Comfortably loved", "Soft and Furious - Hyper Staying", "Loyalty Freak Music - Hope and Love", "Loyalty Freak Music - Static Shoes", "HoliznaCC0 - Winter Blues", "HoliznaCC0 - Fire Place"],
    "intense": ["HoliznaCC0 - Hard Mode", "HoliznaCC0 - Dear Mr Super Computer", "Twelvety9 - Next Step", "Twelvety9 - N00b (remix)", "Loyalty Freak Music - Let's be serious a second", "Loyalty Freak Music - I'M ON FIRE"],
}


def lire(f, sr=SR, ch=2):
    n = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=channels", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip(", \n") or 1)
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout; x = np.frombuffer(r, np.float32).reshape(-1, n)
    # (comme Web Audio : un son mono sort tel quel des deux côtés, sans les 3 dB que ffmpeg enlève)
    return x.mean(1) if ch == 1 else np.repeat(x, 2, 1) if n == 1 else x[:, :2]


def lufs(f, de=0, duree=None):
    o = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-ss", str(de), *(["-t", str(duree)] if duree else []), "-i", f, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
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
            out[nom] = {"style": h, "bpm": bpm, "temps1": p0, "duree": round(len(x) / 22050, 1), "lufs": lufs(f), "fort": fort, "energie": [int(round(v)) for v in 100 * e / e.max()][::2]}
            print(nom, h, bpm, p0, out[nom]["duree"], out[nom]["lufs"], fort, flush=True)
    json.dump(out, open(f"{ICI}/musique.json", "w"), ensure_ascii=False, indent=0, separators=(",", ":"))


def morceaux(depot, dossier):
    """clone partiel : seuls les morceaux choisis sont téléchargés (environ 500 Mo)"""
    g = lambda *a: subprocess.run(["git", "-C", depot, "-c", "core.quotepath=off", *a], capture_output=True, text=True, check=True).stdout
    if not os.path.isdir(f"{depot}/.git"): subprocess.run(["git", "clone", "-q", "--filter=blob:none", "--no-checkout", "--depth", "1", "https://github.com/SoundSafari/CC0-1.0-Music.git", depot], check=True)
    noms = [n for n in g("ls-tree", "-r", "--name-only", "-z", "HEAD").split("\0") if n.startswith("freemusicarchive.org/")]; nu = lambda n: re.sub(r"(\.mp3)+$", "", n.split("/", 1)[1], flags=re.I); d = {nu(n): n for n in noms}; choix = [n for v in HUMEURS.values() for n in v]
    g("sparse-checkout", "set", "--no-cone", *["/" + re.sub(r"([\[\]*?!#])", r"\\\1", d[n]) for n in choix]); g("checkout", "-q", "HEAD"); os.makedirs(dossier, exist_ok=True)
    for n in choix: shutil.copy(f"{depot}/{d[n]}", f"{dossier}/{n}.mp3")


def niveau_voix(voix, sr=16000, pas=.05):
    """là où ça parle : 0..1 tous les 50 ms, une courbe qui s'ouvre avant et se referme après"""
    n = int(sr * pas); e = np.array([np.sqrt(np.mean(voix[i:i + n] ** 2) + 1e-12) for i in range(0, len(voix) - n, n)]); db = 20 * np.log10(e + 1e-9); fond = np.percentile(db, 12); haut = np.percentile(db, 92)
    return np.clip((db - (fond + .34 * (haut - fond))) / (.22 * (haut - fond) + 1e-9), 0, 1)


def niveaux(longueur, parle, creux=-12.0, devant=4.0, montre=(), explique=(), fr=200):
    """Le volume de la musique au fil du temps, en dB (Ewan, 30 déc. : « quand je montre des choses et que je parle pas, elle
    augmente ; elle baisse quand je parle ou quand il y a des explications »).
    il parle : creux ; une explication sans sa voix : la moitié ; une respiration (moins de 1,4 s) : elle reste basse ; un silence : 0 ; un vrai moment
    d'images (2,5 s et plus, ou v.montre) : devant. Elle est redescendue AVANT qu'il reprenne, et elle remonte sans se presser."""
    n = int(longueur * fr) + 2; bas = sorted((max(0, a), min(longueur, b)) for a, b in parle if b > a); L = []
    for a, b in bas:
        if L and a - L[-1][1] < (.8 if any(x < a and y > L[-1][1] for x, y in montre) else 1.4): L[-1][1] = max(L[-1][1], b)
        else: L.append([a, b])
    c = np.full(n, float(creux)); trous = [(x, y) for x, y in zip([0.0] + [b for _, b in L], [a for a, _ in L] + [longueur]) if y - x > .05]
    for x, y in trous: c[int(x * fr):int(y * fr) + 1] = devant if y - x >= 2.5 or any(p < y and q > x for p, q in montre) else 0.0
    for a, b in explique: i, j = max(0, int((a - .1) * fr)), int((b + .1) * fr); c[i:j] = np.minimum(c[i:j], creux / 2)
    for a, b in L: c[max(0, int((a - .1) * fr)):int((b + .15) * fr)] = creux
    for i in range(1, n): c[i] = min(c[i], c[i - 1] + 17 / fr)
    for i in range(n - 2, -1, -1): c[i] = min(c[i], c[i + 1] + 30 / fr)
    k = np.hanning(int(.16 * fr) | 1); m = len(k) // 2; return np.convolve(np.pad(c, m, mode="edge"), k / k.sum(), "valid"), [(round(x, 2), round(y, 2)) for x, y in trous if y - x >= .8]


def telephone(x):
    """Un haut-parleur de téléphone ne joue presque rien sous 200 Hz : un morceau tout en basses y disparaît. On baisse ses basses d'autant
    qu'on remonte le reste, 6 dB au plus : même force au casque, et on l'entend sur le téléphone. → (son, dB)"""
    from scipy.signal import butter, sosfilt, sosfiltfilt
    m = x.mean(1); r = lambda y: 10 * np.log10(np.mean(y ** 2) + 1e-9); haut = r(sosfilt(butter(2, 250, "high", fs=SR, output="sos"), m)) - r(m); k = float(np.clip((-6 - haut) * .8, 0, 6))
    if k < .5: return x, 0.0
    b = sosfiltfilt(butter(1, 160, "low", fs=SR, output="sos"), x, axis=0); return (x - b * (1 - 10 ** (-1.6 * k / 20))) * 10 ** (k / 20), round(k, 1)


def bande(plan, longueur, sortie, dossier, parle=(), volume=-19.0, creux=-12.0, pics=None, devant=4.0, montre=(), explique=()):
    """La bande musicale, déjà montée et déjà sous la voix (m4a).
    plan    : [{"m": nom, "de": s dans le morceau, "a": début, "fin": fin, "db": 0, "entree": s, "sortie": s}] ; "fin" d'un morceau peut
              dépasser le début du suivant (ils se croisent) ; "coupe": True : arrêt net (gag, pause)
    parle, montre, explique, creux, devant : voir niveaux() (temps de la vidéo finie)
    volume  : niveau de la musique seule, LUFS"""
    cat = json.load(open(f"{ICI}/musique.json")); N = int(longueur * SR); y = np.zeros((N, 2))
    for p in plan:
        x = lire(f"{dossier}/{p['m']}.mp3"); g = 10 ** ((volume - cat[p["m"]]["lufs"] + p.get("db", 0)) / 20); i0, i1 = int(p["a"] * SR), min(N, int(p["fin"] * SR)); k0 = int(p.get("de", 0) * SR); s, tel = telephone(x[k0:k0 + i1 - i0] * g); tel and print(f"  {p['m']} : basses allégées, le reste +{tel} dB pour le téléphone")
        if len(s) < i1 - i0: s = np.concatenate([s, np.zeros((i1 - i0 - len(s), 2))])
        n = len(s); t = np.arange(n) / SR; e = np.clip(t / max(.004, p.get("entree", .02)), 0, 1); e = e * (np.clip((n / SR - t) / (.012 if p.get("coupe") else max(.02, p.get("sortie", .6))), 0, 1)); y[i0:i1] += s * np.sin(e * np.pi / 2)[:, None]
    d, _ = niveaux(longueur, parle, creux, devant, montre, explique); y *= (10 ** (np.interp(np.arange(N) / SR, np.arange(len(d)) / 200, d) / 20))[:, None]
    # les 808 font des pointes : on les retient une par une (5 ms d'avance), sans baisser tout le morceau
    k = 240; h = np.abs(y).max(1); h = np.pad(h, (0, -len(h) % k)).reshape(-1, k).max(1); g = np.minimum(1, .89 / np.maximum(h, 1e-6)); g = np.minimum(np.minimum(g, np.append(g[1:], 1)), np.append(1, g[:-1]))
    for i in range(1, len(g)): g[i] = min(g[i], g[i - 1] + .012)
    y *= np.minimum(np.interp(np.arange(N), np.arange(len(g)) * k + k / 2, g), 1)[:, None]; y = np.clip(y, -.95, .95)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "112k", "-movflags", "+faststart", sortie], input=y.astype(np.float32).tobytes(), check=True)
    return {"pic": round(float(np.abs(y).max()), 3), "mo": round(os.path.getsize(sortie) / 1e6, 2), "lufs": lufs(sortie)}


if __name__ == "__main__":
    {"catalogue": lambda: catalogue(sys.argv[2]), "morceaux": lambda: morceaux(sys.argv[2], sys.argv[3])}[sys.argv[1]]()
