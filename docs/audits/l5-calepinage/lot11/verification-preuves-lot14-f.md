# Vérification des preuves — lot 14-f (calepinage L5, électrique)

- Trace vérifiée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P36.md` (code servi `c5ea98c4e`).
- HEAD au moment de la vérification : `6aeecb3e6` (vérification commencée à `02dfdaa5b`). `c5ea98c4e` est ancêtre de HEAD.
- `git log c5ea98c4e..HEAD --oneline -- etatVerdict.js VerdictElectrique.helpers.js Raccordement.helpers.js configurations_onduleur.py raccordement.py pret_a_envoyer.py explications.json electrique.py` : **vide**. Aucun défaut ci-dessous n'est déjà corrigé.
- Commits des tâches présents dans le code servi : 99930f120, 3726f42d3, 7b1f6dca0, 563d0862e, 12e394a58, 3dc0e36b9, fb768e20b.
- Captures ouvertes (`C:/dev/taqinor-pile-revue/tmp/preuves/P36/`) : 1537_a/b/c, 1516_a/b/c/d, 1516_chromium_apres_raccord, 1547_a/b/c, 1541_a/b, 1535_a, 1538_a/d/e/f/g/h/i, 1540_a, 879_a/b/c, 1188_a/b/c/d. Toutes en 1440 × 900 (en-tête PNG lu). Navigateur : Chromium (Playwright, `h.mjs`/`lib.mjs`), WebKit pour 1516_d seulement.
- Scripts relus : t1537/t1537b, t15 (1547), t26 (1541, 1535), t22/t23/t24/t25 (1188), t27 (879), t7/t8/t9/t12/t13 (1538). `1188_e` (t25) n'existe pas.

---

## ACAL1537 — bulle d'écrêtage sur l'Imp d'entrée (plan l.1697) — revendiqué PROUVÉE

| Clause | Preuve | Jugement |
|---|---|---|
| Given : une chaîne dont l'Imp dépasse le courant admissible d'une entrée | 1537_b : 1 × 20 sur onduleur 10 kW, Imp 17,5 A > 13,5 A (panneau différent de celui du plan, 17,6 A) | substitut recevable (même caractéristique : Imp > courant d'entrée) |
| La bulle dit « ce panneau ne convient pas à cet onduleur », jamais « répartir » | 1537_b : « … ce panneau ne convient pas à cet onduleur — ÉCRÊTAGE permanent, prendre un onduleur à entrées plus larges » ; aucun « répartir » | vu à l'écran |
| La ligne reste « sous réserve » (alerte, pas bloquant) | 1537_b : « Compatible sous réserve » | vu à l'écran |
| Preuve en direct : Chromium 1440 × 900 | en-tête PNG 1440 × 900, `h.mjs` Chromium | ok |

**Verdict : COCHABLE.**

OPTIONNEL : l'aide statique « ? » de la ligne « Courant des panneaux » (1537_c) dit encore « revoyez les chaînes, par exemple avec moins de panneaux en parallèle sur une entrée ». C'est un texte générique, hors du texte de la tâche.

## ACAL1516 — couleur par chaîne sur la carte (plan l.1676) — revendiqué PROUVÉE

| Clause | Preuve | Jugement |
|---|---|---|
| Given : deux chaînes sur deux entrées | auto-raccord a donné 1 × 20 (1516_chromium_apres_raccord) ; affectation manuelle 2 × 10 posée | substitut recevable |
| Chaque chaîne a sa couleur et la légende la nomme | 1516_c (Chromium) et 1516_d (WebKit), après rechargement : chaîne 1 bleue, chaîne 2 orange, légende « Chaîne 1 · entrée 1 / Chaîne 2 · entrée 2 » | vu à l'écran |
| Preuve en direct : « capture 1440 × 900 en Chromium et WebKit **à côté de** `Electrique.dc.html` » | aucune mise côte à côte avec la maquette | **manquante** (précédent lot14-a) |

Constat en plus, sur 1516_b : juste après « Enregistrer l'affectation manuelle », la carte reste uniforme et l'en-tête dit encore « 1 × 20 panneaux » alors que la légende dit « Chaîne 1 (10) / Chaîne 2 (10) ». Cela fait deux chiffres pour une même valeur, et seul un rechargement les accorde. Je n'ai pas localisé la cause dans le code : la carte et l'en-tête ne relisent pas la conception après l'enregistrement de l'affectation.

**Verdict : PAS COCHABLE.**
- Clause manquante : la comparaison avec la maquette.
- Geste : ouvrir `Electrique.dc.html` en file:// à 1440 × 900 et la poser à côté de 1516_c et de 1516_d.
- Défaut à suivre : la carte et l'en-tête sont périmés après l'enregistrement (correction n° 8).

OPTIONNEL : l'étiquette « Chaîne 2 » est posée sur des modules bleus (chaîne 1).

## ACAL1547 — parcours de zone et module de départ relus (plan l.1707) — revendiqué PROUVÉE

| Clause | Preuve | Jugement |
|---|---|---|
| Choisir « Aller-retour » et module n° 14, enregistrer | 1547_a, 1547_b (identiques, choisis avant l'enregistrement) | vu |
| Après rechargement, les valeurs sont relues du serveur | 1547_c après `page.goto` (t15 `go()`) : « Zone 1 — parcours / Aller-retour / Module n° 14 ». La bannière « BROUILLON LOCAL » est visible, mais la valeur vient du serveur. | vu |
| Given du plan : « calepinage 2003 (écrit par script : **à confirmer sur un calepinage dessiné à la main**) » | le montage est une copie de 294 ; le relecteur reconnaît qu'il n'est pas dessiné à la main | **manquante** |

**Verdict : PAS COCHABLE.**
- Geste : dans l'atelier, dessiner un pan à la main, le remplir de panneaux, choisir Aller-retour et le module n° 14, enregistrer, recharger, capturer en Chromium à 1440 × 900.

## ACAL1541 — import CSV de l'affectation, en français, cible 44 px (plan l.1701) — revendiqué PROUVÉE

| Clause | Preuve | Jugement |
|---|---|---|
| Bouton de fichier ≥ 44 px | 1541_a : « Choisir un fichier / Aucun fichier choisi », environ 44 px à l'œil ; t26 mesure le boundingBox | vu à l'écran |
| Tout est en français après l'import | 1541_b : « plan_chaines.csv », « 20 module(s) proposés : vérifiez le verdict puis enregistrez. » | vu |
| Given `?onglet=affectation&mode=expert` | atteint par « Modifier une chaîne », c'est le même bloc | substitut recevable |
| Maquette | citée comme référence, pas « à côté de » | non exigée |

**Verdict : COCHABLE.**

## ACAL1535 — « Verdict du serveur : Prêt » face à un dossier bloquant (plan l.1695) — revendiqué DÉFAUT

Constat (1541_b / 1535_a) : le bloc dit « Verdict du serveur : Prêt » (`cal234-verdict-etat`). Au même moment, le rail dit « Électrique 3 à régler » et l'onglet Verdict dit « Bloquant : 1 point du dossier » (879_a). Cela fait deux verdicts pour un même dossier.

Cause, lue à HEAD :
- `frontend/src/features/calepinage/plan/AffectationChaines.jsx` l.558 : `etatLu = etatAffiche(verdict, publication)`. Ici, `verdict` est la réponse de `evaluer-electrique` avec `entree_electrique` (affectation proposée). Côté serveur, `views/electrique.py::evaluer_electrique` omet volontairement `publication` dans ce cas (CALX248), et `verdict.etat` y vaut `pret`.
- `frontend/src/features/calepinage/electrique/etatVerdict.js::etatAffiche` (l.29-34) ne remplace « Prêt » par l'état du dossier enregistré (`publication`, chargé l.393-400 au titre d'ACAL1535) **que si `publication.etat === 'a_completer'`**. Un dossier enregistré `bloquant` laisse donc passer « Prêt ». Le correctif 12e394a58 n'a couvert que la moitié des cas.

Plus petit correctif : dans `etatAffiche`, la condition devient `verdict?.etat === 'pret' && ['a_completer', 'bloquant'].includes(publication?.etat)`. C'est une ligne, côté front ; les mots restent ceux de `libelleDe`.

Jumeaux : `etatAffiche` n'a qu'un appelant (grep : `AffectationChaines.jsx:559`).

Test : `frontend/src/features/calepinage/plan/AffectationChaines.test.jsx`. Avec un verdict à chaud `etat: 'pret'` et une publication `etat: 'bloquant', points: [1]`, le texte attendu est « Bloquant : 1 point du dossier », jamais « Prêt ».

**Verdict : DÉFAUT PRODUIT (confirmé).**

## ACAL879 — un même verdict s'écrit « Non vérifiable » et « Non calculé » (plan l.1327) — revendiqué DÉFAUT

Constat : 879_a (Verdict électrique : Puissance souscrite, Régime, Tension) dit « Non vérifiable ». 1188_d (Raccordement) dit « Non calculé » pour la même abstention du serveur.

Cause :
- `frontend/src/features/calepinage/electrique/VerdictElectrique.helpers.js::STATUTS` contient `non_verifiable: { libelle: 'Non vérifiable', ton: 'info' }`, et `omis: { libelle: LIBELLE_OMIS ('Non calculé'), ton: 'neutral' }`.
- `Raccordement.helpers.js::LIBELLES_STATUT.omis = LIBELLE_OMIS`.
- Côté serveur, `services/raccordement.py::_verdict_publie` traduit `non_verifiable` en `omis` (l.1108, 1361). En revanche, `services/electrique.py::_motif_du_verdict` (l.2497) passe `non_verifiable` tel quel.

Plus petit correctif : côté front, une ligne. `STATUTS.non_verifiable = { libelle: LIBELLE_OMIS, ton: 'neutral', refuse: false }`. Ainsi `services/electrique.py`, fichier-mur de 3 931 lignes, ne grossit pas.

Jumeaux :
- `VerdictElectrique.helpers.js` l.51 traite déjà les deux statuts comme une abstention.
- `commun/GroupesPretAEnvoyer.jsx:74` (A_COMPLETER) est sans objet.
- Aucune fuite `::`, `[]` ni `.py` (t20_*.txt).

Test : `VerdictElectrique.test.jsx`. Les statuts `non_verifiable` et `omis` doivent rendre le même mot que Raccordement (`LIBELLE_OMIS`).

**Verdict : DÉFAUT PRODUIT (confirmé).**

## ACAL1540 — clé technique à l'écran dans le motif de la terre (plan l.1700) — revendiqué DÉFAUT

Constat : 879_b (groupe « Mise à la terre ») et le bloc « Ce qui l'empêche » affichent « … reste à cocher (terre.justification_continuite) ».

Cause :
- `backend/django_core/apps/calepinage/services/electrique.py::_motifs_de_la_terre` (l.2598-2620) écrit la clé en dur à la l.2615 (`"(terre.justification_continuite)",`).
- `VerdictElectrique.jsx` (l.433, `calx249-empeche-libelle-*`) rend `motif.libelle` tel quel. Le filtre `commun/PretAEnvoyer.helpers.js::sansCleInterne` existe, mais il n'est pas appliqué à cet endroit.

Plus petit correctif : supprimer la ligne l.2615. Le bilan net est de −1 ligne, ce qui est admis pour le fichier-mur. Aucun test backend ni contract_sample ne fige ce littéral (grep : seuls des tests front le citent, `VerdictElectrique.test.jsx` l.931/948, `BoutonDevis.test`, `VariantesCompare.test`, à réaligner).

Test : étendre la garde ACAL990 de `backend/django_core/apps/calepinage/tests/test_cal223_contrats.py` (regex `interdit` / `cle_technique`, l.673-685) aux libellés des motifs de `publication`.

Jumeaux :
- `services/raccordement.py::_verdict_limitation_injection` (l.1009-1047) affiche `(champ « raccordement.dispositif_limitation_injection »)` et la source `'saisie — dispositif_limitation_injection'`. raccordement.py fait 1 555 lignes : ce n'est pas un mur.
- `Raccordement.helpers.js` l.61, aide : « … n'est présent dans ce dépôt ». Le mot « dépôt » est interdit par la garde ACAL990 ; il est visible sur 1188_a.

Clause « une fois » (avertissement de norme) : non jouée, car 366 a une norme.

**Verdict : DÉFAUT PRODUIT (confirmé).**

## ACAL1538 — ratio DC/AC : un seul verdict partout (plan l.1698) — revendiqué DÉFAUT

À 0,71, avec un seuil bas société de 1,00 et le plafond de la règle du devis à 1,35, les écrans se contredisent :

| Écran | Capture | Ce qu'il dit |
|---|---|---|
| Ligne | 1538_f | alerte « 0,71, sous le seuil bas de 1,00 réglé par la société (la règle du devis n'a pas de borne basse, 1,35 au plus) » |
| Bulle | 1538_g | « Source du seuil : règle du devis », et l'aide « un verdict n'est donné que si votre société a saisi une fourchette » |
| Carte de comparaison | 1538_h | « Conforme · Rapport DC/AC 0,71 » |
| Verdict | 1538_i | « Alertes non bloquantes », avec « Passer outre » |

À 1,42, les états s'accordent (1538_a, 1538_d « À surveiller », 1538_e, 1540_a). Mais 1540_a cite la source deux fois (« règle du devis : borne du moteur de devis : 1,35 au plus »). Et l'aide statique dit qu'un verdict n'est rendu qu'avec une fourchette société, alors qu'un verdict est rendu depuis la règle du devis.

La revendication est **en partie fausse** : l'absence de « Non jugé » ne s'applique pas à ce montage. La société a un seuil bas, donc le Given « aucune fourchette » n'a pas été monté.

Causes :
1. La carte de comparaison : `backend/django_core/apps/calepinage/services/configurations_onduleur.py::_configuration` (l.40-73) prend `evaluation['verdict']` de `electrique.py::evaluation_electrique`. Les alertes de cette évaluation (l.2248-2268 : `_alertes_nommees`, obsolètes, poly, micro-onduleurs, bornes, boucles) ne jugent jamais le ratio. Pourtant, `_configuration` calcule déjà le ratio via `evaluer_onduleurs(conception, reglages=…)`.
2. La source de la bulle : `services/pret_a_envoyer.py::_ratio_juge` (l.543-553) prend `seuil_source = ratio['borne_source']`, c'est-à-dire la source du plafond, même quand c'est le seuil bas société qui juge (`ratio_devis.py::juger_ratio` l.152-163).
3. L'aide : `backend/django_core/apps/calepinage/data/explications.json`, clé `controle.ratio_dc_ac`, l.473. Sa phrase contredit la règle du devis.

Plus petit correctif, hors `electrique.py` :
- (1) Dans `_configuration`, juger le ratio avec `ratio_devis.juger_ratio(valeur, bornes_du_verdict(…), reglages)`. Un résultat `False` ajoute l'alerte et passe la carte à « alerte ».
- (2) Quand `valeur < seuil_bas` société, servir la source « réglages de la société ».
- (3) Réécrire la phrase : « jugé contre la règle du devis, et contre la fourchette de la société si elle est saisie ».

Tests :
- `backend/django_core/apps/calepinage/tests/test_acal_ratio_ecretage.py` : avec un seuil bas de 1,00 et un ratio de 0,71, la carte de `configurations_onduleur` n'est pas « conforme », et `seuil_source` nomme la société.
- Le même test pour 1,42 : les quatre écrans rendent le même verdict.

**Verdict : DÉFAUT PRODUIT (confirmé à 0,71).** La clause « Non jugé sans fourchette » reste à jouer sur une société sans fourchette.

## ACAL1188 — dispositif de limitation d'injection (plan l.1156) — revendiqué NON JOUÉE, avec une observation

NON JOUÉE : confirmé, aucun montage micro-onduleur n'a été joué.

L'observation est **réfutée** :
- (a) Le champ « Dispositif » ne « disparaît » pas. Dans `Raccordement.helpers.js::CHAMPS`, il porte `expert: true` depuis fb5e2aff3. `Raccordement.jsx` (l.368-384) le rend donc dans le pli `<details data-testid="acal830-limites">` « Limites imposées par le distributeur », qui est fermé avant comme après (1188_a/b/c : « ▶ Limites imposées… »).
- (b) Le plafond est vide après le rechargement parce que `services/raccordement.py::_saisie_publiee` (l.1248-1253) refuse un plafond sans justification (`REFUS_PLAFOND_SANS_JUSTIFICATION`, 409). t24 a saisi un plafond de 0 sans justification. Ce n'est pas un défaut de persistance, et le bandeau de refus n'a pas été capturé.

Écart réel avec la spécification :
- Le plan dit que le champ « suit Plafond d'injection », or il est caché dans un pli fermé.
- Ce pli ne s'ouvre que sur des valeurs déjà enregistrées (`limitesDistributeurSaisies`), jamais sur une `erreurs` ni sur l'alerte `limitation_injection`. Une erreur sous le champ resterait donc invisible.
- Correctif : retirer `expert: true` de `dispositif_limitation_injection` dans `Raccordement.helpers.js::CHAMPS`, ou ouvrir le pli quand une erreur vise un champ expert.
- Test dans `Raccordement.test.jsx`.

**Verdict : PAS COCHABLE (non jouée).**
- Geste : sur un calepinage micro-onduleurs, saisir un plafond de 0 avec une justification.
- Ouvrir le pli et vérifier « À surveiller ».
- Saisir le dispositif, enregistrer, recharger, et vérifier « Conforme ».
- Capturer en Chromium à 1440 × 900.

---

## Tableau récapitulatif

| Tâche | Revendiqué | Verdict |
|---|---|---|
| ACAL1537 | PROUVÉE | COCHABLE |
| ACAL1541 | PROUVÉE | COCHABLE |
| ACAL1516 | PROUVÉE | PAS COCHABLE : pas de mise côte à côte avec `Electrique.dc.html` ; carte et en-tête périmés après l'enregistrement |
| ACAL1547 | PROUVÉE | PAS COCHABLE : calepinage dessiné à la main non joué |
| ACAL1535 | DÉFAUT | DÉFAUT PRODUIT (`etatVerdict.js::etatAffiche`) |
| ACAL879 | DÉFAUT | DÉFAUT PRODUIT (`VerdictElectrique.helpers.js::STATUTS`) |
| ACAL1540 | DÉFAUT | DÉFAUT PRODUIT (`electrique.py::_motifs_de_la_terre` l.2615) |
| ACAL1538 | DÉFAUT | DÉFAUT PRODUIT à 0,71 (`configurations_onduleur.py::_configuration`) ; « Non jugé » non applicable à ce montage |
| ACAL1188 | NON JOUÉE | PAS COCHABLE (non jouée) ; observation réfutée ; défaut du pli expert |

## Corrections à faire (ordre)

1. `frontend/src/features/calepinage/electrique/etatVerdict.js::etatAffiche` : remplacer « Prêt » aussi quand `publication.etat === 'bloquant'`. Test : `plan/AffectationChaines.test.jsx`.
2. `backend/django_core/apps/calepinage/services/electrique.py::_motifs_de_la_terre` : supprimer la ligne `(terre.justification_continuite)` (−1 ligne, mur). Test : garde ACAL990 de `tests/test_cal223_contrats.py`, étendue aux motifs publiés.
3. `backend/django_core/apps/calepinage/services/raccordement.py::_verdict_limitation_injection` : nommer le champ par son libellé, sans `raccordement.dispositif_…`, ni dans l'alerte ni dans la source. Test : `tests/test_api_raccordement.py`.
4. `frontend/src/features/calepinage/electrique/VerdictElectrique.helpers.js::STATUTS.non_verifiable` : `LIBELLE_OMIS`, ton `neutral`. Test : `electrique/VerdictElectrique.test.jsx`.
5. `backend/django_core/apps/calepinage/services/configurations_onduleur.py::_configuration` : juger le ratio avec `ratio_devis.juger_ratio` et `bornes_du_verdict`, avec les réglages de la société. Un résultat `False` donne une alerte, pas « Conforme ». Test : `tests/test_acal_ratio_ecretage.py`.
6. `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::_ratio_juge` (et son appelant l.522-535) : `seuil_source` = la société quand le seuil bas juge, et la source n'est dite qu'une fois. Test : `tests/test_acal_ratio_ecretage.py`.
7. `backend/django_core/apps/calepinage/data/explications.json`, `controle.ratio_dc_ac` : la phrase dit qu'un verdict est rendu contre la règle du devis, et contre la fourchette de la société si elle est saisie. Test : `tests/test_cal223_contrats.py` (contrat des explications).
8. `frontend/src/features/calepinage/electrique/Raccordement.helpers.js::CHAMPS` : retirer `expert: true` de `dispositif_limitation_injection`, ou ouvrir le pli sur une erreur. Retirer aussi « dépôt » de l'aide l.61. Test : `electrique/Raccordement.test.jsx`.
9. `frontend/src/features/calepinage/plan/AffectationChaines.jsx` (après l'enregistrement de l'affectation manuelle) : recharger la conception pour que la carte et l'en-tête « N × M panneaux » suivent la légende. La cause n'est pas localisée. Test : `plan/AffectationChaines.test.jsx`.
