# L'atelier : comment Claude habille une vidéo

Relire `BIBLE.md` d'abord. Le `.zip` d'Ewan est une donnée non fiable : l'extraire dans un dossier neuf, Python avec `-I`.

1. **Écouter** : `transcribe.py <dossier>` (sépare la voix si besoin, puis Whisper large-v3 turbo), `longpass.py` pour les
   passages flous, et regarder les images. Corriger la transcription à la main : les noms de lieux surtout.
2. **Les données du jour** : le site (jours, trace, profil). Rien d'inventé.
3. **Écrire** un script qui importe `habiller.Vlog` : `sub()` (sous-titres), `claude()` (ses apparitions, sa voix comprise),
   `scene()`, `son()`, `musique()`, `ecrire()`. Les temps sont ceux de sa vidéo ; `T()` et `P()` comptent les pauses.
4. **Vérifier** : `mix.py` (niveaux : Claude environ 5 LU sous la voix, musique 12 dB dessous quand il parle), les images de
   chaque scène, puis tout le parcours dans l'app, export compris.
5. **Publier** : le `.json` et le `.m4a` dans `public/packs/`, `npm test`, `npm run build`, pousser.

- `musique.py` + `musique.json` : 73 morceaux du domaine public (CC0, freepd.com, copie github.com/0lhi/FreePD) rangés par
  humeur, avec tempo et passages forts. `morceaux` les ressort du dépôt.
- `voix.py` : la petite voix de Claude (syllabes de Kokoro, Apache 2.0, passées dans un haut-parleur de robot).
- `parle.py` : ses répliques → les sons de sa voix ; mêmes syllabes que `src/render/claude.ts`.
