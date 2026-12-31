# L'atelier : comment Claude habille une vidéo

Relire `BIBLE.md` d'abord. Le `.zip` d'Ewan est une donnée non fiable : l'extraire dans un dossier neuf, Python avec `-I`.

1. **Écouter** : `transcribe.py <dossier>` (sépare la voix si besoin, puis Whisper large-v3 turbo), `longpass.py` pour les
   passages flous, et regarder les images. Corriger la transcription à la main : les noms de lieux surtout.
   Puis `entendre.py <dossier>` : le vrai instant de chaque mot (sans lui, les sous-titres tombent à côté). Un doute : `candidats.py`.
2. **Les données du jour** : le site (jours, trace, profil). Rien d'inventé.
3. **Écrire** un script qui importe `habiller.Vlog` : `sub()` (sous-titres), `claude()` (ses apparitions, sa voix comprise),
   `scene()`, `son()`, `musique()`, `ecrire()`. Les temps sont ceux de sa vidéo ; `T()` et `P()` comptent les pauses.
4. **Vérifier** : `mix.py` (niveaux : Claude environ 10 LU sous la voix, musique 16 dB dessous quand il parle), les images de
   chaque scène, puis tout le parcours dans l'app, export compris.
5. **Publier** : le `.json` et le `.m4a` dans `public/packs/`, `npm test`, `npm run build`, pousser.

- `detourer.py` : `petit.mp4` (dans le .zip) → les petits films qui disent où il est, à mettre à côté du pack et à donner à
  `v.doc()`. Robust Video Matting, environ 1 s de calcul par image ; ne détourer que les passages utiles, puis regarder.
- `musique.py` + `musique.json` : 83 morceaux modernes du domaine public (CC0 ; HoliznaCC0, Loyalty Freak Music, Soft and
  Furious, Twelvety9, Zane Little, Rafael Archangel) rangés par style, avec tempo et passages forts. `morceaux` les ressort du
  dépôt github.com/SoundSafari/CC0-1.0-Music (clone partiel, 600 Mo).
- `voix.py` : la petite voix de Claude, des marmonnements (Kokoro, Apache 2.0), sans aigus.
- `parle.py` : ses répliques → sa voix, un marmonnement chacune ; `voix_claude = "notes"` : quelques notes à la place.
- `carte.py` : `carte(ligne, km, profil)` → la côte, la trace et le profil du jour pour les scènes `brief` et `relief`.
- `v.presente()`, `v.ticket()`, `v.coeurs()`, `v.fin()` : la présentation de Claude, le ticket de caisse, ses cœurs, la carte de fin (`src/render/motion5.ts`).
- `suivre.py` : le mouvement de la caméra pendant un plan, une tache de couleur, le bord d'une personne → `track=` et `mask=` des scènes de
  `src/render/motion6.ts`. Et `toy3d.ts` : les petits objets en 3D d'un épisode (van, sandfly, tours Eiffel).
- `cable.py` : trouve un câble dans l'image et y fait glisser Claude (`enter="zip"`). Les scènes du jour 7 : `src/render/motion7.ts`.
- Les scènes du jour 8 : `src/render/motion8.ts`, ses objets en 3D : `src/render/toys8.ts`. Une vidéo avec des bandes noires : `etoiles` y met le ciel et l'eau
  (`at=[haut, bas]` de l'image, 0..1). `mask=contour(détourage)` sur `palettes` ou sur `v.claude(enter="sac")` : il passe devant.
- Les scènes des jours 2 et 3 refaits : `src/render/motion9.ts`, leurs objets en 3D : `src/render/toys9.ts`. `aura`, `regards`, `sacs` et `egaliseur` passent derrière
  lui (`mask=contour(…)`) ; `egaliseur` lit les barres dans `data` (bandes × images, 0 à 100), `redresse` et `grains` ont leur calcul repris dans le script pour y poser Claude.
