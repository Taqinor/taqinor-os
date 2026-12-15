# Critique lot 25 (k) : une-version-de-pose, forme-toit, clavier-carte, types-ecrans, vue-3d

Relecture en lecture seule, le 15/12/2026. Dépôt lu : `suspicious-pasteur-9b857a`, par `git diff origin/dev-lot24...origin/<branche>`, `git show` et `git grep` sur les têtes distantes.
AUCUN test n'a été joué (poste chargé, Docker arrêté) : tous les verdicts viennent de la lecture du code. Aucun fichier produit n'a été modifié.

## A. `lot25/une-version-de-pose` (fc93157df ; avec 3835828b0, b5696a967, e97cdb218)

Ce qui a été lu : `simulationFraiche.js`, `EtapePanneaux.jsx::useServi/PuceResume`, `PanneauProduction.jsx`, `ToitureDesign.jsx` l.571-581, `affichageErp.ts` l.150-265, `optimizer.ts` l.1776, `zones.ts` l.600-611, `panneaux/sources.js` l.25-40, `api/axios.js` l.102-165, `EtapeResultats.jsx` l.499.

### A1. RÉGRESSION : le P50 disparaît dès qu'un panneau posé n'est raccordé à aucune chaîne
- `simulationFraiche.js::kwcFrais` (l.75-77) lit `production.total.kwc`. Or `total.kwc` ne compte que les modules RACCORDÉS (ACAL1602). Deux preuves :
  - `backend/.../services/simulation.py` l.724-728 : `plans_raccordes(plans, table_affectation)` ;
  - le jumeau du front le dit en toutes lettres, `panneaux/sources.js::productionPubliee` l.33-34 : « `total.kwc` ne compte que les raccordés depuis ACAL1602 », d'où `resultat?.pose?.kwc ?? total.kwc`.
- Les appelants de `p50ADate(chiffrage, kwc)` passent le kWc de TOUS les posés :
  - `zones.ts` l.606-609 (`kwcTotal`, la somme des `kwcDeLaPose`, puis la part raccordée appliquée À PART) ;
  - `optimizer.ts` l.1776 et l.1173 (`chiffresDeLaPose` → `kwcDuPan(d.count, …)`).
- `memeTaille` a une tolérance de 0,005 kWc (`tailleConception.ts` l.15). Un seul panneau non raccordé suffit donc à rendre les deux tailles « différentes ».
- Scénario qui échoue : 16 panneaux de 710 W posés, dont 2 non raccordés, pose enregistrée et simulée.
  - La simulation sert `total.kwc` = 9,94 kWc ; le Total de l'atelier a `kwcTotal` = 11,36 kWc.
  - `p50ADate` rend `null`. Le Total « Toutes les zones » passe donc de « N kWh/an · simulation » à « production au prochain enregistrement » (sans conception) ou à « — » (`raisonSansValeur`), une phrase fausse alors que la pose est enregistrée et simulée.
  - L'Année 1 de la bande perd le P50 de la même façon. `etatCarte` repasse en « estimation ».
  - Avec une conception à la même taille, l'écart « · simulation : … (écart …) » disparaît.
  - Avant la branche, le P50 (celui des raccordés, que le Total ramène justement aux raccordés) s'affichait.
- Correctif minimal : `kwcFrais` = `nombre(resultat?.pose?.kwc ?? resultat?.production?.total?.kwc)`, comme `sources.js`. Test à ajouter : 16 posés, 14 raccordés ⇒ P50 gardé.

