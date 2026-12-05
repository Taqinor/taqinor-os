# Vérification des preuves P45 (lot 16, vague a)

Ce document vérifie de façon indépendante la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P45.md`. Les preuves se trouvent dans `C:/dev/taqinor-pile-revue/tmp/preuves/P45/`.

Le code lu est celui de HEAD 401adc238. Je n'ai exécuté aucun test : quand un test est cité, je l'ai lu sans le lancer.

Je n'ai rendu que la maquette v2 `docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html`, en lisant son source. Le relecteur, lui, a comparé l'écran à la maquette v1 : `mq.mjs` rend `maquettes/Resultats.dc.html`, et c'est ce que montre `mq_resultats.png`. Ses verdicts « Maquette : PROCHE » ne valent donc pas un verdict FIDÈLE contre la v2.

Ce document ne cite ni montant ni nom de client. Les seuls nombres sont des valeurs techniques lues à l'écran (kWh, %, kWc).

## Tableau

| id | annoncé P45 | verdict | clause manquante, défaut ou écart |
|---|---|---|---|
| ACAL1303 | PROUVEE | ÉCART TEXTE/MAQUETTE | **Prouvé** : 12 valeurs mensuelles servies, libellés en clair, « Voir les 26 étapes », aucune clé brute (r1_resultats_bas.png, r1_resultat.json).<br>**Écart** : la consommation est tracée en courbe, alors que le texte (et ACAL1631, « barres de consommation ») dit douze paires de barres. La maquette v1 montre des barres ; la maquette v2 et ACAL1832 montrent 12 points reliés par une courbe ; l'écran suit la v2.<br>**Manque** : le verdict FIDÈLE contre la v2 (la comparaison a été faite à la v1). |
| ACAL1302 | DEFAUT | NON COCHABLE + DEFAUT PRODUIT + ÉCART | **Défaut produit** : `TuilesResultat.jsx::EcartPvgis` fait `if (!nombre(pct)) return null`. La tuile disparaît donc sans « — » ni motif, alors que la clause dit « une valeur non servie rend « — » avec son motif ». Sur 372, `validation.ecart_pct` est null, avec un motif servi (« Écart non mesuré : le délai de la simulation était atteint… », r1_resultat.json). La tuile existe quand la valeur est servie : « Écart avec PVGIS −1,5 % » sur 397 (p2_397_guide.png ; valeur non comparée à l'API, faute de JSON).<br>**Écart sur le libellé** : « Production simulée de la pose » est voulu par `EtapeResultats.jsx::NOM_PRODUCTION_POSE` (relecture E5 M1, ACAL2015, D-ACAL-86) dès qu'une conception d'une autre taille ou des désignations sont à l'écran. Sur 372, la conception fait 2,84 kWc et la pose 6,39 kWc, avec 3 désignations. La v2 dit « Production la première année », et ce libellé n'apparaît que si `uniqueChiffre` est vrai ou s'il n'y a pas de conception.<br>**Manque** : le cas « au plus », et le verdict FIDÈLE contre la v2. |
| ACAL1304 | DEFAUT | NON COCHABLE (le défaut annoncé est FAUX) | **Pas de défaut** : le bloc pris pour des « messages techniques » est `EtapeResultats.jsx::ProductionDeLaConception` (ACAL2015 ; phrases des désignations D-ACAL-109/110), et non la liste orange des avertissements. Cette liste est absente en guidé (r1_resultats_haut.png).<br>**Prouvé** : le pied « Année basse », la note sur les valeurs publiées, « Préparer les documents → » ; « Simulation à jour » seulement quand elle est servie (372 contre 391, x1_391_resultats.png).<br>**Manque** : « ne montre que ces blocs » et le verdict FIDÈLE contre la v2. Sur 372, le bloc conception et « Ce qui est supposé » (ACAL1630) s'ajoutent légitimement. Le cas périmé n'a pas été joué. |
| ACAL995 | DEFAUT (partiel) | NON COCHABLE (le défaut annoncé est FAUX) | **Explication de la trace erronée** : elle dit que le devis n'est nommé « que si `devis_lie.a_jour` ». Sur 397, la phrase « Conception du lead (2,84 kWc) : … — production standard de la ville », sans écart, sort en réalité de la branche `BandeauProvenanceProduction.jsx::DevisAnnonce` → `tailleDifferente(kwcConception, kwcPose)` (T4-X9-004, plus récente) : la conception fait 2,84 kWc, la pose 6,39 kWc.<br>**Prouvé en direct** : la ligne non servie qui dit pourquoi (388, p1_388.out).<br>**Couvert par des tests lus** : `BandeauProvenanceProduction.test.jsx` couvre « standard ville ⇒ la ligne et l'écart » et « calepinage enregistré ⇒ rien ».<br>**Manque** : la phrase avec son écart « (étude technique : ±X %) », sur un calepinage de même kWc que la conception. |
| ACAL993 | PROUVEE (forme) | NON COCHABLE (presque cochable) | **Prouvé en direct** : la forme {valeur, unite, source, etat} sur 372 (x1_372.json) ; « indisponible » avec un statut 200 sur 391 (x1_391.json).<br>**Couvert par un test lu** : `backend/django_core/apps/calepinage/tests/test_design_context.py::ContexteConceptionTest::test_acal993_chiffrage_lu_par_la_porte_de_ventes`, sans lead ⇒ `non_servi`.<br>**Manque** : « relu à l'enregistrement, jamais à chaque geste » n'a pas été vu en direct. Le code `ToitureDesign.jsx::rafraichirContexte` relit après chaque enregistrement réussi. |
| ACAL980 | PROUVEE (allée) | NON COCHABLE | La ligne « allée » est prouvée (r1_resultats_bas.png). L'entrée `longueur_chaine_dossier` n'a pas été lue à l'écran. Elle est servie sur 391, mais « Ce qui est supposé » est hors cadre sur x1_391_resultats.png. |
| ACAL876 | PROUVEE (partiel) | DEFAUT PRODUIT | **Défaut produit** : dans `InspecteurBuilder.jsx`, la carte « Total — toutes les zones » (`#rp9-areas-window` ; ids `rp9-areas-total-panels/kwc/prod/savings`) n'a aucun `<Pourquoi>` sur ses 4 dt (Panneaux, Puissance, Production estimée, Économies estimées). Le registre `explications.json` n'a aucune clé `toit.total_*`, et aucun test ne couvre ces « ? ». Le relecteur cherchait des ids `rp9-total-*`, qui n'existent pas.<br>**Prouvé** : la coupe (Inclinaison, Pas, Hauteur hors-tout, rayon solaire, longueur d'ombre), la bulle du pas (c3_388_coupe_pas.png) et la carte Recommandation (44×44).<br>**Non vu** : les « ? » du panneau de pose (`toit.pose_*` à 0×0 dans p1_388.out, car le panneau était fermé). |
| ACAL873 | PROUVEE | NON COCHABLE (partiel) | **Prouvé** : les « ? » des tuiles, les bulles P90/P75/P95 avec la valeur servie (q2), le PR et les 12 lignes mensuelles.<br>**Non vus** : le « ? » de la ligne « Comparé à PVGIS » (`acal854-ecart-pvgis`, `<Pourquoi cle="production.ecart_pvgis">` dans `BandeauProvenanceProduction.jsx::EcartPvgis`). Sur 372 il n'était pas jouable (écart non servi), mais il l'est sur 397. Les « ? » des 26 étapes de pertes sont vus dans le DOM seulement (x4.json : 26 `pertes.etape` de largeur non nulle) et non sur x4_pertes.png. |
| ACAL994 | NON JOUABLE | NON COCHABLE (pas un défaut) | **Bouton introuvable expliqué** : il est masqué tant que rien n'a changé (D-ACAL-180, `BarreEnregistrement.jsx`, `etatSeul`).<br>**Libellé « · simulation » expliqué** : sur 397, la carte suit la règle ACAL2022 (`apps/web/src/scripts/roofPro11/affichageErp.ts::productionSansServie`) quand le kWc diffère.<br>**Correction de la trace** : « Enregistré à 08:41 » est l'heure de la dernière version serveur (`derniereVersionLe` ; la capture en mode expert montre « courante #400 · 08:41 »), et non le brouillon d'un autre poste. |
| ACAL884 | NON JOUABLE | NON COCHABLE | Les deux variantes aux réglages différents n'ont pas été créées, et la phrase sous le tableau n'a pas été lue. |

Bilan : 0 COCHABLE, 8 NON COCHABLE (dont ACAL1302 qui porte aussi un défaut), 2 DEFAUT PRODUIT (ACAL1302, ACAL876), 1 ÉCART TEXTE/MAQUETTE pur (ACAL1303).

Deux défauts annoncés par P45 sont faux : ACAL1304 et ACAL995.

## Gestes exacts à rejouer

- **ACAL1302 / ACAL1304** : ouvrir, en guidé, l'étape Résultats d'un calepinage simulé où `uniqueChiffre` est vrai (même kWc que la conception, sans devis lié, sans désignation) ou sans conception. Lire « Production la première année » et la liste des blocs. Comparer à `maquettes-v2/Resultats.dc.html`.
  - Après la correction de `EcartPvgis`, rejouer 372 (écart non servi) et lire « — » avec le motif.
  - Jouer aussi le cas « au plus » et le cas périmé.
- **ACAL1303** : comparer la capture r1_resultats_bas.png à la v2 rendue, une fois la question barres/courbe tranchée.
- **ACAL995** : sur un calepinage lié dont la pose a le même kWc que la conception, onglet Production, lire « … annonce : N kWh/an … (étude technique : ±X %) ». Avec un devis lié `a_jour` true, on lit « Le devis DEV-… annonce ».
- **ACAL993** : modifier la pose, attendre le bouton « Enregistrer le calepinage », enregistrer, puis compter les appels au design-context : 1 à l'enregistrement, aucun pendant les déplacements.
- **ACAL980** : ouvrir 391 (fiche incomplète), étape Résultats, faire défiler jusqu'à « Ce qui est supposé » et lire la ligne `longueur_chaine_dossier`.
- **ACAL876** : après la correction, ouvrir l'atelier en expert avec 2 zones, ouvrir la carte « Total — toutes les zones » et cliquer chaque « ? ». Ouvrir aussi le panneau de pose et cliquer les « ? » `toit.pose_*`.
- **ACAL873** : sur 397, en expert, onglet Production, ouvrir le « ? » de « Comparé à PVGIS ». Sur l'onglet Pertes, capturer l'icône « ? » d'au moins une étape et ouvrir sa bulle.
- **ACAL994** : sur une pose de même kWc que la conception, déplacer un panneau, enregistrer, puis lire la carte Recommandation, le Total (`rp9-areas-total-prod`) et le libellé « au dernier enregistrement » de l'économie (`optimizer.ts`, lignes 1088-1103).
- **ACAL884** : en expert, créer 2 variantes aux réglages différents, ouvrir l'onglet « Comparer les variantes » et lire la phrase sous le tableau.

## Corrections proposées

1. **ACAL1302**, dans `frontend/src/features/calepinage/production/TuilesResultat.jsx::EcartPvgis`, remplacer `if (!nombre(pct)) return null` par une tuile « Écart avec PVGIS » qui affiche « — » et `validation?.motif`, comme le fait la tuile `Consommation`. Il faut aussi mettre à jour le commentaire d'en-tête (« jamais un 0 ni un tiret »), qui pose la règle inverse ; c'est un arbitrage, voir A4.
2. **ACAL876**, dans `frontend/src/features/calepinage/atelier/InspecteurBuilder.jsx` (carte « Total — toutes les zones »), ajouter `<Pourquoi cle="toit.total_…"/>` dans chacun des 4 dt. Créer les 4 entrées dans `explications.json`, ou réutiliser les clés `toit.reco_*` si leur phrase convient à un total.

## Arbitrages pour le fondateur (D-ACAL-179 ne s'étend pas à ces tâches)

- **A1 (ACAL1303)** : le texte dit douze paires de barres ; la v2 et ACAL1832 montrent une courbe pour la consommation ; l'écran suit la v2. Il faut choisir et corriger le texte ou l'écran.
- **A2 (ACAL1302)** : quand une conception d'une autre taille ou des désignations sont affichées, la tuile de tête s'intitule « Production simulée de la pose » (D-ACAL-86, ACAL2015). La v2 et le texte disent « Production la première année ». Faut-il confirmer l'exception ?
- **A3 (ACAL1304 / ACAL1302)** : le texte dit « ne montre que ces blocs ». L'écran ajoute le bloc conception (ACAL2015) et « Ce qui est supposé » (ACAL1630), absents de la v2. Faut-il amender le texte ?
- **A4 (ACAL1302)** : faut-il « — » avec le motif sur une tuile non servie (la clause, et `Consommation` d'après ACAL1631), ou l'absence de la tuile (commentaire de `TuilesResultat.jsx`) ? Je recommande « — » avec le motif.
- **A5 (ACAL995)** : le libellé « Le devis annonce » de la tâche est remplacé par les règles plus récentes T4-U4-006, T4-X7-013 et T4-X9-004 : on nomme le devis seulement s'il est lié et à jour ; à une autre taille, on nomme la conception sans écart. Faut-il réécrire la clause ?

## OPTIONNEL (pas des constats de correction)

- `explications.json`, clé `production.ecart_pvgis` : la phrase dit « avec les mêmes pertes totales » sans condition. La ligne de l'écran, elle, ne l'affirme que si `pertes_totales.egales` est servi (voir ACAL1606 et `BandeauProvenanceProduction.test.jsx`, « Demande croisée »).
- La trace P45 a comparé l'écran à la maquette v1, alors que l'étape Résultats a été mise à la v2 (ACAL1832).
