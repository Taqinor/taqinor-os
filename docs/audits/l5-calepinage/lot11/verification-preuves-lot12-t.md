# Vérification des verdicts de la trace P17 (lecture seule) — 05/12/2026

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P17.md` (pile servie sur 2a28c75b2), captures `C:/dev/taqinor-pile-revue/tmp/preuves/P17/`.
Tête comparée : `dev-lot13` = 813265b93 (le worktree a `frontend/src` identique à `dev-lot13` : `git diff --quiet HEAD dev-lot13 -- frontend/src` vrai).
Lignes de tâches lues entières : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` l. 1539 (1801), 1540 (1802), 1541 (1803), 1542 (1804), 1859 (1941), 1880 (1977), 1888 (2042), 1890 (1986) ; ACAL1727 l. 1775, ACAL1958 l. 1867.
Maquettes : `docs/audits/l5-calepinage/maquettes-v2/*.dc.html` et `LANGAGE.md`.

## A. Tâches dites PROUVEE

### ACAL1801 — NON COCHABLE
| clause | prouvé ? | preuve |
|---|---|---|
| carte `#rp9-map` 1440 × 900 sur Toit, Panneaux, Électrique | oui (sur 2a28c75b2) | `b_253_dark.json` : `/out/Toit|Panneaux|Électrique/map/w=1440, h=900` |
| contour du toit entier dans la zone libre | oui, mais sur le toit plat 254 (1 pan, 0 obstacle), pas l'état du Given (B2 : 2 pans, 2 obstacles) | `c_254_light_toit.png` : contour entre rail, bandeau et panneau |
| Résultats et Documents : fond `--cal-papier`, pièces opaques | oui | `g_254_light.json` : `coque rgb(245, 244, 240)`, rail et bandeau `rgb(255, 255, 255)`, `none` |
| tablette et téléphone gardent leur disposition | non prouvé : « vu », sans référence ; et `56-coque-responsive.css` a changé à la tête (+21 lignes, `git diff --stat 2a28c75b2 dev-lot13`) | `g_254_light_tablette.png`, `g_254_light_tel.png` |
| Preuve en direct PA2.3 : planche v1 \| v2 \| réel + verdict d'un relecteur NEUF (« sans ce verdict la tâche reste code livré ») | NON : la trace l. 5 dit la planche non produite | — |

Geste : à la tête de `dev-lot13`, produire la planche par `frontend/e2e/calepinage-maquettes.spec.js` (écrans Main, ToitSombre, Panneaux, Electrique), état à 2 pans et 2 obstacles, puis verdict FIDÈLE/PROCHE/ÉLOIGNÉ/ABSENT d'un relecteur neuf ; rejouer tablette et téléphone sur la tête.

### ACAL1977 — NON COCHABLE (code corrigé depuis, preuve à rejouer)
| clause | prouvé ? | preuve |
|---|---|---|
| sombre, sans imagerie : fond de carte nuit, plus de plaque gris clair, sur Toit, Panneaux, Électrique | oui sur 2a28c75b2 | `b_253_dark.json` : `map/bg = oklch(0.24 0.03 269)` aux trois étapes ; `b_253_dark_Toit.png` |
| « jeton `--cal-carte-fond` » | NON sur le commit servi (`carteFond = ''` dans `b_253_dark.json`) ; présent à la tête : commit 60a36ba90 (`git log -S"--cal-carte-fond"`), `49-jetons-v2.css` l. 75 clair `rgb(238 241 248)`, sombre `rgb(10 15 42)` ; `50-coque-atelier.css` : `.cal-coque #rp9-map { background-color: var(--cal-carte-fond) }` ; `node --test src/features/calepinage/themeAtelier.test.mjs` : 23 pass, 0 fail | — |
| Preuve PA2.3 : capture 1440 × 900 à côté de `ToitSombre.dc.html` | NON produite ; la valeur rendue à la tête (`rgb(10 15 42)`) n'a jamais été vue en direct | — |

