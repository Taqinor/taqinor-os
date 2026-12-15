# Relecture adverse — origin/cloud/corrections-ecrans-a

Tête relue : c5be852611 · base : origin/dev-lot25 7d89e9b08b (avancée depuis à bdcd40f2b9, non relue) · 15/12/2026
Tâches visées : 49 commits ACAL ; 10 commits de code produit (1284, 1311, 1312, 1518, 1733, 1832, 1668, 1514, 1829, 1212), 30 commits de tests seuls, 9 commits de doc, de spec ou de réparation de test (1287, 1315, mesures-ecran, T4-X7-010, hooks, isolation x2, 1229, 1326, 1271).

## Exécuté
- `git log --reverse --oneline --no-merges origin/dev-lot25..c5be852611` : 49 commits, aucune fusion, 49 fichiers, +1209/-112.
- vitest sur les 30 fichiers de test touchés, en un seul appel : 30 fichiers, 1068 tests, tout vert.
- eslint sur tous les fichiers js/jsx/mjs changés : sortie 0.
- `node --test calepinageApi.golden.test.mjs e2eHooks.test.mjs` : 18 verts, 2 rouges (SPL291, cal-devis-signe). Les deux mêmes rougissent sur la base : ce sont des échecs déjà présents.
- D-ACAL-242 : `git diff --stat` sur golden, contract_samples, baseline, exception et json. Seul fichier touché : un test ajouté dans `calepinageApi.golden.test.mjs`. Aucune donnée golden, aucun échantillon, aucune liste d'exceptions n'est modifié. Conforme.
- Mutants exécutés dans un worktree jetable, restauré à chaque fois (`git status` propre), puis supprimé. Tous rouges sur une assertion, jamais sur une erreur de compilation :
  - 19 sur des commits de tests seuls : 1611, 902, 1282, 807, 571, 1726, 1303, 1305, 1351 (b503da6e08 : axios l.216), 1351 (e8f2291514 : designContext), 1905, 788, 437, 1727, 1236 (c002306d7e : `manquesDeSuite = 0`), 1983, 1212 (217352ed91 : `if (!marcheCi) return`), 767 (simulation.js `exportCsv`).
  - 5 sur des corrections du produit : 1284 (sans `onKeyDown`), 1212 (sans `leadEnChargement`), 1668 (sans le catalogue servi), 1514 (sans « à recalculer »), 1829 (`chiffree = false`).
- Commits relus ligne à ligne : les 10 commits produit, les 9 commits doc/spec/isolation et les 30 diffs de tests seuls (ea-t1/ea-t2).

## Bloquant
- B1 ACAL1829 (4d9359bd49). `EtapePanneaux.jsx::LegendeSoleil` affiche un chiffre posé sur la mauvaise couleur.
  - La borne gauche affiche « ${min×100} % ombragé ». Or `degrade()` place `couleurAccesActive(a)` aux arrêts 0 / 0,3 / 0,5 / 0,72 / 1, sans tenir compte de `min` : le bord gauche reste la couleur de l'accès 0.
  - Exemple : avec un accès minimal de 0,6, « 60 % ombragé » est écrit sous la couleur de l'accès 0, alors que le panneau le plus faible porte la couleur du milieu. Le commit le reconnaît : « le dégradé n'est pas rééchelonné ».
  - Le sens est aussi inversé : un accès de 0,6 signifie 60 % de soleil, pas 60 % d'ombre.
  - Pour fermer : rééchelonner le dégradé de min à 1, et écrire une borne juste (accès ou ombre, à trancher).
- B2 ACAL1514 (e323f3426a), marqué « corrigé » dans le tableau du lane, est en réalité partiel.
  - La tâche demande que « Couvrir la facture » garde sa part de consommation après un rechargement.
  - Le correctif remplace le pourcentage par « part de la consommation à recalculer » (`EtapePanneaux.jsx` l.340). Aucun chiffre n'est inventé, mais la clause n'est pas tenue.
  - Le lane le reconnaît (« demande que le serveur serve la part à la taille de la cible »). Il faut passer le statut à partiel et poser une demande croisée au serveur.
