# Lot 26 — tests à écrire restants des cinq zones (16/12/2026)

Tests seulement : aucun code du produit, golden, `contract_samples` ni liste d'exceptions touché. Aucune PR, aucune fusion.

**Branche : `claude/laughing-bell-2c79d3`, partie de `origin/lot25/pli-2` (f2863682be)** — et non `cloud/lot26-tests` : cette session cloud n'est autorisée à pousser que sur sa branche de travail et sur `cloud/verdicts-mixte-a` / `cloud/tests-mixte-a` ; un message entre sessions ne peut pas lui ouvrir une branche de plus. Le contenu est celui demandé ; renomme ou fusionne à ta convenance.

## La liste

Lignes « TEST À ÉCRIRE » des cinq tableaux `verdicts-cloud-<zone>.md`, confrontées à `origin/lot25/pli-2` :

| zone | tâches « test à écrire » | test déjà sur pli-2 | test écrit ailleurs, absent de pli-2 (porté ici) | sans test nulle part |
|---|---|---|---|---|
| serveur | 64 | 0 | 64 | 0 |
| outil-toit | 53 | 52 | 0 | 1 (ACAL2072) |
| écrans-a | 32 | 29 | 0 | 3 (ACAL1300, 1311 pour son fil d'Ariane, 1313) |
| mixte-a | 34 | 0 | 34 | 0 |
| mixte-b | 18 | 17 | 0 | 1 (ACAL1957, moitié serveur) |

Méthode : une tâche compte « sur pli-2 » quand un commit de test de `origin/main..origin/lot25/pli-2` la nomme, ou quand le tableau « Tests écrits » de sa zone cite son commit (ACAL700, 709, 710 : 8b2b4efb59 ; ACAL1311 : 18f31974f4) ; ACAL1501 a été vérifié à la main (voir plus bas). Limite : pour les tâches déjà sur pli-2, je n'ai pas relu clause par clause si le test écrit couvre TOUTE la clause restante ; les tableaux de zone listent leurs propres restes.

Le gros du manque n'était pas à écrire mais à réunir : `origin/cloud/tests-refuses` (qui contient `cloud/tests-serveur` et `cloud/tests-mixte-a`, 123 commits) n'était pas dans pli-2.

## 1. Tests portés (fusion de `origin/cloud/tests-refuses`, sans conflit)

- serveur (68 tâches) : ACAL 577, 588, 590, 591, 595, 597, 664, 670, 699, 723, 744, 760, 828, 834, 863, 885, 901, 927, 984, 999, 1000, 1006, 1008, 1033, 1172, 1195, 1196, 1201, 1217, 1218, 1221, 1227, 1228, 1234, 1237, 1238, 1244, 1253, 1417, 1540, 1602, 1607, 1648, 1654, 1655, 1656, 1659, 1667, 1672, 1702, 1715, 1718, 1719, 1744, 1910, 1912, 1935, 1955, 1968, 2013, 2014, 2017, 2018, 2019, 2033, 2043, 2058, 2063.
- mixte-a (34 tâches) : ACAL 589, 663, 669, 873, 874, 875, 876, 877, 878, 884, 895, 903, 911, 913, 938, 942, 962, 968, 973, 980, 993, 995, 1032, 1188, 1202, 1233, 1235, 1258, 1265, 1281, 1291, 1296, 1318, 1340.
- tests refusés à la relecture, récrits (169 tâches) : ACAL 385, 434, 437, 447, 450, 470, 496, 506, 515, 533, 546, 549, 551, 571, 579, 584, 678, 696, 698, 703, 717, 726, 729, 737, 754, 756, 764, 767, 781, 788, 807, 813, 820, 821, 835, 847, 851, 853, 858, 864, 866, 867, 869, 902, 967, 1003, 1193, 1204, 1207, 1209, 1212, 1213, 1214, 1215, 1216, 1227, 1229, 1230, 1236, 1241, 1245, 1250, 1260, 1263, 1264, 1271, 1282, 1284, 1285, 1286, 1287, 1293, 1298, 1303, 1305, 1306, 1309, 1311, 1312, 1315, 1326, 1337, 1351, 1404, 1405, 1406, 1407, 1411, 1412, 1421, 1422, 1425, 1501, 1503, 1504, 1505, 1509, 1514, 1515, 1518, 1528, 1534, 1548, 1608, 1611, 1618, 1619, 1620, 1629, 1630, 1634, 1661, 1668, 1706, 1707, 1709, 1713, 1721, 1726, 1727, 1732, 1733, 1734, 1741, 1752, 1753, 1754, 1808, 1813, 1816, 1828, 1829, 1831, 1832, 1902, 1903, 1905, 1917, 1928, 1931, 1940, 1956, 1959, 1966, 1982, 1983, 2015, 2023, 2037, 2047, 2051, 2056, 2061, 2063, 2068, 2069, 2070, 2073, 2075, 2076, 2077, 2078, 2079, 2080, 2081, 2085, 2086, 2088, 2089 ; détail, défauts et non écrits dans `docs/audits/l5-calepinage/lot25/tests-refuses.md` (arrivé avec la fusion).
- Mutants : ceux cités par chaque zone dans son tableau « Tests écrits » (`verdicts-cloud-serveur.md`, `verdicts-cloud-mixte-a.md`, `tests-refuses.md`), exécutés à l'écriture sur `dev-lot25` ; NON rejoués un par un sur pli-2.
- Rejoué sur le code de pli-2, vert : 25 fichiers `frontend` (850 tests), 6 fichiers `apps/web` (256 tests), les modules Django touchés (1 830 tests, base créée depuis les modèles, sans migrations). Seul rouge : `apps/stock/test_ciq101_produit_ci.py::TestMigration::test_aller_retour_des_etats`, test de migration déjà présent, qui ne peut pas tourner sur une base sans migrations.

## 2. Tests écrits (5 tâches, un commit chacune, chemin de production, mutant exécuté)

| tâche | zone | commit | test | chemin joué | mutant exécuté → rouge |
|---|---|---|---|---|---|
| ACAL2072 | outil-toit | 2217279c19 | `apps/web/src/scripts/roofPro11/alignementRangees.test.ts` | le vrai `roof-tool-pro11` monté dans le harnais jsdom : retrait latéral 1,2 m ⇒ « Centre » ne bouge rien et la note nomme le retrait ; clic « Pleine rive » ⇒ décalage de 1 m ; la relecture de pose redonne « Centre » | `roof-tool-pro11.ts:3501` `retraitM` → `() => setbacks.lateralM` : `expected +0 to be close to 1` |
| ACAL1300 | écrans-a | 56555fc4da | `frontend/src/features/calepinage/atelier/Rail.test.jsx` | la vraie `CoqueAtelier` : « Étape 3 sur 5 », titre « Le raccordement », pied « Voir les résultats », le clic ouvre l'étape Résultats | `parcoursGuide.js:149` (titre) et `:24` (action) : rouges |
| ACAL1311 | écrans-a | 7a09e3c7bb | `frontend/src/features/calepinage/reglages/ReglagesSimulation.test.jsx` | `DemarrageRapidePage` rendue sous routeur : fil d'Ariane Réglages / Calepinage / Démarrage rapide (`aria-current`) | lien « Calepinage » remplacé par un `span` : rouge |
| ACAL1313 | écrans-a | 7b3cab2880 | `frontend/src/features/calepinage/module.config.test.jsx` | routes construites par `buildModuleRoutes` : `/calepinage/:id/releve` après `/calepinage/:id`, montée dans la coque atelier | `module.config.jsx:233` chemin altéré : `expected -1` |
| ACAL1957 | mixte-b | 2f5d33128e | `backend/django_core/apps/calepinage/tests/test_acal_design_context_devis.py::ApresGenererDevisTest::test_acal1957_apres_generer_devis_aucun_avertissement_sans_panneau` | POST réel `generer-devis` (201, catalogue semé, aucun mock) puis GET `design-context` : devis lié, aucun « Aucune ligne de panneau », cible inchangée (celle de la conception, ACAL2012) | `apps/ventes/domain/lignes.py:247` `lignes_panneau = []` : `True is not false : ['Aucune ligne de panneau dans ce devis…']` |

Verts des fichiers entiers après ajout : `alignementRangees.test.ts` 29, les trois fichiers `frontend` 227, `test_acal_design_context_devis.py` 22. eslint propre sur les fichiers `frontend` ; `apps/web` n'a pas de configuration eslint exploitable (non passé) ; flake8 F/E9 propre.

## 3. Déjà présents (rien écrit)

- **ACAL1501** (mixte-b, « arrivée du rendement PVGIS après la réouverture », notée « code probablement manquant ») : le code et le test existent sur pli-2. `apps/web/src/scripts/roofPro11/shadingUi.test.ts`, cas « ACAL1501 — le rendement PVGIS arrive après l’ombrage… » ; mutant exécuté `prodWindow.ts:385` `deps.rendementArrive?.()` → `void 0` : `expected 0.8589… to be close to 0.8668…`. Le second chemin (`prodWindow.ts:459`, sans fenêtre de production) n'a pas eu son mutant. Ce fichier fait 2 035 lignes : il ne doit plus grossir.
- **ACAL700, 709, 710** (outil-toit) : écrits par la zone (8b2b4efb59), déjà dans pli-2.

## 4. Défauts révélés par ces tests

Aucun nouveau. Ceux de la fusion sont dans `lot25/tests-refuses.md` (ACAL1639 : cible `toit` au lieu de `panneaux` pour un toit tracé sans module ; ACAL508 : aucune couleur de jeton sur la note de source d'image).

## 5. Non couvert

- ACAL2072, Persistance (« sérialiser puis recharger ») : le pavage n'existe qu'avec la scène WebGL, absente en jsdom ; seule la relecture de pose est testée. À juger sur une pile.
- ACAL1313 : les clauses que la zone dit portées par `ReleveVisite.test.jsx` n'ont pas été revérifiées.
- Aucun passage en CI (pas de PR) ; aucune pile ni navigateur.
