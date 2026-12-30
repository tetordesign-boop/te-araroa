# Rushs — Ewan coupe et raconte, Claude fait le reste

Une app à part (aucun lien avec le Carnet), en ligne sur `…/te-araroa/studio/`. Elle s'installe sur l'écran d'accueil de
l'iPhone (Safari › Partager › Sur l'écran d'accueil) et s'ouvre hors ligne. Il faut iOS 26 ou plus.

## Le parcours

1. **CapCut** : Ewan coupe et pose sa voix off. Pas de sous-titres, pas de musique.
2. **Nouvelle vidéo → Envoyer à Claude** : un petit `.zip` (sa voix en 16 kHz, une image toutes les 2 s, `meta.json` avec
   le jour du trek et son mot pour Claude), et s'il le veut une petite copie muette de l'image (`petit.mp4`, environ 5 Mo
   par minute) pour le détourer. La vidéo d'origine ne quitte jamais le téléphone.
3. Claude écrit le **pack** (voir `atelier/`) et le met dans `public/packs/<id du projet>.json`, la musique à côté
   (`<id>.m4a`), puis pousse sur `main`.
4. **Récupérer de Claude** : le pack arrive en un tap, la musique est téléchargée et gardée sur le téléphone.
5. **Exporter** : tout est dessiné et mixé sur le téléphone, à la cadence et à la qualité de la vidéo d'origine.

## Ce qu'un pack contient (`src/types.ts`, vérifié dans `src/claude.ts`)

| Champ | Quoi |
| --- | --- |
| `pauses` | `{at, len}` : l'image s'arrête à `at` (temps de la vidéo) pendant `len` s, sa voix attend. Tout le reste est en temps de la vidéo finie. |
| `subs` | les sous-titres, mot par mot (`render/subs.ts`) ; `k` d'un mot : `hot`, `big`, `boom` |
| `motion` | les scènes. `bot` = Claude (`render/claude.ts`, ses gestes dans `render/bot.ts`, la figurine 3D dans `render/figurine.ts`) ; `brief`, `tally`, `fiche` = explications plein écran, `freeze` = il arrête la bande (`render/motion4.ts`) ; plus les scènes de `motion2.ts` et `motion3.ts` |
| `sfx` | des sons de `public/sfx` (`t` = le moment où le son tombe), `rate` = vitesse |
| `music` | un fichier déjà monté et déjà sous la voix |

Une nouvelle scène = une fonction de plus dans un `render/motion*.ts` (tout est fonction du temps : aperçu, défilement et
export donnent la même image). Si le téléphone a une version trop ancienne pour un pack, l'app demande la mise à jour.

## À savoir

- `render/faces.ts` : Safari ignore la largeur d'une police sur un canvas ; chaque largeur d'Archivo est une famille.
- Zone sûre : rien d'important sous 83 % de la hauteur (les boutons d'Instagram et TikTok), rien sur le visage d'Ewan.
- Sons : kit CC0 (wyzowl/sfx-kit) ; voix de Claude : `atelier/voix.py`. Musiques : domaine public (freepd.com).
- Tests : `npm test`, `npm run build`. Le robot de contrôle (branche `bot/qa`) passe l'app dans Chrome et le moteur de Safari.
