# Tri des 115 taches ouvertes du plan calepinage (A/B/C/D)

Methode : une commande `git log origin/main --name-only` (identifiants + fichiers touches), une recherche des identifiants dans backend/django_core, frontend/src, frontend/e2e, apps/web/src, puis lecture ciblee des cas douteux. Aucun test lance. 114 taches ACAL + 1 sans identifiant ACAL (APOD78).

Limite : le classement B repose sur « au moins un commit de CODE sur origin/main (hors docs/) cite l'identifiant ET l'identifiant est cite dans le code ou les tests ». Je n'ai lu le code en detail que pour les cas douteux listes plus bas. Un B peut cacher un reste partiel.

## Comptes
A = 19 (12 prets a lancer, 7 retardes par un fichier reserve ou une lane en cours) ; B = 71 ; C = 20 ; D = 5.

## A — lanes a lancer (fichiers disjoints, moins dependantes des ecrans d'abord)
Lane A1 (backend pur, aucune dependance ecran) : ACAL1002, ACAL1003, APOD78
- 1002 : fonction `pans_poses(document)` absente (`backend/django_core/core/calepinage/pans_poses.py` n'existe pas). Fichiers : core/calepinage/pans_poses.py, apps/ventes/domain/geometrie.py, apps/calepinage/tests/test_acal_parite_compte_modules.py. Verifier avant : ses prealables ACAL911/916/921/1029 (corrections de lecture M1).
- 1003 (apres 1002, meme lane) : planche A3, DXF et plan de cablage lisent `pans_poses`. Fichiers : services/planche.py, services/export_dxf.py, services/documents/plan_cablage.py, meme test.
- APOD78 : `_non_directeur` (tests/test_acal_verrou_predicat_ventes.py l.177) ne retire toujours pas `passe_outre_directeur`. Fichier : ce seul test.
Lane A2 (backend + un petit ecran, disjoint) : ACAL2070, ACAL2066, ACAL2073
- 2070 : empreinte de la pose simulee dans le resultat, liste sans ancienne production. Fichiers : services/lecture_liste.py, services/comparaison.py (+ tests). Partiel possible : `simulation_perimee_du_calepinage` existe deja (comparaison.py l.96), a relire.
- 2066 : kWh de l'option retenue dans la presentation compacte. Fichier : services/documents/presentation_compacte.py (+ test). Aucun code sur main (commit docs seul).
- 2073 : « Enregistrer » n'ecrit pas un plan de rectangle sur un champ au sol trace. Fichiers REELS : frontend/src/features/calepinage/ModeTerrain.jsx et ModeTerrain.helpers.js (le plan cite `atelier/terrain/`, chemin inexistant).
Lane A3 (outil toit web, tests unitaires vitest) : ACAL1752, ACAL1753, ACAL1706, ACAL2069, ACAL2051
- 1752 : retraits, degagements, debord absents du balayage. Fichiers : apps/web/src/scripts/roofPro11/matrix.ts, apps/web/src/lib/estimatorBrainV6.ts, matrix.test.ts.
- 1753 (apres 1752) : `roof-tool-pro11.ts` n'appelle pas `poserRetraitsSurPanActif` (defini dans roofPro11/retraitsSociete.ts, grep sans resultat dans roof-tool-pro11.ts). Fichiers : roof-tool-pro11.ts, entreeMoteur.degagements.test.ts.
- 1706 : forme choisie avant « Creer le toit » perdue. Fichiers : roofPro11/formesToit.ts, toitParCotes.ts, zones.test.ts.
- 2069 : fausse ombre du batiment sur la dalle en vue Plan. Fichier : roofPro11/scene3d.ts.
- 2051 : alerte d'ombre sans perte reelle ni saison/heure (constructeur.js l.143 renvoie `perte: null`). Fichiers : apps/web/src/lib/shadingEngine.ts, roofPro11/shadingUi.ts (+ tests), frontend/.../etapes/panneaux/constructeur.js.
  Risque : roof-tool-pro11.ts est un fichier chaud ; ne pas lancer A3 en meme temps qu'une lane qui le touche (1330/1552 sont deja faites).
Lane A4 (depend d'un ecran/pile, en dernier) : ACAL1346 seule — remettre au vert 4 scenarios tactiles. Fichiers : frontend/e2e/calepinage_tactile.spec.js, frontend/src/styles/calepinage/56-coque-responsive.css. A rejouer sur pile.

### A retardes (fichier reserve ou lane en cours)
- ACAL1734, ACAL2055 : services/pret_a_envoyer.py (reserve). 2055 : constante `NIVEAU_POSE_REELLE_DECLARE_LE = (2026, 11, 21)` encore en dur l.1133 ; 1734 : le pan vide « n'a aucun panneau : <motif> » + geste « Remplir le pan » encore l.1016 (le cas pan vide a cote d'un pan garni est deja « info »).
- ACAL1917 : EtapePanneaux.jsx (reserve). ACAL2067 : mapDraw.ts (reserve ; `opacityPropFor` l.217 non retypee). ACAL2072 : layoutEditor.ts (reserve). ACAL2074 : optimizer.ts (reserve).
- ACAL2071 : commande `acal_dryrun_niveau_15_seul` existe sur la branche lot25/listes-a-blanc (commit f75d4b50e), absente de cette arborescence : lane lot25 en cours.

## B — code fait, attend preuve a l'ecran (71)
Chacune a au moins un commit de code sur origin/main citant l'identifiant, et l'identifiant dans le code/tests :
450, 982, 984, 1193, 1010, 487, 1286, 1293, 1320, 1347, 1330, 1508, 1608, 1620, 1707, 1709, 1808, 1914, 1957, 1532, 1629, 1630, 1631, 1633, 1634, 1638, 1641, 1643, 1644, 1645, 1646, 1650, 1652, 1655, 1657, 1661, 1665, 1666, 1667, 1668, 1670, 1674, 1716, 1719, 1722, 1735, 1737, 1813, 1815, 1819, 1824, 1825, 1828, 1831, 1907, 1925, 1932, 1933, 1934, 1939, 1940, 1945, 1959, 1961, 1966, 1980, 1982, 1552, 2056, 2058, 2068.
Notes : 2056 : code sur dev-lot24 / lot25/bouton-resynchro, PAS sur origin/main (commits 601c778de, 39ae40ba3, ba24d9598). 2058 : `libelles_document.py` l.293 porte deja « Production la premiere annee (kWh/an) » ; non verifie que c'est la ligne du rapport d'etude. 1666 : un commit puis son Revert (da8a44ee4, 48262eb9c) cites ; relire. 1709 : la correction est sur lot24/simulation-resynchro (d22b…), 2 commits dans HEAD. 1286/1293/1347 : commits « revue »/tests, la substance (coque, panneau Toit) a ete verifiee seulement par citation.
## C — acceptation en direct a rejouer (20)
351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029, 2034, 2035, 2038, 2052, 2053 (enregistrements docs/audits/acceptation/ACAL/), plus 1758 (limite perf a mesurer sur la pile : `calepinage-perf.limite.json` absent) et 1426 (la spec calepinage-visuel.spec.js existe, aucune image de reference trouvee).
## D — bloquees / decision (5)
464 (GATED : champs fiche module absents d'apps/stock), 486 (GATED : rapport PVsyst du fondateur), 765 (GATED : facteur d'emission reseau), 1250 (GATED D-ACAL-62 ouverte), 1350 (GATED D-ACAL-79, relecture fondateur).

## Non couvert
Lecture du code de chaque B ; le « fini quand » de chaque tache n'a pas ete rejoue. Les chemins d'ancrage du plan sont parfois faux (2073).
