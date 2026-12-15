# Critique lot 25 (c) — reprises de `origin/lot25/presentation-mesure` et outil de toit de `origin/lot25/types-ecrans`

Lecture seule, 15/12/2026. J'ai lancé `git fetch -q origin` puis `git show` depuis `suspicious-pasteur-9b857a`. Django est absent de l'hôte : aucun test du backend n'a été joué. J'ai joué vitest sur des copies `git archive` placées dans le scratchpad, avec une jonction vers `C:\dev\taqinor-nm-lot24\frontend\node_modules`. Les jonctions ont ensuite été retirées par `cmd /c rmdir`. `Test-Path` le confirme : la jonction n'existe plus (False) et `.bin\vitest` est toujours présent (True).

## A. Reprises de la critique (b) — 74a93c639, f8d6f1cbf, 63b12f5d1

### A1. Clé `option` (74a93c639) : verdict **ok**
- `presentation_compacte.py::_production_du_devis_lie` lit désormais `conception.get('option')`. C'est la clé que rend `ventes/selectors_calepinage.py::conception_retenue_du_devis` (l.502, `'option': option`) et celle que fige le contrat `calepinage/contract_samples/calepinage_conception_retenue.json` (`exemple.option = "sans"`, `exemple_option_avec.option = "avec"`).
- Le double de test `_conception_du_contrat` est LU dans le JSON du contrat, sans modification : `exemple` donne 35 modules, `exemple_option_avec` en donne 48. Les patchs visent les bons noms. `_devis_lie_actif` et `conception_du_devis_lie` sont importés DANS la fonction (`from ..devis import`, `from ..devis_retenu import`), donc les patchs `apps.calepinage.services.devis._devis_lie_actif` et `...devis_retenu.conception_du_devis_lie` agissent.
- Les tests rougiraient sans le correctif. Avec `option_retenue` lue, `option` vaut None, donc `kwh` vaut None et `assertEqual(bloc['kwh'], Decimal('5000'))` échoue. Ce point est établi à la lecture, le test n'a pas été joué.

### A2. Option acceptée (f8d6f1cbf) : verdict **ok**, avec une réserve facultative
- Valeurs réelles du champ : `ventes/models.py::Devis.OptionAcceptee` vaut `sans_batterie` | `avec_batterie`, `blank=True, default=''` (l.140-145). Le sélecteur `option_acceptee_du_devis` les traduit en `sans` | `avec`. Toute autre valeur, et la chaîne vide, donnent `''`.
- Isolation par société : le sélecteur ne fait AUCUNE requête, il lit un attribut du devis déjà chargé. Ce devis vient de `calepinage/services/devis.py::_devis_lie_actif` (l.1132-1142), qui refuse un devis dont `company_id != calepinage.company_id` ou un devis inactif. Verdict ok.
- Frontière : calepinage n'importe que `apps.ventes.selectors_calepinage` (`option_acceptee_du_devis`, `production_imprimee_detaillee`, `production_imprimee_du_devis`). Il n'importe aucun modèle ni aucune vue de ventes. Verdict ok.
- Option acceptée différente de la recommandée :
  - `option` prend la valeur acceptée, `kwh = production_imprimee_du_devis(devis, option='sans')`. C'est la production imprimée de CETTE option (`par_option.get(option)`, l.877-880).
  - `modules` passe à None. Dans `_production_du_devis_html`, `_taille` n'est pas imprimée et la comparaison `poses != modules` saute (`if modules and poses ...`).
  - Rien d'autre de la conception n'est imprimé : `grep conception` dans `presentation_compacte.py` ne trouve que les l.229-235.
  - Le test `test_devis_accepte_l_option_acceptee_decide_pas_la_recommandee` affirme 5000, `modules` None, « (5000 kWh/an) » et l'absence de « 48 module ». Sans le correctif il rougirait sur 6000 et 48. Établi à la lecture, non joué.
