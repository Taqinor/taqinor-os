# Critique de la lane `lot23/outil-toit` (87f1ef3d2..origin/lot23/outil-toit)

Lecture seule, `git show origin/lot23/outil-toit:<chemin>` ; un harnais Node (Node 24, types retirés) sur les fonctions
pures d'ACAL551, extraites par `git show ... | sed` dans le scratchpad. Aucun test vitest relancé.

## Bloquants

1. JUSTESSE — ACAL1422 (`73a8e2306`) : le correctif ne fait rien à l'écran. Le seul appelant de production,
   `apps/web/src/scripts/roof-tool-pro11.ts:2468` (`go3DView`), appelle `cibleFermetureToit({ anneau, centre, carte, erp })`
   SANS `margesPx` (`git grep -n "cibleFermetureToit" origin/lot23/outil-toit -- apps/web/src frontend/src`). Avec
   `margesPx` absent, `zoneLibre.ts::cadrageZoneLibre` borne tout à 0 et rend `cadrageAnneaux` tel quel : même résultat
   qu'avant. Le message du commit le reconnaît (« l'appelant ... ne passe pas encore margesPx ») mais le titre annonce la
   correction. Le test ajouté (`cadrageToit.test.ts`, « option ERP + zones couvertes ») teste un paramètre que personne ne
   passe. Seuil de la tâche (« ≥ 40 % de la largeur ») : le chemin réel (`cadrageToit.ts:170` `cadrerALaFermeture`, puis
   `cadrerDansZoneLibre`, `part` = 0,42 par défaut, `lib/roof.ts:302`) ne l'atteint pas à 1440 × 900. La coque est
   `position:fixed; inset:0` (`frontend/src/styles/calepinage/50-coque-atelier.css:12-15`), donc la carte fait 1440 × 900.
   Avec rail 108, panneau 416, bandeau 88 et un bas à 0 (le cas le plus favorable), la zone libre fait 916 × 812. Le toit
   occupe alors 0,42 × 812 = 341 px, soit 37 % de la zone libre et 24 % de la carte. Le seuil n'est atteint dans aucune
   des deux lectures. (b) Site public : inchangé. La branche `if (e.erp)` est seule touchée (`vueFermetureToit.ts:28-31`),
   et le remaniement de `cadrerToit` reprend la même formule, déplacée telle quelle dans `zoneLibre.ts`. (c) En production,
   les largeurs sont mesurées dans le DOM (`frontend/.../coque/cadrageZoneLibre.js:13-30`, `getBoundingClientRect`).
   Les valeurs 108/416/88 ne figurent que dans les tests.
2. JUSTESSE + RÈGLE (« un seul chiffre par valeur ») — la contestation d'ACAL1407 (`5a91a949c`) ne tient pas. Sur le même
   écran, deux pertes d'ombrage du même pan sont affichées avec deux formules : `verdictOmbrage.ts:26-30` « Ombrage du pan :
   X % de l'énergie perdue », avec X = 100·(1 − accès moyen), et `shadingUi.ts:1452-1456` « −Y % de production annuelle »,
   avec Y = round((1 − shadeAnnualFactor)·100). La preuve en direct `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R84.md:14`
   montre 9,4 % et « −6 % » ensemble, puis, après le poteau, 0,1 % (5 modules couverts) face à « aucune heure masquée ».
   La tâche exige « cohérente avec l'accès solaire du pan ». La lane elle-même relève 10 % contre 7,4 % dans son test, ce qui
   confirme le défaut au lieu de l'expliquer. Le test de garde peut échouer, par raisonnement non exécuté : sans
   recalcul dans `reset()`, le facteur reste à 1 et `toBeGreaterThan(0)` tombe. En revanche, il ne vérifie jamais l'accord
   entre la note et le bloc d'accès, c'est-à-dire le défaut relevé.
3. JUSTESSE (partiel) — ACAL551 (`c389ddd1d`) : dans l'ERP, la bulle passe SOUS les pièces flottantes. Elle est posée en
   `z-index:7` dans le conteneur de la carte (`silhouetteGlisse.ts:108`). Les pièces flottantes sont en
   `calc(var(--z-base) + 10)` avec `--z-base: 0` (`50-coque-atelier.css:326`, `frontend/src/design/tokens.css:380`). Le
   bornage suit la fenêtre et non la zone libre (`silhouetteGlisse.ts:116`, `margesCouvertes` n'est pas utilisé).
   Harnais avec une carte de 970 px, un panneau droit à 554 et le pointeur au milieu de la zone libre : bulle
   `{"left":347,"top":416}`, bord droit à 699, donc 145 px cachés sous le panneau. Le cas exigé passe : fenêtre 1440 × 900,
   conteneur de 1600 px décalé de −200, pointeur en bas à droite, la bulle occupe 1062..1414 × 835..879 dans la fenêtre,
   entièrement visible.

## Vérifié sans défaut

- ACAL2030 (`231cbbd3d`) : dans l'ERP, `.rp9-host .rp9-input` donne `min-height:2.75rem` (44 px)
  (`frontend/src/styles/roofbuilder.css:355`) et `.rp9-host.cal-coque .rp9-input` donne `var(--cal-rayon-champ)` (`:368-369`).
  Le style en ligne (`poseSurfaces.ts:545`) ne contredit pas le thème.
- ACAL551, lisibilité : les jetons `--rp-*` sont dans `roofbuilder.css` et `--color-*` dans `apps/web/src/styles/global.css`
  (`git grep -c -- "--rp-nuit-900:"` etc.). La bulle est en `role=status` et `aria-live=polite` sur une `div` non focalisable,
  donc aucun vol de focus. Elle est cachée au relâchement (`layoutEditor.ts:2587`) et quand la position redevient valide (`:2375`).
- ACAL1828 : le constat « `specCoucheFond` hors de cause » tient, et la tâche reste ouverte (rien n'est coché).

## FACULTATIF

- ACAL2030, page `apps/web/src/pages/preview/toiture-3d-pro-11.astro` : `git grep "rp9-input" -- '*.css' '*.astro'` ne trouve
  aucune règle `.rp9-input` dans `apps/web`. Le sélecteur « Genre » y perd ses classes Tailwind et s'affiche en natif, alors
  que les champs voisins (`poseSurfaces.ts:551`) gardent `rounded border bg-nuit-900/60`.
- ACAL1828 : la recherche de la lane s'est arrêtée à `roofPro11/**` hors 3D. `scene3d.ts:1819` (`dalle ?? 0xb9bfca`),
  `:2216` (`0x8b9099`) et `viewerOnly.ts:557` ont des gris de dalle sans variante de thème. Ce sont des pistes à mesurer,
  non prouvées comme étant le pixel (179,179,180).
- ACAL551 : la bulle reste dans le conteneur après le démontage (aucun retrait), mais elle est réutilisée par
  `querySelector` (pas de doublon). `aria-live` est réécrit à chaque mouvement du pointeur, ce qui peut rendre le lecteur
  d'écran bavard.

A REPRENDRE: 73a8e2306 c389ddd1d 5a91a949c
