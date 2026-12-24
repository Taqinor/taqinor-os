# Cloud 4b — suite (numérotation, retraits, annuler, aligner)

Branche `lot69/cloud4b-suite`, partie de `origin/lot69/base-73b` (`b8fbad3093`). Suite de
`lot69/cloud4-obstacles` (gelée à `e0a91757cd`, compte rendu `CLOUD4-OBSTACLES.md`).

## 2. Retrait latéral + acrotère : atelier et serveur ne posent pas pareil — À TRANCHER, rien d'aligné

Vérification en lecture seule à `b8fbad3093`, les deux moteurs EXÉCUTÉS hors dépôt (`packConfig` côté atelier ;
`composerEntreeMoteur` → `perf.optimiser_economique` côté serveur), toits rectangulaires sans obstacle, module
2,384 × 1,303, allée par défaut. Rien joué à l'écran ; toits en pente, polygones et obstacles non mesurés.

**Aucune règle écrite** (ni fondateur ni orchestrateur) : rien dans `docs/audits/decisions.yml` ni dans
`docs/claude-memory/`. Seuls des textes de code, qui se contredisent :
- somme : `core/calepinage/types.py:431-449` (« rive + acrotère ») ;
- plus grand : `apps/web/src/lib/roofPro2.ts:97-116` (« distance minimale à n'importe quelle rive »), appliqué par
  le pavage de l'atelier ;
- `apps/web/src/lib/roofPro2.ts:186-192` (`describeSetbacks`) AFFICHE la somme que le pavage n'applique pas ;
- `ventes/calepinage_options.py:306-317` prend le plus grand des trois, sans lire le joint.

**Trois écarts, tous visibles** par la carte « Remplissage automatique » et le panneau des allées (qui envoient les
quatre retraits à `moteur/calculer/` ; « Appliquer ce plan » pose le plan du serveur dans la scène) :

| Écart | Atelier | Serveur | Mesure (atelier / serveur) |
|---|---|---|---|
| Latéral et acrotère ensemble | le plus grand | la somme | 15 × 10 portrait 30 / 20 ; 20 × 12 paysage 42 / 35 ; 10 × 8 paysage 12 / 9 |
| Acrotère en bout de rangée | compté (plus grand) | ignoré | 20 × 12 portrait, 0,5 / 0,5 / 1 / 0 : 39 / 42 |
| Axes latéral / extrémité | le latéral borne les bouts de rangée | le latéral borne la première et la dernière rangée | 20 × 12 : latéral 2 m 36 / 28 ; extrémité 2 m 28 / 36 (en permutant, les comptes coïncident) |

Un écart indépendant subsiste même aligné (30 × 20 portrait : 126 / 132), sans doute le pas entre rangées — non
cherché. Les défauts diffèrent aussi (serveur 0,35 / 0,35 / 0 / 0, atelier 0,5 / 0,5 / 0,5 / 0) mais l'atelier envoie
toujours ses valeurs. Aucun test de parité du PAVAGE n'existe (`entreeMoteur.test.ts:172` fige même le croisement).

**Pourquoi rien n'est aligné ici :** la règle est une décision du fondateur (elle change le nombre de panneaux
vendus), et les deux côtés à modifier sont hors des dossiers de cette lane (`apps/web/src/lib/`,
`backend/django_core/core/calepinage/`). Lecture du vérificateur, PAS une décision : « l'acrotère est une distance
minimale à toute rive : le plus grand, sur les deux axes ; extrémité + joint reste une somme », puis aligner le
SERVEUR (seul `moteur/calculer/` change, il n'écrit rien), permuter latéral et extrémité dans
`entreeMoteur.ts::rivesDe`, corriger « total rive+acrotère », ajouter un fichier de cas partagé pour la parité sur
50 toits. Aligner l'atelier sur la somme ferait au contraire baisser chaque nouveau pavage aux défauts
(15 × 10 portrait : 30 → 27, voire 18) et contredirait `setbacksPV63.test.ts`.

## 3. Annuler après « Retirer un panneau » — tenait déjà

Outil réel en jsdom (vrai solveur) : 15 panneaux « 10,80 kWc » → retrait 14 « 10,08 » → Annuler 15 → Rétablir 14 ;
aussi après trois retraits, et après un retrait suivi d'un changement de marge. Aucun code produit changé ; le test
est ajouté (`949129b217`). Restes vus, non corrigés : après un changement de marge, la note de pose garde l'ancien
texte (« Action rétablie — 14 panneaux posés. » avec 15 à l'écran) ; le changement de marge repave en abandonnant le
retrait. Rien joué en vrai navigateur sur cette branche (le rejeu de cloud4 l'avait vu tenir).

## 4. « Aligner les rangées » — propriété sur 200 toits, deux causes corrigées

Test de propriété à graine fixe (`73d9d14811`, environ 15 s) : 200 tirages, 181 avec une pose, plats et en pente,
retraits variés, avec et sans obstacle, chaque mode d'alignement. Rouge sur l'ancien code : 280 échecs sur 518
alignements. Vert : 0 échec sur 516.
- `048c1a632a` : l'alignement ne respectait que le retrait latéral ; des modules entraient dans le retrait
  d'acrotère ou de pourtour (cas nommé graine 1).
- `bf7f4edd4d` : une rangée à trous plus large que la place libre était déplacée en bloc et sortait de la marge
  (cas nommé graine 35) ; elle reste en place.
Aucun contre-exemple de chevauchement ni de panneau dans un obstacle ; le compte ne change à aucun alignement.
Exécuté à la tête assemblée : `alignementRangees.test.ts` + parcours 146 verts, `npm run check` sans dépassement,
forme et placement OK ; par la lane : `roofPro11` + parcours 2 736 verts. Non joué à l'écran.
