# Relecture adverse — origin/cloud/corrections-outil-toit
Tête relue : 73527cc034 · base : origin/dev-lot25 bdcd40f2b9 (merge-base 2909ce1b8b) · 2026-12-15
Tâches visées : 59 commits, aucun merge. Code produit : ACAL1902, 1828, 2080, 515, 1661, 1501, 717, 1732. Les 51 autres commits ne touchent que des tests (765522e508 « fix » ACAL1752 compris).

## Exécuté
- Worktree jetable sur 73527cc034. `git log --reverse --no-merges` (59), puis classement par fichiers touchés.
- D-ACAL-242 : `git diff --stat` filtré sur golden, __golden__, contract_samples, contractSamples, exception(s) et .snap est VIDE. Tenu.
- apps/web vitest, 19 fichiers touchés : 18 verts (825 tests). userJourneyPro11 : 46 rouges au 1er passage, à cause de l'environnement (« Denied ID …maplibre-gl.css?url », node_modules lié hors worktree). Avec une config locale (fs.strict false) : 51/51 verts.
- apps/web `tsc -p tsconfig.check.json` : 0 erreur. apps/web n'a pas d'eslint.
- frontend : eslint sur les fichiers changés, exit 0.
- frontend vitest, 14 fichiers en un appel : 1er passage 2 rouges (ToitureDesign.test.jsx « lecture seule : le MOTIF… » et « R2-20 : un 403… »). Fichier seul : 58/58. Base : 57/57. Relance du lot : 583/583. Flaky sous charge.
- Python `manage.py test` (settings dev), 6 classes touchées : 63 OK.
- Mutants : une ligne de prod cassée, test ciblé, `git checkout` après chaque mutant. Worktree propre à la fin.
  - Code produit, tous ROUGES :
    - 1902 : renderMatrixRow sans toitDuBalayage.
    - 1828 : couchesImagerie retiré.
    - 2080 : garde ramenée à ctx.layoutMode.
    - 515 : poseManuelle vivante ignorée ; effacement des autres pans retiré.
    - 1661 : option ignorer retirée.
    - 1501 : rendementArrive retiré.
    - 717 : épisodes fusionnés.
    - 1732 : pose étendue au seul pan actif.
  - ACAL1752 (765522e508), au clic : sans dégagement → rouge ; sans débord → rouge ; sans les deux → rouge. Le 1er passage était vert, mais mon filtre -t « dégagé » visait un autre test. Recorrigé avec le filtre « un clic sur une ligne pose exactement ».
  - Tests seuls, 14 commits, tous ROUGES sur la ligne visée :
    - faa107527d (1618), 2c3733761f (764), 9e91b566b9 (781), 93ad790a38 (813), 7d133822b1 (820) ;
    - a80d3625ee (851), d2bc97f0d0 (853), 88720d1dc9 (584), 16751a76eb (506), 6520ef7ab5 (1903) ;
    - 8ea798db4c (1620) ;
    - e52e9f2283 (549) : rouge sur la branche « retrait de rive uniforme ». Mon 1er mutant, sur la branche « par arête », que le cas n'emprunte pas, restait vert.
    - 5f14c6b792 (696) : `arrivee_pct` → `total_pct` est rouge. Le mutant « 100 − total_pct » reste vert, mais il est équivalent : arriveeAffichee prend déjà la valeur déduite quand l'écart est ≤ 0,1.
    - 34b89cb156 (754, Python) : `acces_modules` retiré de CHAMPS_D_ETAT, donc 400 au lieu de 409.

## Bloquant
Aucun. Les 8 corrections produit ferment le défaut pour l'appelant réel. Le jumeau est traité pour 1902 : `estimatorBrainV6.ts::paveLigneMatrice` sert à la fois à la ligne et au clic, et `optimizer.ts::buildMatrix` lit les mêmes entrées. Les tests modifiés suivent D-ACAL-250 (515) : rien n'a été affaibli. Les suppressions dans les tests seuls ne sont que des refactors d'aide (mock parametres.get, constructeur FakeMap).

## Facultatif
- 515 `zones.ts::pivoterSiteActif` :
  - un document ancien sans marque poseManuelle perd une retouche à la main sur un pan non actif (la lane le dit) ;
  - un pan effacé est sérialisé sans pose tant qu'il n'est pas visité, donc le compte du document peut baisser si l'on enregistre avant. Non mesuré.
- 1732 `zones.ts::choisirModuleDuPanActif` :
  - en pose libre, la pose est rejouée telle quelle à la nouvelle taille de module (chevauchement possible) ;
  - les pans verrouillés reçoivent aussi le module ;
  - la tâche nommait moduleSelect.ts et EtapePanneaux.jsx, la correction est en amont.
- 1902 : le balayage ne passe ni l'écart entre panneaux ni les cotes du module (à décider). 2080 : layoutEditor écoute encore les clics à l'étape Toit. Les deux sont notés par la lane.
- 1828 : PARTIEL. Le jugement à l'écran contre la maquette reste à faire.
- 1501 : le chemin du rendement atelier (ERP) est câblé mais sans test.
- 1661 : le test attend 3,3 s en temps réel. C'est peut-être lui qui rend PV20 flaky sous charge (non prouvé).
- 696 : la fixture a arrivee_pct = 100 − total_pct. Une valeur servie à plus de 0,1 de la valeur déduite n'est pas testée.

## Non vérifié
- Rendu réel à l'écran (carte sombre 1828, gestes 2080 et 1661, orbite 3D).
- Classes Python qui demandent la base (hôte « db » introuvable) ; la classe de 0390897808 (ACAL864) n'a pas été lancée.
- Tests seuls relus par leur diff et leurs lignes retirées uniquement, SANS mutant (36) :
  - 2bb8d86434 1706, 8c64566f48 1707, 8b2b4efb59 698, d8fb98aa21 546, 4851872c1b 549, 19bdab948e 737 ;
  - 608fa8f928 726, 41a47f99d7 447, 1343391ced 434, dce2adb622 678, c0c2d193a2 756, f35288ce8a 1753 ;
  - 2082a27b1f 1752, b73b7a2114 2069, 715010f1e5 2068, 21ccaac2c8 1405, cb6baaf12e 1407, 25beaa80a2 1407 ;
  - 7867089bc7 821, d5c476ec62 847, e9cf1d6851 450, 86a6ccd6ea 1528, 09c2e44782 1503, a338520c43 729 ;
  - 4cf6711421 579, 924a99a9f3 866, 509cacf900 869, 5787e875f9 835, 83e8ebb1f9 858, 0390897808 864 ;
  - 64150e67b2 496, 26a42b2c58 496, c78a2c3715 533, 02b56bf120 551, 7cd2caf80c 470, 29f83ddc77 1422.

PRÊTE
