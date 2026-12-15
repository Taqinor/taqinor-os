# Relecture adverse — le lot 25 réuni (dev-lot25, puis lot25/pli-2) contre origin/main

État PROVISOIRE (15/12/2026). Quatre relectures rendues sur des têtes antérieures : zones serveur, écrans et outil du toit de
`dev-lot25` bdcd40f2b9, jonctions de `lot25/pli-2` a46b07d6b2. Depuis, pli-2 a reçu champ-trace-serveur, defauts-serveur,
reprise-pompage, gardes-ci, ci-ete, budget-detail, reprises-ecrans, corrections-outil-toit : chaque bloquant ci-dessous est en
cours de revérification sur la tête de pli-2 (b33f16884f ou plus récente). Le verdict final remplacera cette fiche.

## Bloquants connus avant revérification (tête où ils ont été mesurés)
Serveur
- S1 champ au sol hors plein sud : planche PDF et DXF sans rotation ; à 90° et 270°, 90 coins de tables sur 126 hors du contour
  (PDF), cote imprimée 39,3 m pour un champ de 12 m (bdcd40f2b9). Correctif relu à part : cloud/champ-trace-serveur (0 coin hors
  contour dans 16 cas).
- S2 l'empreinte de simulation ignore la facture du lead quand la consommation est « imposée » (bdcd40f2b9).
- S3 « facture du lead » / « profil de la facture » (écran et PDF) quand ce sont les kWh déclarés qui servent.
- S4 tronçons appelés sans le réglage de câblage : section différente entre la liste des tronçons, le résultat et le schéma.
- S5 quatre tests ACAL2085 perdus à la fusion 7f39dd5ae7 (`test_calx390_budgets_requetes.py` : 22 → 18), dont la garde
  « même nombre de requêtes à 5 et à 25 lignes ».
- S6 né de la réunion : `electrique.py::resultat_calepinage` relit les taux sans la garde d'ACAL2085 ; un simple affichage de la
  liste des devis peut mettre un calcul en file par ligne (lu, non exécuté).
- S7 le contrôle des services sans appelant échoue (trois fonctions).
- S8 PDF : deux formulations du motif du tableau pluriannuel (defauts-r95 n° 3).
Écrans et outil du toit
- E1 test du double clic ACAL2078 affaibli : le mutant de la garde survit dans l'ordre de la CI.
- E2 ligne Câbles du Schéma : cause fausse sans norme choisie.
- E3 trois consignes disent « cliquez / double-cliquez » au doigt.
- E4 téléphone : preuves demandées par ACAL1813 et ACAL1982 absentes.
- E5 « Posés ÷ cible » divise par le nombre à installer.
- E6 trois gardes `node --test` rouges sur la tête, vertes sur main : golden de l'API (SPL291), hooks de bout en bout non
  déclarés, `toLocaleString` natif dans `EtapeSchema.jsx`.
- E7 `ReglagesSimulation` ACAL405 : rouge selon une relecture, instable sous charge selon une autre.
- E8 légende d'ombrage ACAL1829 (corrigée sur cloud/reprises-ecrans).
- E9 contrôle du nombre de tailles de texte retiré de la spec des mesures d'écran sans décision.
- E10 pompage : kW de plaque écrit depuis les CV (lot25/defauts-mixte-a).
- E11 champ au sol en 3D et 2D : anciens plans et rectangles non tracés hors du champ (bdcd40f2b9).
- E12 mêmes notions sous plusieurs mots (« durée sans dégradation », « Prévu (brouillon) » / « En brouillon »).

## Tranché
- D-ACAL-242 : les deux ajouts aux `contract_samples` (`repereTables` dans `roof_layout_v2.schema.json`, `signe` dans
  `calepinage_detail.json`) viennent de lanes ; l'orchestrateur local les déclare acceptés. Aucun golden modifié.
- Aucune commande de montée au niveau 15 n'est dans le lot réuni (bdcd40f2b9) ; cloud/serveur-niveau15 est relue à part.
- Fusions : les conflits résolus à la main gardent les deux côtés, sauf S5.

## Non vérifié à ce stade
Tests Django à base (aucun n'a tourné dans cette session) ; parcours en navigateur, WebKit, PDF et DXF réellement rendus ;
suites vitest complètes de `frontend` et `apps/web` sur pli-2 (en cours).

## Revérification SERVEUR sur lot25/pli-2 b33f16884f (sondes exécutées, 1 146 tests sans base verts)
- CORRIGÉ : S1 (0 coin de table hors contour, planche et DXF, quatre azimuts, plan neuf et ancien, tracé et rectangle ; mutant
  rouge), S2 (sonde seule), pompage côté serveur (CV seuls : l'alerte « kW de plaque à relever » est gardée).
- PARTIEL : S3 (écran corrigé, le PDF imprime encore « profil de la facture ») ; S8 (tableau corrigé, `rapport/preuve.py`
  imprime encore le motif stocké).
- TOUJOURS LÀ : S4 (sections de câble différentes selon la vue ; correctif 33b912f108 sur lot25/defauts-serveur, non replié) ;
  S5 (18 tests contre 22) ; S6 (sonde : la liste des devis calcule une péremption et met un calcul en file) ;
  S7 (contrôle des services sans appelant en échec ; correctif 385c4818fb non replié).
- NOUVEAU : flake8 de la CI rouge sur la tête (3 lignes trop longues, vert sur main) ; le golden
  `frontend/src/api/calepinageApi.golden.json` est modifié (87e3503c35 : une valeur changée, pas un ajout) — à arbitrer au
  titre de D-ACAL-242.

A REPRENDRE:
- (provisoire) chaque ligne S1-S8 et E1-E12 non encore constatée corrigée sur la tête de lot25/pli-2.