- B3 ACAL1312 (0f3d63a981), marqué « corrigé (déplacement) », est partiel au regard du texte.
  - La tâche dit « toutes les règles @media de la coque dans 56 ».
  - Le commit déplace les 4 règles de la feuille 50, mais `git show c5be852611:` liste encore des @media ailleurs :
    - feuille 51 : l.382, l.422 ;
    - feuille 52 : l.47, l.148 ;
    - feuille 53 : 8 règles, dont une de largeur à l.576 ;
    - feuille 54 : 6 règles, dont `max-width: 860px` à l.313 ;
    - feuille 55 : 7 règles, dont `max-width` à l.22, l.29 et l.262.
  - Même la reformulation proposée par le verdict (« @media de LARGEUR ») n'est donc pas tenue, et l'en-tête de la feuille 50 (l.5-6) affirme le contraire.
- B4 ACAL1315 (f1cc30ef4d). La règle ajoutée dans `E2E_HOOKS.md` (l.1167-1173) cite la maquette v1 `maquettes/<Nom>.dc.html` et des fichiers `<Nom>-maquette.png`.
  - L'outil ne les écrit pas : `e2e/calepinage-maquettes.spec.js` l.11-18 écrit `-v2.png`, `-v1.png`, `-reel.png`, `-planche.png` et `-trio.png` depuis `maquettes-v2`.
  - Cela contredit D-ACAL-233 et la phrase v2 proposée par le verdict.

## Facultatif
- ACAL1829 : la légende lit l'accès ANNUEL (`solarAccess.values`), alors que la carte peut afficher un mois (sélecteur expert). Non prouvé à l'écran.
- ACAL1284 : `aLaFleche` n'appelle pas `stopPropagation`. Les flèches remontent aussi jusqu'au clavier du document (`mapDraw.ts`, modes tracé). Simple raisonnement, ce défaut existait déjà pour les boutons focalisés.
- ACAL1832 : le test monte `MoisParMois` seul (pas via `EtapeResultats`). Chaque montage relit le CSV horaire. La liste COLONNES est recopiée depuis `TapisHoraire`.
- ACAL1668 : la liste vient de deux sources selon la fraîcheur des données. Dans le catalogue servi, la capacité utile n'est pas affichée et les batteries incompatibles ne sont pas filtrées. ACAL1212 : le motif de désactivation n'apparaît que dans `title`.
- ACAL1287 (036c877409) : le contrôle après F5 compare une relecture serveur sans écriture, donc il est trivialement égal. Le commentaire l.619-622 décrit encore l'ancien geste.
- Tests sur l'écran réel monté : 1285, 1816, 1661, 1727, 1263, 1204, 1209. Tests sur composants isolés, mais l'appelant de production passe bien la prop (vérifié par grep) :
  - 867 : `portailDevis`, CoqueAtelier l.371/444 ;
  - 1726 : `actionEtape`, AtelierPanneaux l.193 ;
  - 1931 : `enregistreLe`, AtelierCoque l.47 ;
  - 1905 : `ecrireOuRelire`, ToitureDesign l.849.

## Non vérifié
- Tests seuls relus sans mutant (11) : 867, 1285, 1298, 1425, 1931, 1816, 1236 (7e4dc4b9c8), 1263, 1661, 1204, 1209.
- Commits produit sans mutant : 1311, 1312, 1518, 1733, 1832. Specs e2e (acal.spec.js, mesures-ecran, maquettes) : non lancées, faute de pile. Aucun rendu à l'écran (1312, 1829, 1832). La base avancée à bdcd40f2b9 n'a pas été relue.

A REPRENDRE:
- B1 ACAL1829 : bornes de la légende posées sur un dégradé non rééchelonné, et « ombragé » inversé.
- B2 ACAL1514 : statut « corrigé » faux, la part après rechargement manque (passer à partiel, demande serveur).
- B3 ACAL1312 : des @media, y compris de largeur, restent dans les feuilles 51 à 55 (partiel).
- B4 ACAL1315 : la règle cite des noms de fichiers v1 que l'outil n'écrit pas.
