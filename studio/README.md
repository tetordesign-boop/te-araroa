# Rushs — montage automatique sur le téléphone

Une app à part (aucun lien avec le Carnet), en ligne sur `…/te-araroa/studio/`. Elle s'installe sur l'écran
d'accueil de l'iPhone (Safari › Partager › Sur l'écran d'accueil) et marche hors ligne.

Tout se passe sur le téléphone : les rushs y sont copiés (dossier de l'app, sinon base IndexedDB), mesurés,
montés puis exportés en MP4 1080×1920 30 i/s, H.264 + AAC (WebCodecs, via mediabunny ; un encodeur AAC en
WebAssembly prend le relais si le navigateur n'en a pas). Rien n'est envoyé nulle part. Il faut iOS 26 ou plus.

## Le cerveau du montage (`src/brain/`)

- `probe.ts` mesure chaque rush toutes les 0,5 s : mouvement, netteté (variance du laplacien), luminosité, volume.
- `montage.ts` :
  - il place le hook en premier : le moment le plus marquant de tous les rushs (mouvement + son + netteté) ;
  - il raconte ensuite l'histoire dans l'ordre de tournage, chaque rush donnant ses meilleurs moments ;
  - les durées de plan suivent le rythme choisi, et sont des multiples du temps quand il y a une musique ;
  - un zoom lent alterne avant et arrière, avec un flash sur le drop ;
  - il écarte ce qui est flou, tremblé, trop sombre ou brûlé.
- `beats.ts` trouve le tempo d'un morceau : énergie par bandes, autocorrélation, puis ajustement fin de la grille.
  Le départ du morceau est placé sur sa partie la plus forte, calé sur une mesure.

## Ma patte (`src/style.ts`)

Le style commun à toutes les vidéos est versionné, et l'historique permet de revenir en arrière. Depuis la v2 de
décembre 2026, le texte est **mixte**, inspiré de trois shorts qu'Ewan a choisis. Le rendu se fait dans
`src/render/mix.ts`, et on tape le texte ainsi :

| Saisie | Rendu |
| --- | --- |
| petits mots | Poppins 600 en petit (ou en taille normale si la phrase n'a rien d'autre) |
| MAJUSCULES, 3000 | Poppins 800 en gros, avec un dégradé blanc → cuivre |
| `*mot*` | Instrument Serif italique, en couleur d'accent, avec un halo |
| `**mot**` | Archivo très étroit en capitales, en couleur de surlignage, avec un halo |
| `~mot~` | Caveat, en manuscrit |
| `_mot_` | souligné, le trait se dessine quand le mot arrive |
| `/` | retour à la ligne |

À l'écran, les mots arrivent un par un en sortant d'un flou (« Mot à mot »), ou ligne par ligne avec une traînée
(« Glisse »). Les petits mots de liaison d'une même ligne arrivent ensemble. La première ligne d'un titre est là dès
la première image, puisque c'est la couverture.

Le mode « Classique » garde le style de la v1 : une seule police (Archivo) et un contour noir.

## Échanges avec Claude (`src/claude.ts`)

« Envoyer à Claude » partage un petit fichier `*.rushs.json`. Il contient le projet, avec les mesures et les
miniatures de chaque rush, mais pas les vidéos. Claude renvoie l'un de ces deux fichiers, et l'app vérifie
tout avant de l'appliquer :

```json
{ "kind": "rushs-edit", "app": "Rushs", "v": 1, "note": "…", "edit": { "segments": [ … ], "texts": [ … ], "clipVolume": 0.3, "musicVolume": 0.9 } }
{ "kind": "rushs-style", "app": "Rushs", "v": 1, "note": "…", "style": { … champs de Style, partiels acceptés … } }
```

- Un plan (`segment`) : `rushId`, `in`, `out` (en secondes dans le rush), `zoomFrom`, `zoomTo`, `focusX` (de 0
  à 1), `enter` (`cut` | `flash` | `punch` | `whip`).
- Un texte : `kind` (`hook` | `caption` | `label` | `end`), `text` (avec le balisage du tableau ci-dessus),
  `start`, `end` (temps du montage), `x`, `y` (de 0 à 1), `size` (part de la largeur), `anim` (`none` | `pop` |
  `rise` | `type` | `words` | `punch` | `build` | `slide`).

## Développement

```sh
npm ci
npm test        # le cerveau et le tempo
npm run dev
npm run build   # dist/ ; le déploiement du site le copie sous studio/
```

Les scènes `r-studio-*` de `scripts/qa/shots.mjs` importent deux petits rushs et exportent une vidéo en ligne.