- Devis à une option : `cycle_vie.py::_option_offerte` (l.1238-1252) rend `option or deduite`. Un devis accepté à UNE option porte donc TOUJOURS `option_acceptee` : `avec_batterie` si `scenario == 'Avec batterie'`, `sans_batterie` sinon. Il n'est pas vide, contrairement à ce que dit le commentaire du modèle. Il y a deux cas.
  - Cas courant : réseau seul (`sans`/`sans`) ou batterie seule (`avec`/`avec`, le repli du builder donne « Avec batterie »). L'option acceptée égale l'option de la conception, rien ne change. Le kWh, lui, ne change JAMAIS sur une option unique, car `production_imprimee_du_devis` rend `unique` dès qu'il existe (`if unique is not None or not option: return unique`).
  - Cas limite : le scénario stocké contredit les lignes (« devis rétréci », `builder.py` l.1027-1039 contre `conception_retenue_du_devis` l.486-487, `option = 'avec' if avec_servable`). La taille (modules) est alors OMISE, le kWh reste exact. Ce n'est pas un chiffre faux : c'est une perte d'information, voir FACULTATIF. Pour un devis rétréci à variantes dont la recommandée est l'autre option, c'est même une correction, puisqu'on imprimait la taille de l'option non servie.
- Non vérifié : aucun test Django n'a été joué.

### A3. 63b12f5d1 : verdict **ok**
Libellé et `help` seuls (deux chaînes). Cela répond aux deux remarques facultatives de la critique (b). Aucun changement de comportement.

## B. `origin/lot25/types-ecrans` — 7439a4cfb, be007aa5d, 62ec35e04

### B1. 7439a4cfb (`prefill.ts::serializeMeasurements`) : verdict **ok**, typage seul
Le diff change une seule ligne : `for (const m of list)` devient `for (const m of list as readonly Measurement[])`. Une assertion de type s'efface à la compilation. Le comportement est identique.

### B2. be007aa5d (`types.ts::ProductionApiResponse.source`) : verdict **ok**, typage seul
L'import `type ProductionSource` devient `type PerKwcProduction`, et `source: PerKwcProduction['source']`. `git grep ProductionSource` ne trouve aucune exportation de ce type. `productionEngine.ts:73-75` définit bien `source: 'pvgis' | 'pvgis-monthly' | 'estimate'`. Ce sont des imports `type` seuls, aucun code émis.

### B3. 62ec35e04 (`shadingUi.ts:1364`, `pack?.count` remplacé par `grid.count`) : verdict **régression**, BLOQUANT
**Ce que vaut `grid.count`** : c'est la CAPACITÉ du pavage, pas le nombre de modules posés.
- `estimatorBrainV2.ts::PanelGrid.count`.
- `optimizer.ts::renderConfig` (l.698-699, « jamais la capacité max de la config ») pose `placed = poseSousSeuil(grid).placed`, et `placedFor(grid)` vaut le minimum entre le besoin et `grid.count` (l.535, l.547 « `placedFor`, qui ne lit que `count` »). Puis il appelle `renderScene(..., placed)`.

**Ce que veut `phraseOmbrageParModule`** : sa doc (l.405-408) dit « sur les panneaux POSÉS seulement : `indicesPoses`, sinon les `count` premières cellules — la même règle que `scene3d.ts` ». Le commentaire de l'appelant (l.1363) dit « jamais toutes les cellules du pavage ». Or `scene3d.ts::renderScene` dessine `grid.panels.slice(0, maxCount)` (l.2421-2423). La `count` passée à `buildZoneMeshes` est `drawnPanels.length` (l.2434), pas `grid.count`. L'équivalent côté contexte est `ctx.layoutOptimalCount = min(panels.length, maxCount)` (l.2393). `grid.count` n'est donc PAS le nombre voulu.

**L'appel en production est réel** :
- `renderModuleShadeReadings` est interne à `shadingUi.ts`. Il est appelé par `recomputeShading` (l.1110), par `rafraichirAccesPublie` (l.1170, via `rafraichirOmbres`) et une fois à l'amorçage (l.1650).
- `roof-tool-pro11.ts:1403` (`recomputeShading: () => shadingUi.recomputeShading()`) et `roof-tool-pro11.ts:1932` (`shadingUi.rafraichirOmbres()`) l'atteignent.
- `recomputeShading` appelle `recalcDisplays()` AVANT `renderModuleShadeReadings()`. La scène est donc rebâtie et `ctx.activePanelCellIndex` est à jour.