Geste : pile servie à la tête, thème sombre, calepinage sans imagerie : lire `getComputedStyle(.cal-coque).getPropertyValue('--cal-carte-fond')` et le fond de `#rp9-map` aux trois étapes, capture posée à côté de `ToitSombre.dc.html`.

### ACAL2042 — NON COCHABLE
| clause | prouvé ? | preuve |
|---|---|---|
| contour trait or plein | partiel : en clair le bord haut porte un trait sombre par-dessus l'or (`d_254_light_contour.png`) ; en sombre les quatre bords sont or (`j_254_dark_contour.png`) | captures |
| 2 px | NON mesuré (carte en canvas, la trace le dit) | — |
| quatre poignées rondes, fond de surface, filet or, clair et sombre | oui à l'œil | mêmes captures |
| jetons `--cal-action`, `--cal-or-trait`, `--cal-surface` lus sur la carte | non mesuré (code : `apps/web/src/scripts/roofPro11/cotesAretes.ts::styleContour` les lit ; fichier inchangé entre 2a28c75b2 et la tête) | lecture du code |
| sommets inchangés | oui pour un clic (`layout_hash` identique) | trace |
| état du Given : toit plat 12,4 × 8,1 m (calepinage 1927) | substitué (28 × 12 m, 254) | trace l. 4 |
| statut : « planches jugées par un relecteur neuf puis test utilisateur de la partie 2 » ; preuve : captures à côté de `Main.dc.html` et `ToitSombre.dc.html` | NON | — |

Geste : captures claire et sombre à côté des deux maquettes, jugées par un relecteur neuf ; mesurer l'épaisseur (style de la couche `rp9-contour-choisi` lu par `map.getPaintProperty`) ; expliquer le trait sombre du bord haut en clair ; test utilisateur de la partie 2.

## B. Tâches dites DEFAUT

Fichiers de la coque inchangés entre 2a28c75b2 et la tête : `CoqueAtelier.jsx`, `PanneauEtape.jsx`, `primitives.jsx`, `51-etape-toit.css` (absents de `git diff --stat 2a28c75b2 dev-lot13 -- …`) ; `50-coque-atelier.css` ne change que pour `#rp9-map` (ACAL1977) et `#rp9-search` (ACAL1904) ; `49-jetons-v2.css` que pour `--cal-carte-fond`.

### ACAL1802 — le constat de la trace vaut contre le TEXTE, pas contre la maquette
1. Toujours présent à la tête : `frontend/src/styles/calepinage/50-coque-atelier.css::.cal-coque .cal-tuile[aria-pressed='true']` (filet 2 px `--cal-choisi-filet` sur `--cal-choisi-fond` = `rgb(245 244 240)`) et `::.cal-coque .cal-segmente > button[aria-pressed='true']` (`--cal-segment-choisi` = blanc).
2. Contraire à une décision ? Non. La maquette v2 montre exactement ce rendu : `Main.dc.html` l. 228 tuile choisie `border: 2px solid #0c1335; background: #f5f4f0` ; `Panneaux.dc.html` l. 280 et l. 229 segment choisi `background: #ffffff` + ombre ; `ToitSombre.dc.html` l. 223 tuile sombre `border 2px #e2b54a`, fond or à 14 %. Le Then d'ACAL1802 (« les quatre états actifs portent `--cal-actif` (fond) ») et `LANGAGE.md` l. 18 et l. 40 (« tuile choisie : fond `#0c1335` ») contredisent les maquettes. D-ACAL-179 ne couvre que l'en-tête d'étape et la taille du bouton doré (`taches: [ACAL1727, ACAL1958]`) : ce conflit n'est pas tranché.
   De même « un seul aplat or par écran » en sombre : la maquette ToitSombre l. 115 et l. 183 met l'étape active et l'outil actif en aplat or (tableau LANGAGE l. 40, colonne sombre) ; le texte est faux en sombre, le code suit la maquette.
