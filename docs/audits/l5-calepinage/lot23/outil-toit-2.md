# Lot 23 — outil de toit, série 2 : instructions par tâche

Branche `lot23/outil-toit-2`. Instruit par lecture du code et par tests unitaires ; aucun rejeu d'écran depuis ce poste.

## ACAL1330 — un calepinage rangé à 0 panneau se rouvre à 5 avec « Enregistré »

- Le document garde la pose vide : `deserializeLayout` (`prefill.ts:1498`) pose `geometrieEnregistree` dès que `geometry.panels` est un tableau, `[]` compris.
- L'ouverture ne la rejoue pas : `roof-tool-pro11.ts:2134` (`close(Boolean(posed?.panels?.length))`) referme le pan comme un plan neuf (retraits de la société posés, re-pavage), et `roof-tool-pro11.ts:2138` (de même `:2661` à l'activation d'un pan) n'appelle `hydrateLayout` que si `panels.length > 0`.
- `layoutEditor.ts:1688` refuse de toute façon une pose vide (`if (!centers.length …) return false`) : l'occupation par défaut `createLayoutState(grid.panels, layoutOptimalCount)` (`layoutEditor.ts:1210`) reste, soit 5 panneaux, et la référence « Enregistré » est prise sur cet écran.
- Correction dans le périmètre : `layoutEditor.rejouerPoseEnregistree(geo, nouveauDocument)` rejoue une pose vide (0 case occupée, `hydrated`, note « aucun panneau posé », écart à la cible dit, jamais appliqué, D-ACAL-75) et renvoie aux chemins existants sinon.
- Hors périmètre, à câbler : dans `roof-tool-pro11.ts`, `close(Array.isArray(posed?.panels))` et `layoutEditor.rejouerPoseEnregistree(posed, true)` aux lignes 2134 / 2138, `rejouerPoseEnregistree(geo)` à la ligne 2661, puis le test source de `cablageLot2.test.ts` qui cherche la chaîne `close(Boolean(posed?.panels?.length));`. Tant que ce câblage manque, la correction est inerte à l'écran.

## ACAL1504 (script) — sans facture, « Indiquez votre facture… » alors que 0 module tient

- `optimizer.ts::motifPanActif` ne mesurait la cause que si `ctx.neededPanels > 0` : sans besoin, `motif` est toujours `null`.
- `optimizer.ts::syncNeedControl`, branche `!active` (l. 650-659), écrit une consigne fixe sans lire ni `fitCount` ni `motif`, alors que `data-tiennent` vaut 0.
- `motifPanVide.ts:90,98` écrivait le mot interne « aucun anneau posable ».
- Correction : la cause est mesurée dès que 0 module tient (`grid.count === 0`), affichée par `noteSansBesoin` avant la consigne, et notée au document seulement avec un besoin (contrat `motifsPansVides` inchangé) ; les deux phrases disent « aucune surface posable ».
- Non couvert : le toit en pente (`motifPenteNord` exige un besoin > 0) garde la consigne sans besoin.

## ACAL1515 / ACAL1408 — la teinte d'un panneau n'est pas celle de la légende ; 72,5 % et 80,3 % se confondent

- La rampe (`shadingEngine.ts:846-848`, D-ACAL-193) rend des couleurs sRGB, celles que la légende peint (`legendeAcces.ts:20-22`).
- `scene3d.ts::ecrireTeintesPanneaux` (l. 1025-1036 avant correction) les écrivait brutes × 14 dans `instanceColor`, que Three.js lit en LINÉAIRE puis réencode en sRGB (`threeShared.ts:29-31`, ACES, exposition 1,05) : chaque canal remonte (0,41 → ≈ 0,67), la teinte pâlit vers le crème.
- Modèle du rendu (texture 0,05, éclairage 1, ACES de Three.js) : avant, 72,5 % → (214,207,173) et 80,3 % → (214,203,157), presque le même crème, pour une légende à (243,210,104) et (244,195,78) ; après, (212,194,114) et (213,185,86).
- Correction : `srgbVersLineaire` par canal avant le gain (même canal pour la teinte par chaîne : la couleur servie est rendue telle quelle). Gain et teintes de surlignage (`TINT_*`) inchangés.
- Non vérifié : le rendu réel à l'écran (aucun navigateur depuis ce poste) ; « un pas » n'est pas défini dans le code lu — le test prend l'écart du constat (72,5 % / 80,3 %).

