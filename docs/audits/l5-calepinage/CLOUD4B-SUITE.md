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

## 1. Numérotation des panneaux sans trou — construit, affichage seul

Le numéro AFFICHÉ = « premier numéro » du pan + rang parmi les panneaux réellement posés ; l'identifiant stocké
(`zones[].geometry.panels[].n`, clé `<pan>#<n>`) ne change pas.
- `8c9d82eee7` serveur : une seule fonction, `services/numeros_panneaux.py`, lue par le plan de pose, le plan de
  câblage, le DXF, le tableur, les chaînes et les messages. Rouge vu (tableur [2, 3, 5, …, 24]), puis vert.
- `e75fb72abb` atelier : `roofPro11/numerotation.ts::modulesAffiches` ; parité atelier / serveur sur le fichier de
  cas partagé `tests/fixtures/numeros_affiches.json` ; retrait, Annuler, Rétablir rendent les mêmes numéros.
- `dcca42de72` grille des chaînes de l'ERP ; `2555d297da` compense le budget de lignes de `chaines.py`.

**LE RENDU IMPRIMÉ CHANGE** (plan de pose, câblage) : empreinte refigée (`f3ccaa1974…`), `VERSION_RENDU` laissée à 5 —
à monter par l'orchestrateur du lot. Attentes existantes changées exprès : un pan 13-24 devient 1-12 (ACAL269),
DXF 7, 9 devient 1, 2 (ACAL1721), messages « un panneau retiré… ».

Chantiers : aucune référence figée à un numéro de panneau trouvée (installations, SAV : `PoseReelle` porte des
comptes). Seuls les documents déjà imprimés gardent les anciens numéros.

Exécuté à la tête assemblée : 860 tests serveur ciblés (planche, plan de pose, câblage, chaînes, exports,
production, empreinte) verts sur la vraie base ; outil de toit + parcours 2 738 verts ; `npm run check` sans
dépassement ; grille des chaînes 108 verts, eslint propre ; `e2eHooks` 3/3 ; garde de rendu, forme, placement OK.
Par la lane : frontend calepinage 4 258 verts ; suite `apps.calepinage` complète : 73 échecs identiques sur la base
seule (MinIO absent surtout, goldens non diagnostiqués). Seulement raisonné : un panneau ajouté à un emplacement
neuf s'affiche en dernier. Aucun rendu regardé à l'œil (navigateur, PDF).

Restes : D-ACAL-315 écrite porte sur les numéros de CHAÎNES ; pour les panneaux la source est la consigne de la
campagne (« la décision du fondateur est sans trou ») — à inscrire, et D-ACAL-341 (« repères stables », orchestrateur)
à remplacer dans `decisions.yml` (hors de cette lane). L'export CSV de l'ombrage par module écrit encore les
identifiants.

## Tour 2 — après le refus du vérificateur à `9f86db2343`

Refusion de `origin/lot69/integration-83` (conflits : `empreinte_livrable.py`, pris de l'intégration ;
`alignementRangees.test.ts`, les deux côtés gardés).

| Défaut | Commit | Preuve exécutée |
|---|---|---|
| (b) le document imprimé change sans monter la version | `dd49d4b7f7` | `VERSION_RENDU` 9 (7 = intégration, 8 pris ailleurs) ; `test_acal_empreinte_livrable` 12 verts |
| (a) les documents du chantier impriment les anciens numéros | `481a92cd10` | rouge : « Chaîne 1 : 4 modules, n°2, n°3, n°13, n°24 du pan Sud » au lieu de « du n°1 au n°4 » ; lecteurs ramenés à `numeros_panneaux.py` : `selectors_chantier` (check-list), `AffectationChaines.jsx` (« Module le plus mal exposé »), `ParcoursDuPan.jsx` (« Module n° ») |
| (c) un pan déjà câblé se renumérotait après un retrait | `a170ccaf45`, `2715291feb` | rouge puis vert, cas partagés (pan câblé avec retrait, pan non câblé avec retrait), parité atelier / serveur, Annuler / Rétablir ; empreinte de 9 refigée (`b59f2b98ec…`) |

Phrase affichée dans la liste des chaînes (`cal234-numeros-gardes`) dès que les numéros d'un pan câblé ne sont pas
exactement 1 à N : « Sur un pan câblé, les panneaux gardent leurs numéros : un panneau retiré laisse un numéro
vide. » Le rouge du test d'écran de cette phrase n'a pas été vu.

Exécuté à la tête assemblée (codes de retour 0) : 825 tests serveur ciblés sur la vraie base, flake8 des services et
sélecteurs, `numerotation` + `cablageHooks2` 128 verts, `npm run check`, grille des chaînes 109 verts, `e2eHooks`
3/3, `check_forme_code`, `check_test_placement`, `check_duplicats_litteraux` ; avant ces trois commits, à
`dd49d4b7f7` : outil de toit + parcours 2 767 verts. Par la lane : `roofPro11` 2 674 verts. Seulement lu : aucun
essai en navigateur, aucun PDF regardé, pas de build du frontend.

**À PORTER AU FONDATEUR — ce que « sans trou » vaut encore.**
- EFFET RÉEL de (c) : une conception normale avec chaînes a TOUS ses pans câblés ; « sans trou » ne s'y voit donc
  plus (de même pour l'estimateur public et une table d'affectation non lue : numéros stockés). Sept attentes que la
  branche avait passées en rangs sur des pans câblés (tableur, plan de câblage, DXF) sont revenues aux numéros
  stockés. Un pan troué puis câblé repasse des rangs aux numéros stockés.
- CONTRADICTION, mot pour mot : D-ACAL-341 (orchestrateur, à confirmer) — « Repères stables, sans renumérotation ;
  la feuille du pan dit « N panneaux ; repères propres à ce pan » » — contre la consigne « sans trou » sur un pan NON
  câblé avec retrait. Construit : « sans trou » sur le pan non câblé.
- D-ACAL-315 (fondateur, 22/12) porte sur les CHAÎNES (« Chaînes d'un calepinage : numéroter sans trou à l'affichage,
  ou garder les numéros servis ? »), pas sur les panneaux. D-ACAL-361 (orchestrateur) concorde avec (c).
- Restes : DXF — une table vide y vaut « non lue » ; en recalcul, le DXF garde les numéros stockés quand le plan de
  pose suit la table encore servie. `CheminementCables` non relancé après (c).