3. Correction la plus petite : aucune dans le code si la maquette fait foi (même règle que D-ACAL-179) ; récrire le Then : « tuile choisie : filet 2 px bleu nuit sur papier ; segment choisi : blanc ombré ; en sombre l'actif est en or ». Si le texte devait primer : `background: var(--cal-actif); color: var(--cal-actif-texte)` sur les deux sélecteurs ci-dessus (contraire à la maquette). La garde CI (« le vérifie ») n'est pas relue par la trace.

### ACAL1803 — absent à Résultats et Documents, conformément à la maquette
1. Toujours absent à la tête : `PanneauEtape.jsx` et `CoqueAtelier.jsx` inchangés ; `50-coque-atelier.css` l. 456-457 le dit : « écrans pleins : aucune tête visible, maquettes v2 Resultats et Documents ».
2. Ce que la tâche exige et que la maquette ne montre PAS : `grep "Étape [0-9] sur 5"` ne trouve rien dans `Resultats.dc.html` ni `Documents.dc.html` (2 occurrences dans `Main.dc.html`) ; aucun trait de progression dans ces deux maquettes ; le bouton doré de Résultats « Préparer les documents » est `width: 330px; border-radius: 22px; font: 700 16px` (`Resultats.dc.html` l. 231), pas 340 × 52 rayon 14 15/700 ; celui de Documents « Générer le devis » a 52 de haut, rayon 14, 15/700, mais sa largeur vient du remplissage (`Documents.dc.html` l. 174). La clause « sur les cinq étapes » contredit donc la maquette, sur le même point que D-ACAL-179 (en-tête « Étape 4 sur 5 » et taille du bouton de Résultats), mais ACAL1803 n'est pas dans `taches` de D-ACAL-179.
   Inexactitude de la trace : `g_254_light.json` liste à Résultats `"gold": ["calx48-lancer-bouton:181x52", "BUTTON:340x52"]` : un bouton doré 340 × 52 est dans le DOM (hors champ de `g_254_light_Résultats.png`), contrairement à « bouton d'étape absent ». « Titre 14 px » : non retrouvé dans les JSON lus.
3. Pas de correction de code. Geste : ajouter ACAL1803 aux `taches` de D-ACAL-179 (ou borner le Then aux trois étapes à panneau), puis cocher sur Toit, Panneaux, Électrique quand la planche v1 | v2 | réel jugée par un relecteur neuf existe (exigée par la ligne, non produite).