## ACAL1552 — « Remplir » donne 42 alors que la clause attend 60 : texte de la tâche à amender

- Le moteur ne s'arrête pas trop tôt : `optimum.calculer` (DP exact au pas de 1 cm) a été rejoué localement sur un rectangle 20 × 12 m, module 2,384 × 1,303 m portrait à 5°, aucun obstacle (`core/calepinage`, sans Django, script hors dépôt).
- L'atelier ne lui envoie que les retraits saisis et une allée fixe (`entreeMoteur.ts:431,495`) ; sans allée saisie, `politique_par_defaut` (`politique_pas.py:363-365`) pose `AlleeFixe(0,60 m)` entre rangées, là où les 4 rangées de 60 sont à un pas de 2,79 m (vide ≈ 0,41 m, ombre de solstice + marge).
- Calcul : une rangée fait 2,384 × cos 5° = 2,375 m de profondeur ; 4 rangées + 3 allées de 0,60 = 11,30 m, qui ne tiennent dans 12 m que si le retrait d'extrémité est ≤ 0,35 m (au pas de 1 cm : ≤ 0,34). En long, 15 modules = 19,545 m exigent un retrait latéral ≤ 0,23 m ; au-delà, 14 par rangée.
- Rejeu : retraits 0,35 ou 0,50 et allée 0,60 ⇒ 42 (3 × 14, prouvé) ; retraits 0,35 et allée 0,41 ⇒ 56 ; retraits 0,30-0,34 ⇒ 56 ; retraits 0 ou 0,20 ⇒ 60. Donc 42 est le vrai maximum des contraintes reçues (retraits ≥ 0,35 m, allée 0,60 m) ; 60 suppose le vide anti-ombre de l'atelier et un retrait latéral ≤ 0,23 m.
- Rien n'est corrigé : faire recevoir au moteur le vide anti-ombre de l'atelier sur toit plat est une décision produit (ACAL257 a choisi l'allée fixe). Non lu : les retraits réels du calepinage 645 (aucune donnée de la trace dans le dépôt).

## ACAL1904 — après une position posée par le champ adresse, le premier clic de tracé ne pose pas de coin

- `mapDraw.ts::selectSuggestion` (l. 1612-1619 avant correction ; coordonnées collées + Entrée, ou suggestion choisie) vole à la position et ferme la liste, mais laisse le focus dans `#rp9-address`.
- `frontend/src/styles/calepinage/50-coque-atelier.css:309-312` ne cache la mention du pays, la source de l'image et « Date de la photo » / « Source de cette date » (ajoutés à `#rp9-search` par `mapDraw.ts:493-545`) que hors `:has(#rp9-address:focus)` : la carte d'adresse reste dépliée (44 → 188 px, trace R84) au-dessus de la carte.
- Le premier clic de tracé tombe donc dans `#rp9-image-date` : aucun coin n'est posé, le focus part, la carte d'adresse se replie, les clics suivants arrivent.
- Correction : `rendreLaMainALaCarte()` en fin de `selectSuggestion` donne le focus à la toile de la carte (`getCanvas()`, `preventScroll`), à défaut `blur()` ; seulement si le focus était dans le champ adresse.
- Non vérifié : le rendu réel (aucun navigateur depuis ce poste). Hors périmètre : la boussole `#rp9-compass` inerte vient de `frontend/…/BuilderCarte.jsx` ; le CSS n'est pas modifié.