### A2. Jumeau non repris : `EtapeResultats.jsx` l.499
- Ligne en cause : `useEffect(() => { if (data) publierResultat(id, data) }, [id, data])`. Elle publie une lecture de `useResource` SANS contrôle de version.
- La branche garantit dans `relireResultatPartage` qu'« une lecture partie AVANT un enregistrement n'est JAMAIS publiée ». Elle ajoute aussi un nouvel auditeur, `EtapePanneaux.jsx::useServi` l.118 `ecouterResultat(... setRelu({ source: sourceRef.current, data }))`. Avec `useSimulationEtDuree`, cet auditeur range toute publication comme valant pour la version COURANTE.
- Scénario : on ouvre l'étape Résultats (la lecture du montage est en vol), puis on clique tout de suite « Calculer » avec retouches (`enregistrerAvant`). La réponse d'avant l'enregistrement arrive après `declarerSource(V2)` : elle est publiée, puis rangée comme fraîche pour V2 par le Total.
- La fenêtre est étroite. Le garde-fou kWc d'A1 masque le cas où la taille a changé, mais pas celui où la taille est restée la même.
- À reprendre : publier par la même porte (`sourceCourante` capturée avant la lecture, comparée après), ou passer par `relireResultatPartage`.

### Points vérifiés sans défaut
- `declarerSource` : la version n'est déclarée qu'au CHANGEMENT (`useEffect` sur `[calepinageId, source]`, `EtapePanneaux.jsx` l.117 et `simulationFraiche.js` l.195).
  - La relecture récursive de `relireResultatPartage` (l.139) ne repart que si la version a changé pendant le vol : elle est bornée par le nombre de changements, et aucune boucle sans fin n'apparaît à la lecture.
  - `.finally` n'efface que sa propre entrée.
  - Les deux lecteurs (`useSimulationEtDuree.lire`, `useServi.relireResultat`) ne comparent plus qu'à leur propre `sourceRef` : les deux chaînes différentes ne s'excluent plus.
- 401 : il redevient non définitif (l.160). `axios.js` l.114-165 : refresh silencieux, puis `emitSessionExpired()` (modale EN PLACE, pas de rechargement). La boucle réessaie avec un espacement qui monte jusqu'à 60 s et reprend après reconnexion. Conforme au texte.
- Page publique inchangée : `p50ADate(..., kwc = null)` ⇒ `tailleDifferente` est faux. `texteTotalProduction` et `texteBandeCarte` sortent par `!erp` avant tout P50. `optimizer.ts` l.1776 : `!modeErp() ? null`.

### OPTIONNEL (A)
- `useRelectureTantQueSimulation` : `arretee` n'est jamais remis à `null` quand la boucle repart avec la MÊME source. Dans `PanneauProduction`, la source est constante (`String(id)`) : après un arrêt (403/404/400), si `serveurEnCours` repasse à faux puis à vrai, la phrase « n'est plus suivie » s'affiche alors que la relecture a repris. Cas rare (il faut d'abord une erreur définitive).
- `PHRASE_SIMULATION_NON_SUIVIE` conseille « rechargez la page » aussi pour un 403 ou un 404, où recharger ne montrera aucune production.
- La bande d'un pan (l.1173) passe le kWc du PAN. Sur un site à plusieurs pans, le P50 du site n'y est plus lu (c'est juste), mais la raison affichée devient « au prochain enregistrement » alors que la pose est enregistrée.

A REPRENDRE: A1, A2.

## B. `lot25/forme-toit` (634bd89f5, au-dessus de 9c7360e9d)

### B1. 634bd89f5 « Tracé libre » annule la forme retenue : ok
- `formesToit.ts` l.220-222 : `enAttente = null` dans le clic « Tracé libre ».
- `appliquerEnAttente` (l.190-195) ne fait plus rien ensuite, et la tuile `libre` est marquée (`choisie = 'libre'`).
- Le test `zones.test.ts` « ACAL1706 » passe par les vraies tuiles du DOM (`monterFormesToit`). Le cas 2 échouerait sans la ligne : `appliques` vaudrait 1.

### B2. 9c7360e9d : le départage ne lit pas les mêmes obstacles que le pavage (partiel)
- Le départage reçoit `freeGeomFrom(ctx.layoutPlan, ctx.obstacles).obstacles` (`roof-tool-pro11.ts` l.3416). Celui-ci construit (`freeMode.ts` l.95-98) :
  - l'anneau par `obstacleRing(o)`, le rectangle historique ;
  - le dégagement par `clearanceForType(o.type)`, celui du TYPE.
- Le pavage qu'il décale, lui, évite `anneauxObstruction(obstacles)` + `obstructionClearancesFor(obstacles)` (`roof-tool-pro11.ts` l.516, l.526) :
  - forme RÉELLE (polygone, disque) ;
  - dégagement PROPRE de l'obstacle s'il en porte un (`types.ts::degagementObstacle` l.628-632, CALX104 gabarit société).
- Scénario 1 (module dans le dégagement) : un obstacle posé depuis un gabarit société a `degagementM` = 1,0 m, alors que son type vaut 0,5 m. Le départage pousse le pavage vers lui et s'arrête à 0,5 m de l'obstacle. Des modules sont alors posés DANS le dégagement réel, contre le texte du commit (« ne pose plus un module … ni dans son dégagement »).
- Scénario 2 (refus à tort) : dégagement propre plus petit que celui du type, ou forme réelle plus petite que sa boîte. Le pavage d'origine est déjà « en violation » au sens du départage. Chaque pas échoue (`mouDisponible` s'arrête au premier), y compris en s'ÉLOIGNANT de l'obstacle, et le départage dit « Un obstacle borne le décalage ».
- L'alignement des rangées et la pose libre (`alignementRangees.ts` l.289/309/323, `layoutEditor.ts` l.597) ont la même lecture. C'est un écart plus ancien, que le commit présente comme « la même règle ».
- À reprendre : construire les obstacles du départage avec `anneauObstacle` + `degagementObstacle`, comme le pavage, et ajouter un test avec un obstacle à dégagement propre.

