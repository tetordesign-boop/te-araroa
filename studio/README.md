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

## Le dérush (`src/brain/derush.ts`, `src/media/voice.ts`)

Quand Ewan parle dans certains rushs, sa voix porte l'histoire et les autres rushs deviennent du B-roll par-dessus.

- **Parole ou B-roll.** `voice.ts` écoute chaque rush sur le téléphone, sans transcription, et donne une note par dixième de seconde. Une voix proche du micro est nettement au-dessus du bruit de fond du rush, elle met une bonne part de son énergie entre 250 et 3 500 Hz (le vent et les pas en mettent peu), et elle varie au rythme des syllabes, alors qu'une rivière ou un réchaud restent réguliers. Un rush où Ewan parle pendant au moins un quart du temps est « Parole » ; sinon c'est du « B-roll ». Ewan peut corriger rush par rush, dans l'onglet Rushs.
- **Les phrases.** Les blancs, les respirations et les hésitations entre les phrases sautent ; une pause de moins d'une demi-seconde ne coupe pas une phrase. Les phrases s'enchaînent dans l'ordre où elles ont été dites, jusqu'à 3 minutes. Ewan peut retirer une phrase (une prise ratée, une répétition) ou la remettre.
- **L'image.** La voix est la bande-son (`Edit.voice`), et les plans ne sont que l'image. On voit d'abord Ewan face caméra : ses premiers mots font le hook. Ensuite, un B-roll couvre chaque coupe entre deux phrases (un peu avant, plus après), et il n'y a jamais plus de 4,5 s de visage sans plan de coupe. Chaque B-roll est le meilleur moment encore libre, jamais deux fois de suite le même rush. Sans B-roll, une phrase sur deux est un peu plus serrée, pour que la coupe se lise comme une coupe. Une musique reste basse sous la voix.
- Les rushs ajoutés avant le dérush peuvent être réécoutés depuis leur copie sur le téléphone (« Chercher la parole »).

## Ma patte (`src/style.ts`)

Le style commun à toutes les vidéos est versionné, et l'historique permet de revenir en arrière. Depuis la v3 de
décembre 2026, c'est **la DA du site** (« Écran », rendu dans `src/render/ecran.ts`) :

| Texte | Rendu |
| --- | --- |
| Hook, titre de fin | Comme le logo : Archivo italique, très gras et aussi large que possible, en capitales. Le pied de chaque ligne est coupé en tranches, avec un fantôme rouge et un bleu de part et d'autre. |
| … `/` petite ligne | Ce qui suit « / » dans un titre : Michroma espacé, avec un halo phosphore (comme « AVEC MOI » sur le site). |
| `*mot*` dans un titre | En couleur phosphore. |
| Titre de fin | Le point orange du logo à la fin. |
| Sous-titre | Un seul type, sobre et cinématique : Archivo medium tel que tapé, blanc, une ombre douce, un fondu. « / » coupe la ligne, les autres marques sont ignorées. |
| Étiquette du jour | Michroma espacé, le point orange devant. |

Les titres entrent comme un tube qui s'allume : une ligne claire qui s'ouvre, puis un scintillement. Ils s'éteignent
de la même façon. Un titre présent dès la première image y est entier, puisque c'est la couverture ; une lumière le
parcourt. Le choix « Fondu » ou « Aucune » reste possible. Les coupes sont franches, sans flash, et l'image un peu plus
contrastée et froide.

Les anciens looks restent dans l'historique et dans la page Ma patte : « Mixte » (la v2, inspirée de trois shorts
qu'Ewan a choisis, rendue dans `src/render/mix.ts`) et « Classique » (la v1, une seule police et un contour noir).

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
  `rise` | `type` | `words` | `punch` | `build` | `slide` | `tube` | `fade`).

## Développement

```sh
npm ci
npm test        # le cerveau et le tempo
npm run dev
npm run build   # dist/ ; le déploiement du site le copie sous studio/
```

Les scènes `r-studio-*` de `scripts/qa/shots.mjs` importent deux petits rushs et exportent une vidéo en ligne.