### ACAL1986 — idem ACAL1803, et le cas du Given n'est pas joué
1. Barre toujours absente aux étapes 4 et 5 (même cause). Règles de couleur à la tête : `50-coque-atelier.css` : `span[data-etat='fait']` → `--cal-progression-faite`, `span[data-etat='actif']` → `--cal-action` (seul l'actif est or, à la lecture).
2. « Aux cinq étapes » : les maquettes Résultats et Documents n'ont pas de barre (voir ACAL1803) ; même conflit, non couvert par D-ACAL-179. Le Given propre à la tâche (étapes 1, 2 et 4 faites, étape 1 ouverte) n'est PAS atteint par la trace (l. 15) : c'est une preuve due, pas un défaut.
3. Pas de correction de code. Geste : même extension de D-ACAL-179 ; jouer un calepinage simulé (étape 4 faite) ouvert à l'étape 1, compter les traits `rgb(226, 181, 74)`, capture à côté de `Main.dc.html`.

### ACAL1804 — faux défaut : la barre d'outils porte l'ombre de la maquette
1. À la tête : `frontend/src/styles/calepinage/50-coque-atelier.css::.cal-coque .cal-coque-sur-carte .cal-barre-outils-carte` l. 551 `box-shadow: var(--cal-ombre-outils)` ; `49-jetons-v2.css` l. 64 `0 16px 40px rgba(12,19,53,0.24), 0 2px 6px rgba(12,19,53,0.08)`, l. 130 (sombre) `0 16px 40px rgba(0,0,0,0.42), 0 2px 6px rgba(0,0,0,0.2)`.
2. Maquettes : `Main.dc.html` l. 187, `Electrique.dc.html` l. 215 et `ToitSombre.dc.html` l. 182 portent exactement ces ombres sur la barre d'outils. Le titre de la tâche (« fini quand ces quatre pièces portent les mesures de `Main.dc.html` ») est tenu ; c'est le Then (« `--cal-ombre-flottante` sur les quatre ») qui contredit la maquette. Conflit texte / maquette, non tranché par D-ACAL-179.
3. Pas de correction de code ; récrire le Then : « barre d'outils : `--cal-ombre-outils` (Main l. 187) ». Restent dus : rayon 14 de la boussole (non isolé par la trace) et la planche jugée par un relecteur neuf.

### ACAL1941 — défaut partiel réel, sur un point le texte contredit la maquette
1. Polices inchangées à la tête. Titres : `--cal-police-titre` (Archivo en tête, `49-jetons-v2.css` l. 78) sur `.cal-projet-titre` (l. 79), `.cal-panneau-etape-titre` (l. 466), boutons du rail (l. 233), `58-telephone.css` l. 91, 154, 491. Le bouton d'action `.cal-bouton-or` (`50-coque-atelier.css` l. 163-177) n'a pas de `font-family` : il hérite de la pile du document (Noto, Hanken), d'où la mesure de la trace sur « Poser les panneaux ».
2. Contraire à une décision ? « Boutons d'étape en Archivo » contredit `LANGAGE.md` l. 52 (« Archivo (titres, chiffres) ; Hanken Grotesk (interface) ») et les maquettes (`Main.dc.html` « Poser les panneaux » : `font: 700 15px 'Hanken Grotesk'` ; boutons du rail : Hanken l. 120). Aucune décision ne tranche. Sur le titre, rien à redire (vu bon par la trace).
   (b) chiffres de la vue client en « Noto Sans Arabic » d'abord : vrai à la tête (`49-jetons-v2.css::--cal-police-chiffres: var(--font-display)` l. 79 ; `frontend/src/design/tokens.css` l. 29 met Noto en tête), contraire à `LANGAGE.md` l. 21 et 52 (chiffres en Archivo), mais hors du titre d'ACAL1941 (titre et boutons) ; et `themeAtelier.test.mjs` l. 110 fige `--cal-police-chiffres` à `var(--font-display)`. Ce point relève d'ACAL1800 (cochée) : défaut à rouvrir là.
   (c) portée `.cal-client` : aucune balise ne porte cette classe (`git grep` dans `frontend/src/**/*.jsx` : 0 résultat ; la règle n'existe que dans `49-jetons-v2.css` l. 16 et 85) : la vue client vit sous `.cal-coque`. Clause du texte non mesurable telle qu'écrite ; le titre client lit `--cal-police-titre` (`58-telephone.css` l. 491).
3. Corrections les plus petites : (a) trancher bouton d'action en Hanken (maquette) ou en Archivo (texte) ; si texte : `font-family: var(--cal-police-titre)` sur `.cal-coque .cal-bouton-or` ; si maquette : retirer la l. 233 (rail) et récrire la clause. (b) `--cal-police-chiffres: var(--cal-police-titre)` dans `49-jetons-v2.css` l. 79 avec la ligne 110 du test réalignée (sous ACAL1800). (c) remplacer `.cal-client` par `.cal-coque .cal-client-corps` dans le texte de la tâche, ou retirer la portée morte.

## Non couvert
- Aucune relecture en direct de la tête (pas de pile servie sur `dev-lot13` dans ce passage) ; aucune planche produite.
- Les JSON `c_254_*` et `d_254_light.json` n'ont pas été dépouillés champ par champ (mesures du rail, du zoom et des polices reprises de la trace sans recontrôle) ; seules les captures citées ci-dessus ont été ouvertes.