A REPRENDRE: B2 (9c7360e9d). 634bd89f5 : aucun.

## C. `lot25/clavier-carte` (702bd55f6 F1, 6ede199d3 F2, 20d89f0e0 Suppr)

### C1. RÉGRESSION (20d89f0e0) : en outil obstacle, Suppr supprime l'obstacle ET annonce « pas disponible »
- Le retrait de `modes: ['trace']` (`clavier.ts`, ancienne l.90-92) fait de nouveau réclamer Suppr par le plan du tracé en modes `obstacle`, `zone` et `mesure`.
- `gestesObstacle` (`obstaclesUi.ts` l.298-299) ne rend que `{ sortir }`. Donc `createClavier.frappe` (l.419-422) appelle `preventDefault()` puis annonce « Suppr : « … » n'est pas disponible en mode Obstacles. », SANS `stopPropagation`.
- L'écran React écoute `window` en bulle (`RaccourcisAtelier.jsx` l.44-66). Il ne consulte pas `defaultPrevented` et appelle `raccourcis.supprimer`, qui fait `obstaclesUi.deleteSelected()` si `ctx.selectedObsId` (`roof-tool-pro11.ts` l.4204-4208).
- Scénario : outil obstacle, on dessine une cheminée. `addObstacle` la SÉLECTIONNE (`obstaclesUi.ts` l.1535) et l'on reste en mode obstacle. On appuie sur Suppr : la cheminée est supprimée, et la zone d'annonce dit en même temps « n'est pas disponible ».
- L'utilisateur lit un refus et ne voit pas la suppression. C'est le cas exact que D5 avait réglé (« c'est l'écran qui supprime l'objet sélectionné ; le plan n'y dit plus « pas disponible » à côté »).
- Le test ajouté (`clavierEcran.test.ts`, « Suppr dans les outils … ») ne sélectionne aucun obstacle en mode obstacle. Le test existant « un obstacle sélectionné garde Suppr » tourne en POSE. Aucun des deux ne voit le cas.
- À reprendre : en `obstacle`/`zone`, soit un geste `supprimer` qui délègue (ou décline, `null`) quand `ctx.selectedObsId`, soit garder `modes` pour ces outils et ne réclamer Suppr qu'en `mesure`. Test : mode obstacle + obstacle sélectionné + Suppr ⇒ une suppression et aucune phrase « pas disponible ».