**Le cas « non calculé à tort » annoncé n'existe pas en production** :
- `ctx.layoutPlan` n'est posé que dans `scene3d.ts::renderScene` (l.2392). C'est le seul écrivain, avec la remise à null de `roof-tool-pro11.ts:2548/2633`.
- Le même rendu remet les indices à vide (l.2411) puis les rend égaux aux cellules dessinées du pan actif (`buildZoneMeshes`, l.1993-1998 et 2158, sans `return` intermédiaire sur ce chemin).
- Donc, quand `layoutPlan` existe, des indices vides signifient qu'AUCUNE cellule n'est dessinée. C'est le cas quand la pose est masquée (`poseMasquee.ts::celluleDessinee`, « Jamais quand la pose est masquée », étape Toit du Guidé) ou quand la pose vaut 0.
- Dans ces cas, l'ancien texte « non calculé (aucun module posé sur ce pan) » était VRAI.

**Le chiffre affiché maintenant est faux** :
- Les heures sont bien calculées, mais sur des cellules NON posées.
- Le compte « N module(s) » est la capacité du pan. On présente au calepineur N modules lus alors qu'aucun n'est posé.
- Il y a aussi un cas hors du chemin de production observé : si les indices étaient vides avec une pose partielle, on lirait toutes les cellules de capacité, ce que la phrase interdit expressément.

**Preuve exécutée** (copies `git archive` de `origin/lot25/types-ecrans` et de `be007aa5d`, c'est-à-dire sans le correctif, puis `vitest run` sur `shadingUi.test.ts`). J'ai ajouté une sonde, copie du nouveau test avec `layoutOptimalCount: 0` (rien de posé), `activePanelCellIndex: []`, `grid.count: 5` :
- AVEC le correctif : `"Ombrage par module (lecture géométrique, 5 module(s)) : aucune heure masquée — les obstructions renseignées ne couvrent la trajectoire solaire d'aucun module."`
- SANS le correctif : `"Ombrage par module : non …"` (non calculé).
- Le nouveau test : vert avec le correctif, rouge sans (`expected 'Ombrage par module : non calculé (auc…' not to contain 'non calculé'`). Il ne départage rien : il pose `grid.count = 5 = panels.length = layoutOptimalCount` et des indices vides, un état que la production ne produit pas avec des modules posés.
- Le reste du fichier : 105/106 tests passent avec le correctif, 104/106 sans. Dans les deux copies, un échec vient de l'environnement (`ACAL1921 … Racine du dépôt introuvable`, la copie du scratchpad n'est pas le dépôt). Sans le correctif, le second échec est le nouveau test.

**`recomputeHorizon` ajouté à l'interface `ShadingUi`** : verdict ok. Il est rendu par l'objet (l.1688) et appelé par `roof-tool-pro11.ts:2439` et `:2621`. C'est du typage seul.

## FACULTATIF
- A2 : pour un devis à UNE option dont le scénario stocké contredit les lignes (`option_acceptee` déduite du scénario ≠ `option` de la conception), la taille est omise. Le kWh reste exact. Comparer à `conception['deux_options']` avant d'écraser `modules` garderait la taille d'un devis à option unique.
- A2 : le commentaire de `Devis.option_acceptee` (« vide pour un devis à option unique ») est contredit par `_option_offerte` (`return option or deduite`).
- B3 : le message de commit de 62ec35e04 annonce un « vrai défaut » que la production n'atteint pas (voir plus haut).

## NON VÉRIFIÉ
Aucun test Django n'a été joué (A1, A2). eslint et `astro check` ne l'ont pas été non plus : le typage de B1, B2 et B3 a été jugé à la lecture.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/shadingUi.ts:1364 (`renderModuleShadeReadings`, commit 62ec35e04) — ne pas passer `ctx.layoutPlan?.grid.count` (capacité du pavage). Sans indice de cellule posée, aucune cellule n'est dessinée : passer `0`, pour garder « non calculé (aucun module posé) » et le typage. À défaut, passer un nombre de cellules DESSINÉES (pas `layoutOptimalCount` seul, qui ignore la pose masquée). Remplacer le test `shadingUi.test.ts` « sans indices de cellules posées… (grid.count) » par : indices vides et `grid.count` > 0 donnent « non calculé », plus un cas où la capacité est supérieure à la pose.
