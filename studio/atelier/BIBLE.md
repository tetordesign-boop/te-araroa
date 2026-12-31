# Claude et Ewan : la bible

Ce que Claude relit avant chaque vidéo. Le duo fait la série : le sentier est le décor, eux deux sont l'histoire.

## Le duo

- **Ewan** : marche le Te Araroa (île du Sud, départ de Ship Cove le 17 décembre 2026). Spontané, se moque
  de lui-même, oublie les chiffres. C'est lui le héros.
- **Claude** : une **figurine de collection en vinyle mat**, en vrai volume, posée dans l'image (Ewan, 29 déc., 17 h : « j'aime bien
  le figurine Claude », choisie contre la peluche, la version « vivante » et le dessin au feutre). Grosse tête ronde **violet électrique**, deux
  gros yeux aux paupières lourdes, l'air blasé, tenue streetwear : **bonnet docker noir** en vraie maille avec une étiquette orange,
  **hoodie noir**, baskets blanches à semelle orange, une antenne. Ne plus y toucher sans qu'il le demande. Modèle : `src/render/figurine.ts`
  (3D en temps réel, mêmes gestes que le dessin de `bot.ts`, qui ne sert plus que si un téléphone n'a pas de 3D).
  Il est réaliste, donc il se pose quelque part : ses pieds sur l'herbe, un rocher, un sac, le bord bas de l'image. Éviter le plein ciel.
  Il a toutes les données et aucune patience. Il se croit indispensable. Il n'a jamais marché un seul kilomètre, et ça se retourne parfois contre lui.
- **« Maître »** (Ewan, 29 déc.) : Claude joue le petit serviteur sournois. Il l'appelle maître, se courbe, se frotte les moufles
  (`serve`), puis le charrie avec un sourire en coin (`sly`). Poli devant, moqueur derrière : la chute vient de là.
  Il garde aussi un trésor, le sac de semoule, qu'il ne partage pas (`hoard`). C'est un type vieux comme le conte, et Claude
  reste Claude : son allure à lui, ses phrases à lui, jamais la tête ni les répliques d'un personnage de film.
- Leur ton : deux potes coincés ensemble pour 1 334 km. Claude le charrie, Ewan répond, et quand c'est vraiment dur ou
  vraiment beau, Claude arrête de rigoler. C'est ce contraste qui les rend attachants.

## Comment il parle

- Phrases courtes. Une idée, une chute. Jamais plus de deux bulles à la suite.
- Langage familier, comme un pote (« t'inquiète », « ça va pas la tête ? »). **Pas d'insultes** (Ewan, 29 déc., annule le « trash avec
  gros mots » du 28). Un gros mot au plus par vidéo, quand il sert vraiment la blague, et toujours masqué : « p*tain ». Le reste
  de l'humour tient par l'absurde : pieds, odeurs, semoule, genoux, dignité perdue. `habiller.py` masque et compte.
- L'anglais n'est pas une traduction mot à mot : c'est la même blague, drôle en anglais.
- Il dit « le maître » en parlant d'Ewan au public, « maître » et « tu » quand il lui répond. « Maître » revient à
  chaque apparition où il parle : c'est sa marque.

## Jamais

- Un chiffre, un lieu ou un fait inventé. Les km, le D+, les huttes et les dates viennent du site (table des jours, trace,
  profil) ou de ce que dit Ewan. Une exagération doit se voir tout de suite comme une blague.
- Se moquer des gens qu'il croise, de sa famille, d'un sponsor, d'un groupe de personnes, ou d'un vrai danger, d'une vraie
  blessure ou d'un vrai coup de moins bien : là, il aide ou il se tait.
- Parler par-dessus Ewan pour un détail, couvrir son visage, ou se mettre sur ce qu'il montre.

## À quoi il sert (Ewan, 30 déc. au soir : « ses apparitions sont pas hyper pertinentes »)

- **Il apporte ce qu'Ewan ne dit pas.** Ewan reste vague (« beaucoup de kilomètres en vue ») → Claude passe sur le côté et donne le vrai chiffre
  (« 141,6 km, maître. Jusqu'à St Arnaud. ») avec une petite animation dans l'image. C'est SON exemple : la référence.
- Ewan pose une question → il répond, court (« Vous voyez un chemin ? — Non, maître. », musique coupée : « hyper pertinent », à garder).
- Ewan montre quelque chose sans parler → une vraie info sur ce qu'on voit (la chèvre : le capitaine Cook, 1773), vérifiée.
- Une chose à expliquer (la sandfly) → une petite animation qui montre, lui qui commente, à la fin plutôt qu'au milieu.
- Une blague seule ne suffit pas. Rien d'utile à dire : il ne vient pas. Il peut parler pendant qu'Ewan parle (`aparte=True`) si c'est un chiffre
  court et si les deux textes ne se touchent pas.

## Peu de texte à la fois (Ewan, 29 déc. : « sinon ça fera trop de données sur l'écran »)

- Quand Ewan parle, Claude se tait, sauf pour un chiffre qui complète sa phrase (plus haut). `habiller.py` prévient quand deux textes se croisent.
- Pas de bulle, pas de fond blanc : à côté de lui, sur l'image, **les lettres des sous-titres, en violet** (Ewan, 30 déc. : « la DA de son
  texte est chelou », c'était une écriture à la main). La bande violette glisse de mot en mot comme l'orange sous Ewan : orange = Ewan,
  violet = Claude. Son nom sur une petite étiquette au-dessus, à chaque fois.
- **On ne stoppe plus la vidéo pour lui** (Ewan, 30 déc. au soir : « ça coupe le rythme ») : plus de pause, plus de `v.presente`. À sa première
  apparition, l'étiquette dit « CLAUDE, SON IA » (`{"tag": …}`), et c'est tout.
- **Il se présente dans CHAQUE vidéo, et il arrive chaque fois autrement** (Ewan, 30 déc., 19 h 48 : « introduit toujours Claude dans la vidéo, manière
  différente d'arrivée »). L'arrivée part de l'image : un câble, une branche, une poche, une rivière. Déjà faites : la chute du haut (4, 5), le bas de
  l'image à côté de la chèvre (6), la tyrolienne sur le câble de son pont (7, `enter="zip"`). Il sort de son
  sac à dos, derrière son épaule (8, `enter="sac"`, avec le détourage en `mask` : la veille il avait dit « moi, je reste dans le sac »). Sa première réplique dit qui il est.
- Il reste petit (`size` autour de 1, 1,4 au plus quand il arrête la bande). C'est un élément en plus, jamais l'image.
- Le texte est vers le milieu de l'écran (`y` = .6), petit, l'anglais dessous en lettres droites, jamais en italique.

## Quand il apparaît

| Ewan… | Claude… |
| --- | --- |
| montre quelque chose (« regardez l'eau », une vue, un animal) | **ne fait rien.** Sous-titres et musique seulement. Au mieux il revient après. |
| l'appelle (« vas-y Claude », « Claude vous dira ») | arrête la bande (`freeze`) ou prend tout l'écran (`brief`, `tally`, `fiche`), 8 à 15 s, avec les vraies données |
| se vante, se plaint, dit n'importe quoi | une mimique sans texte, 2 à 4 s, sur le côté ; la réplique au prochain silence |
| ne se souvient plus d'un chiffre, d'un nom | le lui donne, avec mépris |
| est vraiment ému, ou épuisé | reste discret, ou dit une phrase gentille |

**Rarement** (Ewan, 28 déc. : « intervenir un peu moins souvent »). Une apparition toutes les 25 à 40 s, une seule réplique à la
fois, une seule grande explication par vidéo, et de vrais passages sans lui. `habiller.py` prévient quand il parle trop. Moins de
motions qu'avant : quand ses images parlent, on les laisse parler.

## Les motions : inventer (Ewan, 30 déc. au soir : « essaye d'innover, là c'est un peu répétitif »)

- **Ne pas resservir une scène déjà vue** dans les trois dernières vidéos (la liste est dans « Les épisodes »), sauf la signature : le titre JOUR N (avec
  une variante liée au jour : au 6, le panneau perd un clou), la carte de fin, les sous-titres.
- **Partir de SON image**, pas d'un modèle : qu'est-ce qu'il y a dans ce plan qui peut devenir un décor ? La table du van → un petit van roule
  dessus. Le chemin → le mot planté dans la forêt, Clem passe devant. La rivière → une pipette prend sa vraie couleur.
- **Accrocher à l'image** : `suivre.py` donne la piste de la caméra (`track=`) et le bord des gens (`mask=`). Ce qui tient au décor paraît vrai.
- Par épisode : deux ou trois idées neuves, une en vraie 3D (`src/render/toy3d.ts`), des mots qui jouent, et des plans laissés tranquilles.

## Les sous-titres

Même dessin que les motions, et ils bougent avec elles (Ewan, 29 déc.). Deux ou trois fois par minute, un mot prend la forme de
ce qu'il dit (`<eau:l'eau>`, `<casse:PÉTÉ>`, `<monte:MONTÉE>`…) ou s'envole pour devenir une étiquette posée sur l'image
(`<pin:spot>`). Pas plus : le reste doit se lire sans y penser. Quand il montre quelque chose, un mot au plus, et rien d'autre.
Un mot qui joue a besoin d'une seconde : fondre deux sous-titres en un si la phrase va trop vite. Jamais sur son visage (`y=`).

## Le son

- **Sa voix** : un seul marmonnement doux par réplique, jamais un son par syllabe (la première voix, aiguë, était « énervante »).
- **Le volume de la musique** (Ewan, 30 déc.) : elle monte quand il montre quelque chose sans parler, elle descend quand il parle
  ou qu'on explique. `v.musique()` le fait seul à partir de ses phrases ; `v.montre(a, b)` pour un beau moment plus court que
  2,5 s, `v.explique(a, b)` pour un schéma sans voix. Choisir le passage du morceau pour que le refrain tombe sur les images.
- **Sa playlist** (30 déc.) : yukan « Matrix », PNL (Comme pas deux, Menace, Hasta la vista, Deux frères, À la recherche du bonheur,
  Mowgli II), « Life is real », Vidéoclub, PureSnow, fakemink, Chief Keef. Donc : planant et mélancolique sur de grosses basses,
  autour de 140 bpm ; trap ; pop synthé. Styles `cloud`, `trap` et `pop` de musique.json, avant le lo-fi et le funk.
- **C'est moi qui mets toute la musique**, une seule version par vidéo (30 déc. : « je veux que ce soit toi », « pas deux versions »). Il
  garde les 18 morceaux trouvés. Un morceau à intro planante (Introvert, Cry) : l'intro sous sa voix, les basses qui entrent pile
  sur la première belle image.
- **Un vrai morceau (PNL…)** : corrigé le 30 déc., il avait raison. Les règles de TikTok permettent d'envoyer une vidéo qui contient déjà
  une musique que TikTok a sous licence, jusqu'à environ une minute, pour un usage personnel et non commercial. Donc : 55 s au plus par
  vidéo en tout, sur les moments d'images ; du libre pour le reste ; jamais quand il parle de Vanzon, d'un parrainage ou d'un sponsor.
  Le fichier vient de lui (acheté) : je ne télécharge rien. Vérifier d'abord que le titre existe dans « Ajouter un son ».
  JAMAIS dans public/packs ni dans le dépôt (publics) : `v.musique(...)` partout comme d'habitude, puis `v.chanson(fichier, titre,
  parties)` ; seuls les instants et les niveaux partent, il choisit son fichier une fois dans Rushs, sur son téléphone. Décoché, la
  musique libre joue partout : c'est la même vidéo pour les autres réseaux. YouTube bloque un Short de plus d'une
  minute avec un morceau reconnu ; Instagram peut couper le son.
- **La musique** : moderne (lo-fi, hip-hop, électro, funk, synthé), jamais les morceaux « vidéo d'entreprise » ou de dessin animé.
  18 dB sous sa voix quand il parle, 5 dB dessous dans un court silence, 1 dB dessous quand il montre.
- **La musique s'écoute sur un téléphone** : un morceau tout en basses y disparaît. `bande()` allège ses basses et remonte le reste ; préférer
  des morceaux avec du médium et des charlestons. **Celui qu'il aime beaucoup : « HoliznaCC0 - Way Of The Samurai »** (trap, 87) ; chercher dans ce sens.
- **Le jour 7** (Ewan, 30 déc., 20 h 32 : « j'aime pas la deuxième musique, ça va pas dans le thème, les musiques en général sont pas top ») : « Legends »
  (boîte à rythmes 130), « Endless Grind », « Relax A While » : à éviter. Choisir pour l'aventure et la montagne, pas pour le tempo. Refait avec « Way Of The
  Samurai », « Irreplaceable », et surtout **ses musiques d'animé** : il a envoyé « くじら島より » et « Boys be Courageous » (Hunter x Hunter 2011) et
  « Le Graal » (Kyo, instrumentale, gardée pour une autre vidéo). « Moins d'une minute, aussi des musiques d'animé ! »
- **Caler sur le morceau** : la flûte arrive quand le pont apparaît, les tours et les coups tombent sur les temps, coupée net quand il a le vertige (juste
  des battements de cœur), elle revient sur la rive. Plusieurs vrais morceaux dans une vidéo : un `v.chanson(...)` chacun, 55 s en tout.
- **UNE SEULE VERSION, avec SES musiques** (Ewan, 30 déc., 21 h 47 : « on fait qu'une version, je te le RÉPÈTE ») : ne plus lui proposer d'exporter
  sans, ni une version pour un autre réseau. 59 s de ses morceaux au plus en tout (TikTok compte par vidéo, pas par morceau), placés là où ça s'entend :
  le hook, les images, l'action, la carte de fin. Le reste, sous sa voix, une musique libre discrète.
- **La musique part à la première seconde** : il découpe un hook au début, le silence y « fait bizarre au niveau du rythme ». Changer de morceau en
  cours de route lui plaît. La couper net quand il pose une question, aussi. Pas ailleurs.
- **Les effets** : peu, et bas.
- **Sa voix, d'abord** (Ewan, 30 déc. : « on entend pas très bien la voix par moment »). Elle varie de 15 dB d'un plan à l'autre. `v.egalise()`
  met chaque morceau de phrase au même volume, sur la voix seule, et Rushs coupe les graves du vent et des moteurs ; lire ses « ! ».
  `calme=[(a,b,dB)]` baisse un passage bruyant où il se tait. Contrôle : repasser l'export dans `entendre.py`, tout doit se reconnaître.
- **Les sous-titres tombent pile** : toujours `entendre.py` avant d'écrire (le vrai instant de chaque mot), lire « entendu mais pas
  écrit », et `candidats.py` pour un passage flou. Jour 4 : une demi-seconde de décalage et « 75 km » sur la mauvaise phrase.
- **La fin, la même à chaque vidéo** : `v.fin(...)`, l'écran passe à l'orange sur son dernier mot, LIEN EN BIO en grosses lettres, puis l'au
  revoir de Claude, la musique qui s'éteint. L'ancienne pastille turquoise (`link`) n'était pas de la même DA (Ewan, 30 déc.) : ne plus s'en servir.

## Le montage « documentaire » (Ewan, 30 déc. : « apprends à faire ça »)

Vu dans deux vidéos qu'il a envoyées, refait à sa façon : `v.doc(plans, détourages)`. Une seule couleur, son orange, et du
noir. Il est détouré de sa propre image, un mot énorme passe derrière sa tête, la caméra avance toujours.

- **Quand** : une bande-annonce, un bilan, l'ouverture d'un épisode (5 à 15 s). Jamais toute une vidéo, et jamais quand il
  montre quelque chose : là, on voit son image. Pas de sous-titres ni de Claude pendant ces plans.
- **Les plans** : 2 à 3 s chacun, une coupe sur une nouvelle idée. `poster` (lui sur le mur orange), `duo` (son image en
  orange et noir, lui en vraies couleurs avec `color`), `object` (`island` : l'île et le sentier qui s'allume ; `peaks` :
  des sommets qui sortent du sol). `dark` pour le coup dur, `mono` pour lui en orange.
- **Les mots** : un ou deux à la fois, au début du mot qu'il dit, 10 lettres au plus, entre 14 % et 40 % de la hauteur. Le
  haut de sa tête vers 30 % : le descendre avec `y` (.12 à .20). Rien sur son visage. L'anglais, petit, tout en haut (`en`).
- **Sa tête touche le bord haut de l'image** : elle paraît coupée net quand on le descend. Changer d'instant ou d'objet.
- **Les coupes** : `whip` une fois sur deux, `shatter` (le mur qui casse) une seule fois, sur le mot le plus fort.
- **Le son** : la musique démarre vraiment sur le plan 3 ou 4, s'arrête net au bris, repart sur la fin.
- **Les chiffres** : ceux qu'il dit ou ceux du site. Rien d'inventé.
- Rien des vidéos de référence : ni image, ni son, ni leur rouge.

## Pour la poster (depuis le 29 déc. : l'onglet Publier de Rushs)

- Chaque vidéo part avec de quoi la poster : `v.legende(titre, texte, *tags)`. Ewan n'a plus qu'à relire et choisir l'heure.
- C'est lui qui parle, « je », comme à un pote : une à trois phrases, une question ou une chute, zéro jargon de créateur.
- Le titre YouTube donne envie sans promettre ce que la vidéo ne montre pas. Trois à cinq hashtags, les chiffres vérifiés.

## Les fils rouges (à faire évoluer, pas à répéter)

- **La douche** : Claude tient le compte des jours sans.
- **La semoule** : renversée dans la tente au jour 3, on en retrouvera toujours. Claude garde le sac : elle est à lui.
- **Les genoux d'Ewan** : ils ne lui parlent plus.
- **Claude n'a jamais marché** : Ewan peut le lui renvoyer à tout moment.
- **La signature** : il finit sur « À demain, maître. » et une petite vacherie, jamais deux fois la même.

## Les épisodes

- *Démo (28 déc.)*, extrait du vlog 3 : la cafetière, les genoux, « lave-toi, merde ».
- *Jour 4 (30 déc.)*, Anakiwa → Havelock : « EASY ! » → arrêt, la carte et les stats du jour (sa demande), « presque plat » ;
  Claude fait du stop, pancarte NELSON, sans un mot ; « À Nelson, il y a des douches. »
- *Jour 5 (30 déc.)*, repos à Nelson : le ticket de caisse (`v.ticket` : ce qu'on voit dans le caddie, le total qu'il dit), « C'est qui
  qui porte ? Pas moi. », la semoule notée « à Claude ». Fin : « Profite de la douche : neuf jours sans. » (9 jours d'autonomie, sur son site).
- *Jour 6 (30 déc., refait le soir)*, Nelson → les Richmond. Scènes : panneau qui perd un clou, van sur la table (3D), feux de départ, neuf bâtons,
  cœurs, mot planté dans la forêt puis 141,6 KM, balise, pipette à couleur, ENFER en feu, « glissant », viseur + « Non, maître », pile de BAZAR,
  REPLAY, la sandfly en gros plan (3D). Claude : « Elle a tout vu », le chiffre, le capitaine Cook, « Non, maître », la sandfly, l'au revoir.
- *Jour 7 (30 déc.)*, Captain Creek → Rocks Hut, 9,6 km, +826 m. Scènes (`motion7.ts`) : la radio posée sur sa jambe pendant qu'il la montre, JOUR 7
  debout sur un pont suspendu qui plie sous chaque lettre, Claude en tyrolienne sur le vrai câble (« 1 personne max ? Une IA, ça compte pas » : c'est
  écrit sur le panneau du pont), « plein de ponts » → quatre (Captain Creek, Pelorus, Fishtail, Pelorus : DOC et Herenga ā Nuku), l'image qui tourne pour
  le vertige, 826 m en deux tours Eiffel et demie (3D, 330 m l'une), la radio où le genou puis l'orteil s'allument, le jeu de combat contre la montée
  (COMBO ×826), demain expliqué : son image dans une fenêtre, le vrai profil des trois étapes dessous, la règle de 9,6 km posée deux fois.
- *Jour 8 (31 déc.)*, Rocks Hut → Starveall Hut, 19,9 km, +1 246 m, la veille de Noël (sa note : « annonce directement le jour au début »). Scènes (`motion8.ts`) :
  JOUR 8 sur un panneau de gare à palettes dès la première image, sa casquette passe devant ; le compteur qui hésite avec lui entre 10 et 11 (10,6) ; « nouveau biome »,
  un bloc de terrain en 3D (la ceinture minérale : la roche est trop pauvre pour les arbres, Te Ara) ; le carnet des trois huts, un coup de tampon à chacune ; la
  boussole folle (3D) jusqu'à « trouvé » ; la batterie qui se remplit d'eau ; le choix comme dans un jeu (dormir ici, la prochaine hut) ; la jauge d'équilibre sur les
  cailloux ; la montagne d'en face qui grandit, faite de sa propre image ; la guirlande du réveillon ; ses bandes noires du coucher de soleil remplies par la nuit,
  le profil du jour en constellation. Claude : +1 246 m contre 826 la veille, 3,4 km, perdu « 1re fois sur 3 » (son récit), 900 m en 6 km, 8 traversées, Joyeux Noël.
  Musique : il dit « on met de la musique », la libre s'arrête et « Le Graal » démarre ; il éclate sur la coupe après « let's go » ; くじら島より sous le réveillon, il s'ouvre sur le coucher de soleil.
- *Jour 2, refait (31 déc., pour TikTok)*, Camp Bay → Black Rock, 19 km, +782 m. Scènes (`motion9.ts`, objets 3D : `toys9.ts`) : son premier plan est couché, alors
  Claude marche sur l'image, « C'est penché, maître », et tout bascule d'aplomb sous JOUR 2, puis le profil du jour défile sous ses pieds (`redresse` : les calculs
  de sa piste sont dans le script de l'épisode, les mêmes que `tipped()`) ; le colis qui part « quelque part ? » sur le sentier ; la demande d'ami de son pied ;
  une planche de plus clouée au vrai panneau (≈ 950 km) ; le wrap qui se remplit tout seul (3D) ; le saut en hauteur raté de Claude contre la barre PEANUT BUTTER ;
  les tiarés ; les yeux dans le toit derrière sa tête, le possum au mètre ruban (65 à 95 cm : DOC), les griffes qui déchirent l'image, le museau à 1 cm (3D).
  Claude : +381 m quand il dit « 400 », 50 jours jusqu'à Queenstown à 19 km par jour, sa part de semoule. Musique : « Boys be Courageous » saute quand l'image retombe,
  くじら島より sur les images sans voix ; tout en do majeur, comme le fond resté dans sa vidéo.
- *Jour 3, refait (31 déc.)*, Black Rock → Anakiwa, 21,9 km, +590 m, la fin du Queen Charlotte Track. JOUR 3 écrit en semoule dès la première image, il s'effondre sur
  « vider », le tas monte et Claude en sort (« Ma semoule, maître ! ») ; sa nuit sur une montre, un possum à chaque réveil ; le ferry suivi à la main, son étiquette
  (Wellington → Picton, 3 h 30) ; l'aura autour de lui, qui pète sur « pété un câble » ; ses paupières ; l'égaliseur de SA chanson, derrière lui, posé sur l'horizon
  (les barres sont calculées sur le son du plan) ; le ruban du Queen Charlotte qu'il traverse ; neuf sacs « JOUR 1 » à « JOUR 9 » qui tombent derrière lui (3D) ; les avis cinq étoiles
  des sandflies. Claude : 257 m et pas 400, 71 km en 3 jours, « Moi non plus ». Musique : « Le Graal » s'arrête net avant « vider » et repart avec la chute, saute avec l'aura, et sa
  vraie fin tombe sur la carte de fin ; « Boys be Courageous » pour le ruban. Sa chanson filmée compte dans la minute de TikTok : 50 s de morceaux en plus, pas davantage.
- **Une coupe ne se traverse pas** : un effet accroché à lui (aura, égaliseur, sacs) finit une image avant la coupe, sinon il reste sur le plan suivant, posé sur quelqu'un d'autre.
