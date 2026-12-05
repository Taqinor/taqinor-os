# Vérification des preuves R4 (lot 17-d), 2026-12-05

Vérificateur indépendant, en lecture seule. Sources relues : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R4.md`,
les scripts, `.out` et `.json`, et les captures de `C:/dev/taqinor-pile-revue/tmp/preuves/R4/` (ouvertes une par une) ;
le texte complet des tâches dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 861, 934, 946, 949, 1109, 1113, 1131, 1133, 1138) ;
le code sur la branche dev-lot15. Je n'ai rien rejoué sur la pile ; aucun test lancé.
Seuil appliqué : la clause « Preuve en direct » de chaque tâche doit être AFFIRMÉE à l'écran (ACAL1031). Une clause du Then
qui n'est pas dans la preuve en direct et qui n'est pas jouée est notée comme écart.

## Verdicts sur les tâches annoncées PROUVEE

| id | verdict | ce qui prouve, clause par clause | ce qui manque |
|---|---|---|---|
| ACAL546 | COCHABLE AVEC ÉCART | Bloc ouvert, cinq en-têtes Configuration / Panneaux / kWc / kWh/an / % du besoin, puces « Objectif du classement » au-dessus, ligne « ✓ Recommandé · … » en tête : `a2_546_tri_kwh.png`. Tri kWh/an décroissant puis croissant, ligne recommandée épinglée : `a2.out` (`tri_kWh/an`, `tri_kwh_2`). Clic sur la ligne « 15° · orienté sud-est (165°) · portrait » : inclinaison 30° → 15°, titre changé, plan pivoté : `a2.out` (`avant`/`apres`) et `a2_546_apres_clic.png`. `data-sans-montant="1"`, 118 lignes, aucun MAD/DH dans le bloc : `a1.out` (`cmp_attr: "1"`, `nrows: 118`, `mad: false`). | Le filtre `rp9-matrix-filter` n'a pas été actionné (seulement visible sur la capture) ; le cas toit en pente (≤ 4 lignes de `paintPitchedComparison`) n'est pas monté. Ces deux clauses du Then ne sont pas dans la preuve en direct. Aucune décision de `decisions.yml` ne couvre leur absence. |
| ACAL470 | NON COCHABLE | 12 000 : champ à 12 et note « 12 panneaux donnent 12 675 kWh/an » (`a2.out` `cible_12000`, capture `a2_470_cible_12000.png`). 999 999 : champ à 30 et « Le toit donne au plus 29 093 kWh/an avec 30 panneaux en paysage » (`a2.out` `cible_999999`). Cible vide au rechargement : voulu (Persistance « la cible n'est pas rangée » ; Hors périmètre « persistance de la cible »). | La clause « lire N et l'énergie de la carte ≥ 12 000 » est CONTREDITE à l'écran : sur la même carte, la case PRODUCTION affiche « 7 580 kWh/an · simulation » (capture `a2_470_cible_12000.png` ; `a2.out` `prod`), sous la note qui annonce 12 675 kWh/an pour les mêmes 12 panneaux. Le contrôle de R4 (« 11 × ~1 056 < 12 000 ») est circulaire : il réutilise le rendement que le module a lui-même appliqué. Ce rendement n'est affiché nulle part dans l'ERP. Voir le défaut D1. |
| ACAL585 | COCHABLE AVEC ÉCART | Saisie 2 / 10 / 0,03 / « notice du châssis », puis « Remplir » : 20 posés, un multiple de 20, et note « 1 châssis de 2 × 10 posés » (`a4.out` `t2_saisi`, `t3_remplir` ; captures `a4_585_apres_remplir.png` et `a4_585_toit.png`, où l'on voit un bloc de 2 rangs × 10). Après enregistrement et rechargement (« Enregistré à 10:11 »), les quatre champs reviennent (`a4.out` `reouv` ; `a4_585_reouverture.png`). Champs vidés : 28 posés, comme avant la saisie (`a4.out` `t4_vide` = `t1`, preuve `.out` seulement). | Non joués : le motif Est-Ouest « châssis N × M : poses au sud seulement » et le refus d'une valeur ≤ 0 ou d'une source vide. Ces clauses du Then ne sont pas dans la preuve en direct ; aucune décision ne les couvre. Effet de bord : après `t4_vide`, R4 n'a pas enregistré, donc le châssis 2 × 10 est resté dans le calepinage 406. Cela fausse a6 (voir ACAL552). |
| ACAL607 | COCHABLE | Après le calcul du terrain (710 Wc) et l'enregistrement (« Enregistré à 10:17 » sur la capture), le tableau Site affiche « Champ au sol 132 modules 93,72 kWc » ; le total du bâtiment et du site vaut 145 modules / 103,02 kWc (= 9,3 + 93,72) : `a8_607_site.png`, `a8.out` `site`. 132 × 710 ÷ 1 000 = 93,72. | Clause « `moduleWc` absent ⇒ motif » non jouée : elle n'est pas dans la preuve en direct (couverte par le test unitaire de la tâche). |
| ACAL610 | COCHABLE | Cellule `cal-terrain-kwc` : « 93,72 kWc · Puissance du champ (modules posés × puissance saisie) » après le calcul (`a8_610_calcule_30x22.png`, `a8.out` `calcule`) et identique après rechargement (`a8_610_relu.png`, `relu`). `noenreg: 1` ne veut pas dire « non enregistré » : la capture relue porte « Enregistré à 10:17 » et l'en-tête « 145 panneaux ». | « — / Puissance non calculable » n'est pas joué (hors preuve en direct). La grille à cinq colonnes `sm:grid-cols-5` a été remplacée par `@3xl:grid-cols-5` (requêtes de conteneur), comme l'assertent `frontend/src/features/calepinage/ModeTerrain.test.jsx` l. 66-67 : l'empilement vu sur la capture est voulu. |

## Défauts et observations, confrontés au code

**D1, ACAL470 (confirmé : deux chiffres pour une valeur).** Le rendement par panneau vient de
`apps/web/src/scripts/roofPro11/optimizer.ts` (objet de retour, `etatCarte`, l. 1767 : `derniereCarte.annualKwh / derniereCarte.count`,
l'estimation du navigateur). Il est appliqué par `apps/web/src/scripts/roof-tool-pro11.ts` (écouteur `rp9-cible-kwh`, l. 3074-3080)
au travers de `cibleProduction.ts::cibleDepuisCarte`. En ERP, `optimizer.ts::paintCard` (l. 1144-1145) affiche à la place la production
SERVIE, ou `affichageErp.ts::productionSansServie` (« … · simulation »). Résultat : la note et la case Production donnent deux
productions différentes pour les mêmes 12 panneaux. D-ACAL-86 (un seul chiffre par valeur) et D-ACAL-97 (pendant le dessin, la
production vient du moteur) vont contre cet état ; aucune décision ne le couvre. Correction minimale, à trancher par l'orchestrateur :
en ERP, étiqueter la phrase de `phraseCible` « (estimation) », comme la carte ACAL547 le fait déjà, ou bien la calculer sur le
rendement servi. La clause de la tâche ne pourra se prouver que d'une de ces deux façons.

**D2, ACAL547 (DEFAUT confirmé sur deux points sur trois).**
- « 3 cartes au lieu de 4 » : FAUX, le cas est mal monté. Le toit 20 × 12 est tracé plein sud. `apps/web/src/lib/estimatorBrainV6.ts`
  (l. 730) ne crée de lignes `aligned` que si l'écart au sud est d'au moins 2°. `optimizer.ts::pickVariantCards` omet alors la
  catégorie, comme le prévoient son docstring et la tâche (« une catégorie sans ligne est absente »). Pour prouver « quatre cartes »,
  il faut un toit tourné d'au moins 2° par rapport au sud.
- « 24 panneaux suffisent (735 %) » pour un besoin de 4 : CONFIRMÉ (`a3.out` `cartes[0]`, `a3_547_cartes.png`).
  `optimizer.ts::buildMatrix` (l. 1707) passe `neededPanelsPose: ctx.neededPanels` (72, ACAL1918). Chaque ligne vaut donc
  `placedCount = min(72, fit)` (`estimatorBrainV6.ts` l. 379, 693). Le plus petit `placedCount` à ≥ 100 % est alors la plus petite
  CAPACITÉ du toit, et non le plus petit nombre qui couvre le besoin. Le titre de la tâche n'est pas tenu.
  Correction minimale dans `optimizer.ts::pickVariantCards` : pour `couvre-besoin`, n = ⌈`targetAnnualKwh` ÷ (`annualKwh` ÷ `placedCount`)⌉,
  borné par `fitCount`, puis le plus petit n parmi les lignes ; la phrase et le pourcentage se calculent sur ce n.
- « un clic pose 28 et non 24 » : CONFIRMÉ (`a4.out` `apres_carte` : « 28 × 715 W », « Plein sud 30° · portrait » ;
  `a4_547_apres_clic.png`). `optimizer.ts::applyVariant` (l. 1271-1287) fixe `ctx.sel` et les verrous, mais jamais le nombre :
  `liveResolveFlat` pose min(besoin 72, ce qui tient au solveur vivant = 28). Correction minimale : pour la carte `couvre-besoin`,
  poser le besoin à `c.count` (avec `neededAuto` à faux, par le chemin de `setNeeded`) avant `liveResolveFlat`.
  Le balayage (24) et le solveur vivant (28) ne donnent pas non plus le même nombre pour la même configuration : relevé, cause non cherchée.

**ACAL552 : R4 se trompe sur le défaut (cas contaminé). La tâche reste NON PROUVÉE.** Le calepinage 406 garde le châssis 2 × 10
enregistré par a4 : enregistrement à `a4.mjs` l. 19, champs relus en `reouv`, puis vidés SANS enregistrement. a6 s'ouvre donc
à 20 panneaux = 1 châssis (en-tête de `a6_552_obstacle_pose.png`). `optimizer.ts::paveDuGagnant` passe ce châssis à `packConfig`,
et `lignesSensDePose` compte `pack.landscape`. Or 10 modules en paysage (≈ 10 × 2,38 m) ne tiennent pas sur un toit de 20 m
moins ses retraits : « Paysage : 0 panneaux, accès —» est donc le vrai compte. La partie « sans obstruction : rien » est vue
(`a6.out` `orient_zone_403` : hôte `rp9-orient-ombre` caché). Reste NON tranché : après le clic sur Paysage, le titre dit « paysage »
et le total affiche toujours 20 × 715 W (`a6.out` `apres_clic`), alors que le plan de `a6_552_apres_clic.png` ne montre plus de
panneaux. Il faut rejouer sur un pan sans châssis, avec une cheminée, pour lire deux lignes chiffrées et l'effet du clic.

**ACAL577 : NON JOUÉE, et la preuve en direct ne peut pas se faire telle qu'elle est écrite.** `Traduction.regle_coupures` n'est
lue par aucun code hors tests (grep : `services/traduction.py` l. 168 et 797 seulement ; la tâche le dit elle-même : « lue par
les tests seulement »). La « phrase de règle » n'atteint donc aucun écran ni aucune réponse. Le geste proposé par R4 (régler
`rp9-coupure-*`, enregistrer, lire la règle) ne peut pas aboutir. Il faut une décision : soit réécrire la preuve (comparer le compte
serveur avec et sans coupure, par `POST moteur/pose/`), soit ajouter un lecteur.

**ACAL579 : NON JOUÉE, confirmé.** `a5.out` : le champ « Portée entre pieds (m) / Source » est présent ; la scène 3D est un canevas,
sans aucun compteur dans le DOM. Geste manquant : sur un toit plat d'une seule rangée de 12 modules contigus, capture 3D zoomée
avec 13 triangles ; saisir 2,4 m et une source : 7 ; rouvrir : 7 ; vider : 13 ; la visionneuse client garde 13.

**Pastille Orientation « Plein sud ✓ » après un clic sur une ligne sud-est : CONFIRMÉ, hors périmètre d'ACAL546.**
`apps/web/src/scripts/roofPro11/matrix.ts::renderMatrixRow` (l. 247-275) rend la ligne sans mettre à jour `ctx.sel` ni les pastilles.
Une ligne `azimuthAxis: 'span'` (165°) n'a d'ailleurs aucune pastille : seules `data-azimuth="south"|"aligned"` existent
(`frontend/src/features/calepinage/atelier/BuilderToit.jsx` l. 44-45). « Plein sud » reste donc pressé pendant que la pose est à 165°.
Correction minimale : dans `renderMatrixRow`, dépresser les pastilles `[data-azimuth]` quand `r.azimuthAxis === 'span'` et
synchroniser famille, inclinaison et sens. Il faut une tâche neuve : ACAL546 se limite à la règle « applique la pose », qui est tenue.

**72 panneaux posés pour un besoin de 4 : voulu, d'après le code.** En mode calepinage sans cible vendue, le nombre est
redérivé de `monthlyBill()`, absent en ERP, donc 0 ; `optimizer.ts::placedFor` pose alors ce qui tient (CAL37, commentaire de
`roof-tool-pro11.ts` l. 2005-2018). ACAL1505 garde volontairement `monthlyBill()` pour le solveur vivant (« le nombre posé ne change pas »).
La note le dit honnêtement : « 72 posés / 4 cible · 68 de plus que la cible ». Non vérifié : pourquoi le calepinage 403 s'est
ouvert à 6, soit à sa cible.

**Champ `rp9-cible-kwh` vide après rechargement : voulu** (ACAL470, Persistance et Hors périmètre).

**4 réponses 403 en console : non attribuables aux gestes relus.** Il y en a exactement 2 par chargement de page, dans tous les runs
(a1, a3, a5, a7 : 2 ; a2, a4, a8, qui rechargent une fois : 4 ; a6 : 0). Les URL ne sont pas capturées (« Failed to load resource »
sans adresse). Cause non identifiée.

## Remarques OPTIONNELLES (hors des tâches relues)
- `a8_610_relu.png` : la puce « pas inter-rangées non mesurable (moins de deux rangées posées) » apparaît à côté de
  « 6,1 m · pas inter-rangées (mesuré sur le plan) », et le mini-plan montre 3 rangées. Le motif vient de `apps/web/src/scripts/roofPro11/scene3d.ts`
  (l. 2969-2971, `plan.rangees` absent du plan relu). La cause annoncée est fausse ; reste à rattacher à la tâche du pas (ACAL609 ?). Non approfondi.
- Bandeau « Brouillon d'un autre poste » : c'est l'effet des sessions successives des scripts (même compte), pas un défaut relu.
