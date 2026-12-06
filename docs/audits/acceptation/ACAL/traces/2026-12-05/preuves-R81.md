# Preuves en direct — R81 « Planches v1 | v2 | réel — cadre d'étape et écrans de l'atelier »

Relecteur neuf, 06/12/2026. Pile de revue seulement (front 127.0.0.1:5251, API 127.0.0.1:8041, compte `anon_admin`),
code servi `702c2e3f5`. Navigateur : scripts Playwright (Node) lancés depuis `C:/dev/taqinor-os/frontend`, 1440 × 900,
`deviceScaleFactor` 1. Scripts, mesures JSON et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/R81/`.

## Méthode et limites (à lire avant les verdicts)

- **Spec `frontend/e2e/calepinage-maquettes.spec.js` NON lancée** : son banc (`calepinage-maquettes.banc.js::poserBanc`)
  crée un lead, un calepinage, du matériel, la météo et LANCE UNE SIMULATION par l'API, et passe par le projet `setup`
  (`AUTH_FILE`). La mission interdit de demander une simulation : les captures sont prises par mes scripts, à la taille
  native, avec les mêmes sélecteurs que la spec (côté réel `cal-barre-projet`, `cal-rail-etapes`, `cal-barre-outils-carte`,
  `cal-panneau-etape`, `cal-action-etape-suivante` ; côté maquette `header`, `nav[aria-label="Étapes"]`, `aside`,
  `[role=toolbar]`).
- **Maquettes** : `docs/audits/l5-calepinage/maquettes/*.dc.html` (v1) et `maquettes-v2/*.dc.html` (v2) rendues en
  `file://`, réseau http(s) coupé, 1440 × 900 (`j0.mjs` → `mq_<Écran>_v1.png`, `mq_<Écran>_v2.png`, `j0.json`).
- **Calepinage réel** : le B2 (2 pans, 2 obstacles, 11 panneaux) n'existe pas déjà simulé sur la pile (recherche GET sur
  les 581 calepinages : `p1.json`-`p3.json`). J'ai pris l'**équivalent le plus proche déjà simulé, le calepinage 263**
  (2 pans, 1 obstacle, 6 panneaux, localisé), **en LECTURE SEULE** (il n'est pas à moi : aucun enregistrement, aucun clic
  sur ses boutons d'action). Ce n'est PAS le B2 : les chiffres diffèrent, les pièces et les mesures de coque sont comparables.
- **Bandeau « BROUILLON D'UN AUTRE POSTE »** : à l'ouverture du 263, une alerte (y ≈ 88-140) annonce un brouillon non
  enregistré du 04:41 « enregistré par votre compte » et propose « Reprendre le brouillon » / « Effacer ce brouillon ».
  Je n'ai cliqué ni l'un ni l'autre. Elle décale rail et panneau de 68 px vers le bas (y 156 au lieu de 88, hauteur
  728 au lieu de 796) : toutes les ordonnées réelles ci-dessous sont lues avec ce décalage ; les largeurs, rayons,
  polices et couleurs n'en dépendent pas.
- **Réseau** : chaque script bloque toute requête non-GET dont l'URL contient `simul`, `generer` ou `devis`, et journalise
  tout POST/PUT/PATCH/DELETE vers `/api/`. Journal : voir « Journal des requêtes bloquées » en fin de trace.
  Aucun enregistrement de pose fait : aucune simulation demandée.
- **Pas de GPU** sur le navigateur de la pile et **pas d'imagerie aérienne** (fond neutre `rgb(238,241,248)` à la place
  de la vue satellite) : aucun écart de couleur de la carte ou de la 3D n'est conclu pour cette seule raison.

## Verdicts

| id | verdict | clauses vues, texte lu | capture | pour un DEFAUT : reproduction |
|---|---|---|---|---|
| ACAL1285 | **PROUVEE** (sur le texte amendé par D-ACAL-190 ; texte du plan à amender : titre 24 px, pas 20) | têtes « Étape N sur 5 » 12 px et titre 24 px aux étapes 1-3 ; tête `sr-only` aux étapes 4-5 ; boutons or « Poser les panneaux », « Raccorder les panneaux », « Voir les résultats » (340 × 52), « Préparer les documents » (dans la page) ; Avancé : blocs de l'ancienne carte | `j1_263_1..5_*.png`, `j4_avance.png` | — |
| ACAL1986 | **PROUVEE** sur le texte (maquettes `Panneaux` et `Electrique` v2 contraires : amendement proposé) | un seul trait or `rgb(226,181,74)`, faits `rgb(190,187,176)`, autres `#ebe9e2` ; en sombre .34 / .1 | `j1_263_1..3_*.png` | — |
| ACAL1803 | **PROUVEE** aux étapes 1-3 (texte « cinq étapes » à amender) | 5 traits 65 × 4, rang 12 px, titre 24/600 Archivo, bouton 340 × 52 r14 ombre or .38, panneau 384 r20 | `j1_263_1..3_*.png` | — |
| ACAL1802 | **DEFAUT S4** (ou amendement : la maquette `Main` v2 = le réel) | rail, outil enfoncé, Expert : bleu nuit ✔ ; tuile choisie « 2 pans » crème `rgb(245,244,240)` et segment choisi blanc, pas bleu nuit ; en sombre, l'actif est en or (3 aplats or, comme `ToitSombre`) ; tuile Électrique 60 × 98 contre 60 × 64 | `j1_263_1_toit.png`, `j3_clair_guide_panneaux.png`, `j3_clair_expert_toit_poly.png`, `j1_263_sombre_1_toit.png` | Guidé › Toit : la tuile « 2 pans » choisie reste crème ; Guidé › Panneaux : « Au mieux » choisi reste blanc |
| ACAL1804 | **DEFAUT S3** (le reste PROCHE) | barre d'outils 431 × 56 r18 .9 blur 18, boutons 44 r12 ; pilule Toit 349 × 62 r16 ; bulle bleu nuit .9 r16 ; sombre .82 ✔ ; **pilule Électrique 1 113 × 62 contre ≈ 377** | `j1_263_3_electrique.png`, `j1_263_sombre_3_electrique.png` | 263 › Électrique : la pilule couvre le « + » du zoom, son texte est tronqué |
| ACAL1801 | **PROUVEE** au bureau (sur 263, pas B2) ; écran PROCHE | carte 1 440 × 900 aux 3 étapes ; contour hors des pièces ; papier `rgb(245,244,240)` et pièces opaques à Résultats et Documents ; tablette correcte, cadran Soleil coupé | `j4_*`, `j1_263_4_resultats.png` | — |
| ACAL1834 | **PROUVEE** sur les écarts (1)-(4) et (6) ; écran PROCHE | 3 colonnes 580 / 320 / 386, cartes r16 avec icône de téléchargement, carte ouverte à filet bleu nuit, titres 24 px, anneau 40 px ; note bleue présente mais à y 927 ; bouton or à y 961, sous la ligne de flottaison | `j4_documents_1440.png`, `mq_Documents_v2.png` | — |
| ACAL1826 | **PROUVEE** (écran PROCHE ; profil appliqué, observé sans clic) | plein écran sous bandeau 1 408 × 56 r16 au fil d'Ariane ; papier ; carte 1 408 × 581 r22 ; pastilles 7 px ; légende ; bouton or r14 52 15/700 avec flèche (235 de large, état « Aucun réglage à remplir ») ; ombre de la carte et taille des valeurs « à vérifier » | `j4_demarrage_1440.png`, `mq_DemarrageRapide_v2.png` | — |
| ACAL1315 | NON-JOUÉE | voir § ACAL1315 | — | — |

### ACAL1285 — cadre du panneau d'étape, écran par étape, bouton de pied (amendé D-ACAL-190)

**Verdict : PROUVEE** pour les clauses telles qu'amendées par D-ACAL-190 (tête visible aux étapes 1-3, tête lue par les
lecteurs d'écran seulement aux étapes 4-5), **sauf la clause « Avancé montre les blocs de l'ancienne carte »**, jouée
plus bas (§ ACAL1285 — Avancé).

Geste : calepinage 263, Guidé, clic successif sur `[data-testid=cal-etape-toit|panneaux|electrique|resultats|documents]`,
9 s d'attente chacun (`j1.mjs`, `j1_263.json`).

| étape | tête visible (rang / titre) | bouton de pied (texte lu, boîte) | tête lecteur d'écran | rail `aria-current="step"` |
|---|---|---|---|---|
| 1 Toit | « Étape 1 sur 5 » 12 px/500 à 1062,192 ; « Le toit » 24 px/600 Archivo | « Poser les panneaux » 1062,814 340 × 52 | — | « Toit » 60 × 64 bleu nuit |
| 2 Panneaux | « Étape 2 sur 5 » 12 px ; « Les panneaux » 24 px | « Raccorder les panneaux » 340 × 52 | — | « Panneaux » 60 × 64 |
| 3 Électrique | « Étape 3 sur 5 » 12 px ; « Le raccordement » 24 px | « Voir les résultats » 340 × 52 | — | « Électrique » 60 × 98 (voir ACAL1802) |
| 4 Résultats | aucune (panneau 0 × 0) | « Préparer les documents » or 1066,762 330 × 104 (dans la page, pas dans un pied de panneau) | `cal-plein-etape-tete` classe `sr-only`, 1 × 1 à 107,155, texte « Étape 4 sur 5 Les résultats » | « Résultats » 60 × 64 |
| 5 Documents | aucune | pas de bouton d'étape ; « Générer le devis » présent | `cal-plein-etape-tete` `sr-only` 1 × 1, « Étape 5 sur 5 Les documents » | « Documents » 60 × 64 |

Captures : `j1_263_1_toit.png`, `j1_263_2_panneaux.png`, `j1_263_3_electrique.png`, `j1_263_4_resultats.png`,
`j1_263_5_documents.png` (relues).

**Texte du plan à amender (ACAL1285)** : le « fini quand » dit encore « sous « Étape N sur 5 » (12 px) et un titre de
20 px » et « chaque étape guidée rend son écran dans ce cadre ». Proposition : « Then les étapes 1 à 3 rendent leur
écran sous « Étape N sur 5 » (12 px) et un titre de **24 px Archivo** (ACAL1803), avec en pied le bouton or du libellé
de `ETAPES[].action` ; aux étapes 4 et 5 **aucune tête visible** : `cal-plein-etape-tete` (`sr-only`) porte « Étape N sur
5 » et le titre pour les lecteurs d'écran, le bouton or de l'étape 4 (« Préparer les documents ») est dans la page, et
l'étape 5 n'a pas de bouton d'étape (elle a « Générer le devis ») (D-ACAL-190, maquettes v2 `Resultats`, `Documents`). »

### ACAL1986 — un seul trait doré, faits en neutre soutenu, les autres en clair

**Verdict : PROUVEE** sur le texte de la tâche ; **la maquette v2 le contredit** (texte à réconcilier, ci-dessous).

Geste : idem ACAL1285 ; lecture des enfants de `[data-testid=cal-progression-etapes]` (boîte 1062,174 340 × 4). Le 263 a
les étapes 1, 2 et 4 « faites » au rail (« Toit fait », « Panneaux fait », « Résultats fait »), 3 « en cours ».

| étape ouverte | traits lus (5 × 65 × 4) | attendu (plan) |
|---|---|---|
| 1 Toit | **or** `rgb(226,181,74)` · neutre `rgb(190,187,176)` · clair `#ebe9e2` · neutre · clair | seul le 1 doré ✔ |
| 2 Panneaux | neutre · **or** · clair · neutre · clair | seul le 2 doré ✔ |
| 3 Électrique | neutre · neutre · **or** · neutre · clair | seul le 3 doré ✔ |
| 4 et 5 | pas de barre (pas de panneau, D-ACAL-190) | n/a |

Remarque : à l'étape 1 le trait 2 est « neutre » alors que l'étape 2 est faite et le trait 3 « clair » : cohérent avec
« faites en neutre soutenu, les autres en clair ».

**Écart avec la maquette v2 (deux mesures)** :
- `maquettes-v2/Panneaux.dc.html` (étape 2) : traits **1 et 2 dorés** `rgb(226,181,74)` (`mq_Panneaux_v2.png`, `j0.json`)
  — réel : trait 1 neutre `rgb(190,187,176)`, trait 2 doré.
- `maquettes-v2/Electrique.dc.html` (étape 3) : traits **1, 2 et 3 dorés** — réel : 1 et 2 neutres, 3 doré.
- `maquettes-v2/Main.dc.html` (étape 1) : trait 1 doré, autres `#ebe9e2` — réel : identique pour le doré.

La maquette v2 dore donc les étapes faites de façon cumulative (sauf `Main`, qui est à l'étape 1) ; le produit suit le
texte d'ACAL1986 (« seul le trait courant doré »). **Texte du plan à amender** (ou maquettes à reprendre, au choix du
propriétaire) : ajouter à ACAL1986 « Décision : la règle « un seul trait doré » prime sur `Panneaux.dc.html` et
`Electrique.dc.html`, qui dorent les étapes déjà faites (traits 1-2 et 1-3) ; ces deux maquettes sont à corriger
(traits faits en `--cal-progression-faite`) pour que la planche v2 | réel ne montre plus d'écart. »

### ACAL1803 — tête et pied v2 du panneau d'étape

**Verdict : PROUVEE** aux étapes 1 à 3 (les seules qui gardent un panneau depuis D-ACAL-190). Le « fini quand » (« ces
mesures se lisent sur les cinq étapes ») et le Given (« puis Résultats et Documents ») sont caducs : texte à amender.

| mesure | maquette v2 `Main` | réel (263, étapes 1, 2, 3) |
|---|---|---|
| cinq traits `cal-progression-etapes` | 5 × 65 × 4 | 5 × 65 × 4, `data-testid="cal-progression-etapes"` présent |
| « Étape n sur 5 » | 12 px, y 124 (panneau à y 88) | 12 px/500 `rgb(101,107,140)`, y 192 (panneau à y 156 : même écart de 36 px) |
| titre | 24 px/600 Archivo | 24 px/600 Archivo (`cal-panneau-etape-titre`) |
| bouton d'étape | 1062,814 340 × 52 r14 15/700, ombre `0 8px 20px rgba(201,154,43,.38)` | 1062,814 340 × 52 r14 15/700, ombre `rgba(201,154,43,.38) 0 8px 20px` + filet intérieur |
| panneau | 1040,88 384 × 796 r20, ombre `0 18px 48px rgba(12,19,53,.22)` | 1040,156 384 × 728 r20, même ombre (hauteur réduite par le bandeau de brouillon) |
| étapes 4 et 5 | pas de panneau, pas de traits (maquettes `Resultats`, `Documents`) | pas de panneau, pas de traits |

**Texte du plan à amender (ACAL1803)** : remplacer « fini quand ces mesures se lisent sur les cinq étapes » par « fini
quand ces mesures se lisent aux étapes Toit, Panneaux et Électrique ; aux étapes Résultats et Documents il n'y a ni
panneau ni barre (D-ACAL-190) », et retirer « puis Résultats et Documents (cadre d'ACAL1727) » du Given.

### ACAL1802 — l'état actif en bleu nuit, l'or réservé à l'action

**Verdict : DEFAUT S4** en clair Guidé (la tuile « 2 pans » choisie et le segment choisi ne sont pas bleu nuit). La
maquette v2 `Main` a les mêmes couleurs que le produit : il faut donc soit amender le plan, soit corriger maquette et
produit ensemble. **Rail, outil enfoncé et Expert : PROUVEE.** En sombre, la clause « seul aplat doré » est fausse à la
lettre, mais le produit suit LANGAGE (en sombre, l'actif est en or) : texte à amender.

Gestes : `j1.mjs 263` (Guidé, cinq étapes, clair puis sombre) ; `j3.mjs` (Expert › Toit, clic sur « Obstacle polygonal »,
en clair et en sombre ; Guidé › Panneaux). Les états sont lus par `getComputedStyle` sur `[aria-pressed=true]`,
`[aria-current]` et `[aria-checked=true]`.

| pièce active | maquette v2 (mesure) | réel (mesure) | |
|---|---|---|---|
| tuile de rail courante, clair | `Main` : 24,99 60 × 64 r14 `rgb(12,19,53)`, texte blanc, ombre `0 6px 14px rgba(12,19,53,.28)` | 60 × 64 r14 bleu nuit, texte blanc (Toit, Panneaux, Résultats, Documents) | ✔ |
| tuile de rail « Électrique » courante | `Electrique` : 24,239 **60 × 64** | **60 × 98** (contient « en cours · 3 à régler ») | écart de taille |
| outil enfoncé de la barre d'outils, clair | `Main` : 337,822 44 × 44 r12 bleu nuit | 44 × 44 r12 bleu nuit | ✔ |
| tuile choisie « 2 pans » (Guidé › Toit), clair | `Main` : tuile crème `rgb(245,244,240)` r12 | crème `rgb(245,244,240)` r12, **pas bleu nuit** | maquette = réel ≠ plan |
| segment choisi (Guidé › Panneaux, « Au mieux »), clair | `Main` : segment « Plan » blanc `rgb(255,255,255)`, texte bleu nuit | blanc `rgb(255,255,255)`, texte bleu nuit, r9 ; « Portrait » et « Paysage » non choisis | maquette = réel ≠ plan |
| Expert › Toit, « Obstacle polygonal » enfoncé | — | `rp9-btn` bleu nuit, texte blanc, r11, 152 × 44 ; la puce `rp9-chip` « 2 pans » enfoncée est bleu nuit r11 (`j3_clair_expert_toit_poly.png`) | ✔ |
| « Générer le devis », bandeau, clair | bleu nuit | bleu nuit (capture `j1_263_1_toit.png`) | ✔ |
| aplats or visibles, clair Guidé | le seul bouton d'étape | le seul bouton d'étape (340 × 52) ; aucun or dans l'Expert visible | ✔ |
| tuile de rail courante, sombre | `ToitSombre` : `rgb(226,181,74)`, texte `rgb(12,19,53)`, ombre `0 6px 16px rgba(226,181,74,.3)` | or, texte bleu nuit (`j1_263_sombre_1_toit.png`) | ✔ (LANGAGE sombre) |
| aplats or visibles, sombre Toit | `ToitSombre` : tuile de rail, outil enfoncé 44 × 44, bouton d'étape | les trois mêmes ; en sombre Panneaux, s'y ajoute le badge « Recommandé » or 91 × 22 | ≠ « seul aplat doré » |
| « Générer le devis », bandeau, sombre | clair `rgb(243,245,251)` | clair (capture) | ✔ |

Badges du rail : les étapes faites portent la coche verte (vue sur `j1_263_1_toit.png`) ✔. L'étape « N à régler » porte
un **petit point or devant le texte**, alors que la maquette v2 met un **badge or « ! » sur l'icône** (`Documents` v2,
tuile Toit). La taille du point n'a pas été mesurée (le sélecteur de `j3` n'a rien rendu) : l'écart est vu sur capture
seulement.

Non vu à l'écran (« à vérifier ») : `cal-generer-devis` dans le panneau Expert, en bas du panneau (y = 11 990). C'est un
bouton à fond transparent, texte or `oklch(0.547 0.108 83)` 16/700, rayon 0, 161 × 50. Il n'a pas été comparé à une
maquette.

**Texte du plan à amender (ACAL1802)** :
- Remplacer « tuile choisie … et segment choisi portent --cal-actif » par « la tuile de rail courante et l'outil enfoncé
  portent --cal-actif. La tuile choisie (Guidé, cartes de choix) garde le fond crème et son filet. Le segment choisi est
  blanc, texte bleu nuit (maquette v2 `Main`) ».
- Ou, si le propriétaire tient au bleu nuit : corriger aussi `Main.dc.html`.
- Ajouter : « en thème sombre, --cal-actif vaut l'or (LANGAGE) ; la règle « seul aplat doré » s'entend en clair. En
  sombre, les aplats or sont l'actif et l'action (maquette `ToitSombre`) ».

### ACAL1804 — pièces flottantes v2 (barre d'outils, pilule, bulle, zoom)

**Verdict : DEFAUT S3** pour la pilule de l'étape Électrique. Elle mesure 1 113 px de large au lieu d'environ 377 px :
elle passe sur la pile de zoom (le « + » est caché) et son texte est coupé au bord du panneau, en clair comme en
sombre. Le reste est **PROCHE** de la maquette.

Gestes : `j1.mjs 263` (clair et sombre). Mesures par `getComputedStyle` (`j1_263.json`, `j1_263_sombre.json`), captures
relues.

| pièce | maquette v2 (mesure) | réel (mesure) |
|---|---|---|
| barre d'outils, Toit, clair | `Main` : 330,816 442 × 56 r18 `rgba(255,255,255,.9)` blur 18, boutons 44 × 44 r12, ombre `0 16px 40px rgba(12,19,53,.24)` | 350,816 431 × 56 r18 `rgba(255,255,255,.9)` blur 18, boutons 44 × 44 r12, même ombre ✔ |
| barre d'outils, Électrique | `Electrique` : 290,816 591 × 56 | 269,816 594 × 56 ✔ |
| barre d'outils, sombre | `ToitSombre` : `rgba(12,19,53,.82)`, ombre `rgba(0,0,0,.42) 0 16px 40px` | `rgba(12,19,53,.82)` blur, ombre .42 ✔ |
| ombre de la barre (rapportée au jeton) | LANGAGE « flottant » `0 10px 34px rgba(12,19,53,.16)` ; la maquette elle-même utilise .24 | .24 (clair), .42 (sombre) : comme la maquette, pas comme le jeton (petit écart LANGAGE ↔ maquette, sans effet sur le verdict) |
| pilule, Toit | ancrée à environ 420,88 | 420,156 349 × 62 r16 `rgba(255,255,255,.9)` blur 16 (y décalé par le bandeau de brouillon) ✔ |
| pilule, Panneaux | 108,88, environ 459 × 62 | 108,156 505 × 62 ✔ |
| **pilule, Électrique** | 108,88, environ **377 × 62** (trois nombres « Chaînes · Onduleur · Câble côté panneaux », bord droit à x 485 lu sur `mq_Electrique_v2.png`) | 108,156 **1 113 × 62**. Elle déborde sur la pile de zoom (962,156), qui est cachée, et son texte est tronqué (« Longueur inconnue de la simulation : la perte de ce câble… ») — `j1_263_3_electrique.png`, `j1_263_sombre_3_electrique.png` |
| bulle (`.cal-toit-bulle`) | — | 108,156 296 × 93 `rgba(12,19,53,.9)`, texte blanc, r16, ombre flottante ; en sombre `rgba(26,35,80,.94)` |
| pile de zoom | `Main` : 965,89, boutons 44 × 44 | 962,156 46 × 89. Le rayon du groupe lu est « 14px 14px 0 0 » (coins du bas à 0) ; ombre flottante .16 |
| marges | pièces à 16 px du rail et du bandeau | pilule à x 108 (rail 16 + 76 + 16) et à y 156 (bandeau de brouillon, bas à 140, + 16) ✔ |
| pièces sombres | `rgba(12,19,53,.82)`, ombre `rgba(0,0,0,.34) 0 10px 34px` | identiques ✔ |

Reproduction (DEFAUT S3) :
1. Ouvrir `/calepinage/263/v2` en Guidé.
2. Cliquer la tuile de rail « Électrique ».
3. Constater la pilule du haut : 1 113 px de large. Elle cache le « + » du zoom et son texte est coupé à droite.
4. Attendu : une pilule compacte d'environ 377 × 62 (maquette `Electrique` v2), qui ne déborde pas sur la colonne du zoom.
La cause n'a pas été cherchée : je ne lis pas le code.

### ACAL1801 — la carte décor plein écran, pièces flottantes, papier sur les étapes sans carte

**Verdict : PROUVEE** au bureau (1440 × 900), sur le calepinage 263, qui remplace B2 (voir « Méthode »). Pour la tablette :
voir plus bas. Écran : **PROCHE** de `Main` v2. Le seul écart de cadre vient du bandeau de brouillon, qui pousse rail,
panneau et pièces de 68 px vers le bas.

Gestes : `j4.mjs`, partie `bureau`. Ouverture de 263 en Guidé, puis clic sur les tuiles de rail Toit, Panneaux,
Électrique, Résultats et Documents. Lecture des boîtes de `#rp9-map`, des pièces et des sommets du contour en pixels
d'écran (`j4.json`, `j4_bureau.txt`, `j4_b2.txt`).

| mesure | maquette v2 / plan | réel |
|---|---|---|
| carte, étapes Toit, Panneaux, Électrique | 1 440 × 900 | 0,0 **1 440 × 900** aux trois étapes ✔ |
| bandeau | 16,16 1 408 × 56 r16, blanc 86 % flouté | `cal-barre-projet` 16,16 1 408 × 56 r16 `rgba(255,255,255,.86)` `blur(18px) saturate(1.3)`, ombre `0 10px 34px rgba(12,19,53,.16)` ✔ |
| rail | 16,88 76 × 796 r20 flottant | `cal-rail-etapes` 16,**156** 76 × **728** r20, même fond et ombre (bandeau de brouillon) |
| panneau d'étape | 1 040,88 384 × 796 r20, ombre `0 18px 48px rgba(12,19,53,.22)` | 1 040,**156** 384 × **728** r20, même ombre |
| contour du toit dans la zone libre, Toit | aucun sommet sous une pièce | sommets 410-722 × 444-552. Pièces : bulle 108-404 × 156-249, pilule 420-769 × 156-218, barre d'outils 350-781 × 816-872, panneau dès x 1 040 : aucun recouvrement ✔ |
| idem, Panneaux et Électrique | idem | sommets 392-740 × 486-607 : aucun recouvrement ✔ |
| fond, Résultats et Documents | `--cal-papier` `#f5f4f0` | la coque `rp9-host cal-coque` est en `rgb(245,244,240)` sur les quatre points sondés (616,300 ; 696,600 ; 1 430,880 ; 100,890). Le `body` est en `#f6f8fc` mais caché sous la coque ✔ |
| pièces, Résultats et Documents | opaques (maquette `Documents` : rail et bandeau blancs, ombre `0 8px 24px rgba(12,19,53,.07)`) | rail et bandeau blancs opaques, ombre .07 ; carte « Prêt à envoyer ? » blanche r22, même ombre ✔ |
| tablette 1 180 × 820 (`hasTouch`) | disposition propre (ACAL1835) | rail en icônes seules ; bandeau, pilule, bulle, zoom et barre d'outils flottants ; panneau de 344 px à droite (`j4_tablette_toit.png`, relue) ✔. Une pièce est coupée : le cadran « Soleil 20 déce… » passe sous le panneau d'étape (x ≈ 680-820) |
| téléphone 390 × 844 (`isMobile`) | ACAL1807 | disposition propre au téléphone : bandeau 390 × 120 en haut, onglets d'étapes 390 × 64 en bas (y 780), carte 390 × 449 (y 331), feuille « Étape 1 sur 5 Le toit » avec le bouton or, pas de débordement horizontal (`scrollWidth` 390) ✔. Chevauchements : voir « Autres observations » (`j4_telephone_toit.png`, relue) |

Le texte du plan nomme la revue B2 (2 pans, 2 obstacles, 11 panneaux). La pile n'a pas ce calepinage sous mon compte.
Le 263 (2 pans, 1 obstacle, 6 panneaux) en tient lieu, en lecture seule.

### ACAL1834 — écran « Atelier — Documents » à sa maquette v2

**Verdict : PROUVEE** sur les écarts (1) à (4) et (6) listés par la tâche. Écran : **PROCHE** de `Documents` v2. Les écarts
qui restent sont listés ci-dessous, chacun avec ses deux mesures. Deux d'entre eux se voient d'emblée : le bouton or
« Générer le devis » et la note bleue sont sous la ligne de flottaison.

Gestes : `j4.mjs`, partie `bureau`. Ouverture de 263, puis clic sur la tuile de rail « Documents ». Capture
`j4_documents_1440.png`, relue. La capture pleine page `j4_documents_full.png` est identique : la page ne défile pas,
c'est la coque qui défile. Maquette : `mq_Documents_v2.png`.

| écart de la tâche | maquette v2 | réel | |
|---|---|---|---|
| (1) trois colonnes | contrôles 580, aperçu 320 × 626, documents 386 | `cal-pret-a-envoyer` 108,156 **580** × 877 ; `cdoc-apercu` 704,206 **320 × 707** ; `cdoc-cartes` 1 038,206 **386** de large | ✔ (aperçu plus haut de 81 px) |
| (1) « Télécharger » de l'aperçu bleu nuit | bleu nuit | `cal-docs-colonne-telecharger-plan_pose` 868,853 140 × 44 r11 `rgb(12,19,53)` | ✔ |
| (2) cartes | 386 × 146 r16, pictogramme de téléchargement, carte ouverte à filet bleu nuit | `cal-docs-carte` 382 × 148 à 165 r16 blanches, bouton icône 44 × 44 « Télécharger : … », carte « Plan de pose » ouverte à filet bleu nuit (capture) | ✔ |
| (3) titres | 24 px Archivo | `cdoc-titre` « Prêt à envoyer ? » et « Documents du projet » en **24 px/600**. La police n'est pas prouvée : la lecture de `font-family` est tronquée à « Noto Sans Ara… » | ✔ taille ; police « à vérifier » |
| (4) anneau de progression à côté de la pastille | anneau puis pastille « 1 point à régler » | `cal-docs-anneau` 480,178 40 × 40, puis `cdoc-badge` 532,184 132 × 28 « 5 points à régler » | ✔ |
| (6) note « Le devis remis au client ne se fait pas ici… » en carte bleu clair sous l'aperçu | 704,≈ 778, visible à l'ouverture | `cal-docs-info-devis` **704,927** 320 × 106 r16, bleu clair : **sous la ligne de flottaison**, il faut faire défiler pour la voir | présent, pas visible |

Écarts restants, hors liste de la tâche (deux mesures chacun) :
- **Bouton or « Générer le devis »**.
  - Maquette : dans le pied de la colonne de gauche, 471,810 193 × 52, visible à l'ouverture.
  - Réel : à y = **961**, 188 × 52 r14, sous la ligne de flottaison (la colonne de gauche descend jusqu'à y = 1 033).
  - Sans le bandeau de brouillon, le bouton serait encore sous la ligne : 961 − 68 = 893 > 884. C'est un calcul, je ne
    l'ai pas vu.
  - La tâche range cet écart sous ACAL1726.
- **Boutons « Aperçu » et « Télécharger » de l'aperçu**.
  - Maquette : entiers, à y ≈ 702-746.
  - Réel : 853-897, coupés au bord bas de l'écran (884) sur la capture.
- **Légende « Bon / À régler / Bloque le devis »**.
  - Maquette : visible en bas de la colonne de gauche (y ≈ 856).
  - Réel : `cdoc-legende` à y = 887, sous la ligne.
- **Badge « à régler » du rail**.
  - Maquette : badge or « ! » posé sur l'icône Toit.
  - Réel : petit point or devant « 1 à régler », sous le libellé (voir ACAL1802).
- **Contenu de l'aperçu**.
  - Maquette : la première page du plan de pose (cotes 12,4 m et 8,6 m, légende des chaînes), avec la légende « Aperçu de
    la première page ».
  - Réel : une vignette générique, légendée « Modèle de page de ce document ».
  - C'est honnête (aucune donnée inventée), mais ce n'est pas ce que la maquette montre.

### ACAL1285 (suite) — clause « Avancé montre les blocs de l'ancienne carte »

**PROUVEE.** Geste : à l'étape Toit, clic sur `[data-testid=cal-rail-avance]` (`j4_avance.png`, relue). Un panneau
« Avancé » s'ouvre à droite (bouton « Fermer »). On y lit, dans cet ordre :
- les boutons « Angles droits / Aimanter aux pans / Grille / Nord vrai » ;
- l'estimation rapide ;
- « CALQUES » : 5 cases, chacune avec sa glissière ;
- « Vue 3D / Vue 2D — plan » ;
- « VUE » : Dessus, Sud, 3/4, Face aux panneaux ;
- « IMAGE HD » : Exporter 2× et 3× ;
- « CALEPINAGE » : Comparer les variantes, Photos du site, Relevé de visite, Montrer au client, Démarrage rapide des
  réglages ;
- les fiches « cible », la fiche du calepinage (référence, statut, responsable, versions, empreinte), les étiquettes et le
  lexique.

Ce sont bien les blocs de l'ancienne carte. Les défauts lus dans ce panneau sont dans « Autres observations ».

### ACAL1826 — écran « Démarrage rapide » à sa maquette v2

**Verdict : PROUVEE** sur les écarts (1), (4), (6) et (7), et sur (2) et (5) tels que vus à l'écran. Pour (3), la
pastille de 7 px est prouvée, la taille des valeurs est « à vérifier ». Écran : **PROCHE** de `DemarrageRapide` v2.

État observé, jamais posé : le **profil est appliqué**. Toutes les lignes visibles disent « Posée par le profil
(retirable) », le bouton « Retirer le profil » est présent et le bouton or dit « Aucun réglage à remplir ». La maquette
montre un autre état, avec 6 réglages vides cochés et le bouton « Remplir les 6 réglages vides ». Les écarts qui
dépendent de l'état sont signalés comme tels.

Gestes : `j4.mjs`, partie `demarrage`. J'ouvre `/calepinage/reglages/demarrage-rapide`, j'attends 12 s, puis j'observe
**sans aucun clic** (`j4_demarrage_1440.png`, relue ; `j4.json` › `demarrage`). Maquette : `mq_DemarrageRapide_v2.png`.

| écart de la tâche | maquette v2 | réel | |
|---|---|---|---|
| (1) carte du tableau | 1 408 × 579 r22, ombre teintée | 16,209 **1 408 × 581** r22 blanche. L'ombre n'est pas lue : seules les trois premières ombres transparentes de la pile (anneaux de focus) tiennent dans la lecture tronquée | ✔ boîte ; ombre « à vérifier » |
| (2) pied | barre blanche flottante 1 408 × 76 r20 | barre blanche flottante de x 16 à 1 424, de y 808 à 884, soit environ 1 408 × 76, coins arrondis. Lue sur la capture, pas mesurée en DOM | ✔ (capture) |
| (3) valeurs et pastille « valeur publiée » | 18/700, unité plus petite, pastille or de 7 px | 10 pastilles **7 × 7** `rgb(226,181,74)` (dont celle de la légende) ; valeurs en gras, unité plus petite (« 2 % », « 29 · 15 W/m²K »). Taille de police non mesurée | ✔ pastille ; 18/700 « à vérifier » |
| (4) légende | pilule « ● valeur publiée, non mesurée » à droite de l'intro | même pilule, pastille à 1 201,171 (capture) | ✔ |
| (5) bouton or | 264 × 52 r14 700, flèche, ombre or (« Remplir les 6 réglages vides ») | `acal405-appliquer` 1 177,820 **235 × 52** r14 15/700, flèche, **sans ombre**, teinte pâle. Il dit « Aucun réglage à remplir » : c'est l'état « rien à remplir », d'où la largeur et l'aspect éteint | ✔ dans son état |
| (6) plein écran sous un bandeau flottant avec fil d'Ariane | 16,16 1 408 × 56 r16, « Réglages / Calepinage / Démarrage rapide » | racine `cal-demarrage-rapide` `fixed inset-0`, 1 440 × 900, sans barre latérale ERP ; bandeau 16,16 **1 408 × 56 r16** blanc, « Réglages / Calepinage / Démarrage rapide » | ✔ |
| (7) fond | papier | racine `rgb(245,244,240)` aux trois points sondés (le `body` est en `#f6f8fc`, mais caché) | ✔ |

Écarts restants, vus sur la capture :
- **Lignes « valeur de départ SUPPOSÉE »** (Poussière, Perte des premières heures, Arrêts).
  - Réel : le lien « ouvrir » est rejeté hors de la colonne « Source », vers x ≈ 1 042-1 097, contre x ≈ 939-994 sur les
    lignes « PVsyst ». La colonne n'est plus alignée.
  - Maquette : un seul alignement, tous les liens « ouvrir » à x ≈ 938.
- **Libellé de la mention dans le pied**.
  - Réel : « la mention « valeur publiée, non mesurée » ».
  - Maquette : « estimation — valeurs publiées ».
  - Le réel est cohérent avec sa légende ; c'est le texte de la maquette qui diffère (sans gravité).

### ACAL1315 — NON-JOUÉE

Cette tâche est jouée par sa spec de banc. J'ai écarté ce banc dès le départ parce qu'il demande une simulation, ce que
la mission interdit (aucun clic sur « Simuler » ni sur « Générer le devis »). Elle venait en dernier « s'il reste de la
marge » : je n'ai pas cherché de chemin sans simulation.

## Autres observations (sans verdict)

1. **Le rail change d'état après l'ouverture, sans aucune écriture** (S3, à confirmer par un rejeu chronométré).
   - Quelques secondes après l'ouverture (mesure `j4` « bureau », étape Toit), le rail lit « Toit fait · Panneaux fait ·
     Électrique en cours 3 à régler · Résultats fait ». Même lecture sur `j1_263_1_toit.png` à `j1_263_4_resultats.png`.
   - Plus tard, dans la même session, `j4_avance.png`, `j4_documents_1440.png` et `j1_263_5_documents.png` lisent « Toit
     1 à régler · Panneaux 1 à régler · Électrique 3 à régler ». Toit et Panneaux n'ont plus de coche verte.
   - L'utilisateur voit donc « fait » puis « à régler » sur le même calepinage, sans rien avoir touché.
   - Cause non cherchée.
2. **« Résultats » porte la coche verte « fait » alors qu'un point se règle dans Résultats.**
   - Sur `j4_documents_1440.png`, la tuile Résultats a sa coche verte.
   - Au même moment, la liste « Prêt à envoyer ? » montre « Ombrage proche chiffré — Omis » avec le bouton « Régler dans
     Résultats ».
   - Ce point est rangé sous le groupe « Panneaux », et le rail dit « Panneaux 1 à régler ».
   - L'utilisateur ne sait pas quelle étape ouvrir.
3. **Bandeau « BROUILLON D'UN AUTRE POSTE »** (vu à chaque ouverture de 263 : `j1_*`, `j4_*`).
   - Il décale rail, panneau et pièces de 68 px.
   - Sa phrase est tronquée à l'écran : « …(enregistré par votre compte d… ».
   - Il dit « d'un autre poste » et, dans la même phrase, « par votre compte » : l'utilisateur hésite.
   - Je ne l'ai pas cliqué.
4. **Noms techniques lisibles dans le panneau « Avancé »**. Ils sont lus dans le texte rendu du panneau ouvert
   (`j4.json` › `bureau.avance`), sous la partie visible : il faut faire défiler le panneau, donc ils ne sont pas sur la
   capture.
   - « CONTEXTE GÉOGRAPHIQUE … · source : **lead_gps** » : une clé brute.
   - « EMPREINTE DE LA CONCEPTION » suivie d'un hachage de 12 caractères.
   - « VERSION DU SCHÉMA 2 » et « VERSION DU MOTEUR 3.1.0 ».
   - « Factures du lead » et « LEAD » : anglicisme métier.
5. **Phrase contradictoire en tête d'« Avancé »** (`j4_avance.png`) : « Estimation rapide de l'atelier — avant la
   simulation — Simulation : P50 … kWh/an, chaîne de pertes du 05/12/2026 ». Elle annonce « avant la simulation », puis
   donne un résultat de simulation.
6. **Le panneau « Avancé » couvre des pièces de la carte** (`j4_avance.png`).
   - Le cadran « Soleil » est caché.
   - Le message « Imagerie satellite indisponible — fond … » est coupé au bord du panneau.
7. **Tablette 1 180 × 820** (`j4_tablette_toit.png`) : le cadran « Soleil 20 déce… » est coupé par le panneau d'étape.
8. **Pilule de l'étape Électrique** : 1 113 px de large, elle cache le « + » du zoom et son texte est tronqué (voir
   ACAL1804).
9. Les mesures `j4` « bureau » ne relèvent **aucune erreur de console** (`errs: []`).
10. **Téléphone 390 × 844, étape Toit** (`j4_telephone_toit.png`, relue) :
    - le message « Imagerie satellite indisponible » passe par-dessus la bulle « Contour tracé » et le « + » du zoom ;
    - le dernier bouton de la barre d'outils (annuler) est coupé au bord droit de l'écran ;
    - le toit dessiné est très petit et en partie couvert.
    Cela s'ajoute au bandeau brouillon (point 3), qui occupe y 120 à 330 au-dessus de la carte.
11. **Démarrage rapide, lien « ouvrir » désaligné** (`j4_demarrage_1440.png`, relue) : sur les lignes « valeur de départ
    SUPPOSÉE », le lien est à x ≈ 1 042, contre x ≈ 939 sur les lignes PVsyst. La colonne « Source » n'est plus droite
    (S4).
12. Aucune erreur de console sur la tablette, le téléphone ou Démarrage rapide non plus (`errs: []`).

## Objets créés

**Aucun.** Toutes les lectures se font en lecture seule, sur le calepinage 263 (qui n'est pas le mien) et sur `/calepinage/reglages/demarrage-rapide`. Je n'ai fait aucune écriture ni aucun enregistrement, et aucune simulation n'a été demandée. Les réglages de la société et le catalogue n'ont pas été touchés.

## Journal des requêtes bloquées

`j1` (clair, cinq étapes) : journal vide — aucune requête non-GET émise, aucune bloquée.

Toutes les requêtes non-GET dont l'URL contient `simul`, `generer` ou `devis` étaient bloquées par `ctx.route` dans
chaque script.
- `j1` sombre : journal vide.
- `j3` clair : 4 `POST /api/.../reporting/vitals`. C'est la télémétrie de la page ; l'URL ne correspond pas au filtre,
  donc ces requêtes n'ont pas été bloquées.
- `j3` sombre : journal vide.
- `j4` (bureau, Avancé, Documents, tablette, téléphone, Démarrage rapide) : `net: []`.

**Aucune requête n'a été bloquée sur l'ensemble de la session.** Aucun geste n'a donc tenté de simuler ou de générer.