### C2. F1 (702bd55f6) : ok
- L'écouteur en CAPTURE sur `document` (`mapDraw.ts` l.1591-1600) ne traite que `Escape`, quand `calageActif` est vrai en pose.
- Il passe par `clavier.frappe`, qui garde `estChampDeSaisie` : un focus dans un champ garde sa touche.
- `stopPropagation` est appelé seulement si le geste a agi. Il arrête aussi la visite en bulle de `document` (l'éditeur de pose) et de `window` (React) : un seul propriétaire.
- Hors calage, `sortir` rend `null` en pose (l.1549) : le plan décline sans phrase étrangère.

### C3. F2 (6ede199d3) : ok
- `clavier.ts::aidePose` lit `lignesDePortee('atelier')` (supprimer/copier/coller) et `lignesDePortee('disposition')`, plus les flèches, Échap et l'aide.
- Le test vérifie que les libellés sont ceux des tables, et l'absence d'Entrée et de Retour arrière.

A REPRENDRE: C1.

## D. `lot25/types-ecrans` (0d35a1a26) : le compte de panneaux

- `shadingUi.ts` l.1365 : `phraseOmbrageParModule(readings, ctx.activePanelCellIndex, 0)`. Avec des indices, la phrase compte les POSÉS (l.414-416) ; sans indice, elle ne fait aucune lecture. La capacité `grid.count` n'est plus jamais prise pour le nombre de posés.
- Le net contre `origin/dev-lot24` revient au comportement d'avant (`pack.count` n'existait pas, donc 0), plus la déclaration de `recomputeHorizon`. Les tests portent les deux cas (0 indice ⇒ « non calculé » ; 3 indices ⇒ « 3 module(s) »).
- OPTIONNEL : le 3ᵉ paramètre `count` n'a plus qu'un appelant, qui passe 0. Par ailleurs, la phrase « (aucun module posé sur ce pan) » est fausse quand des modules sont posés mais que la scène n'a pas encore indexé les cellules (`scene3d.ts` l.2411 vide l'index avant le rendu, l.2158 le remplit). Ce défaut existait déjà et la branche ne l'aggrave pas.

A REPRENDRE: AUCUN.

## E. `lot25/vue-3d` (6d3dda43f ombre du toit, bd3f7a5f1 test de la jupe)

- `scene3d.ts::poserOmbreDesMurs` : le bâtiment ne projette plus. Un volume enfant invisible (`colorWrite:false`, `depthWrite:false`), 0,10 m plus court, porte l'ombre. Le bâtiment et la dalle restent receveurs. La libération est correcte : `disposeScene` fait `child.traverse(disposeObject)` (l.1697-1699), donc la géométrie et le matériau de l'enfant sont libérés.
- Page du client (`buildBareZoneRing`, l.2304-2328) : mêmes teintes (`teintesBatiment(jeuScene(), enPente)`) et mêmes matériaux visibles. Le volume ajouté n'écrit ni couleur ni profondeur. L'aspect est donc gardé, sauf l'ombre au sol, raccourcie du dernier décimètre de mur (environ 15 cm, selon le commit). Rien n'a été vu à l'écran : aucune capture.
- bd3f7a5f1 ne touche qu'à des tests. Il pose des assertions géométriques sur la jupe du chemin `renderScene` ; je n'ai pas rejoué le mutant annoncé.
- NON VÉRIFIÉ (à regarder à l'écran avant de clore ACAL2042 pour les toits EN PENTE) : la jupe garde `castShadow = true` (l.2002 atelier, l.2326 client). Son bord haut coïncide EXACTEMENT avec le bord de la dalle inclinée (`deckRiseAt` = 0,02 + …, l.1974-1975). Selon le raisonnement même du commit (des texels de plusieurs cm ne tranchent pas un écart de 2 cm), une bande peut subsister le long des rives d'un pan en pente. Je n'ai pas pu le confirmer sans rendu.

A REPRENDRE: AUCUN (sous réserve de la capture d'un toit en pente).

## Non couvert
Aucun test vitest ni Django joué, aucune capture ni navigateur. Le cas A2 n'a pas été rejoué. Les mutants annoncés par les commits n'ont pas été vérifiés.
