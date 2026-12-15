# Relecture adverse — origin/cloud/reprises-ecrans

Tête relue : 28405e003e · base : origin/dev-lot25 bdcd40f2b9 (base de fusion unique) · 15/12/2026
Contient cloud/corrections-ecrans-a (c5be852611, déjà relue : sa fiche fait foi pour ces 49 commits).
Relu ici : 7 commits propres (`git log --reverse --no-merges corrections-ecrans-a..reprises-ecrans --not dev-lot25`), aucun venu d'une autre branche déjà relue (4 sont aussi dans lot25/pli-2, non relue).
Ils touchent ACAL1982 (e2e), ACAL1831 (Schéma > Câbles), mot « cible », ACAL1315 et ACAL1312 (doc), ACAL1808 (deux reprises), ACAL1829 (légende). S'y ajoutent 2 fusions : d7b0975e12 (ecrans-a dans pli-1) et 1d387b82b7 (dev-lot25).

## Exécuté
- `git show --remerge-diff d7b0975e12` : 3 conflits, chaque fois les deux côtés sont gardés. Dans DevisGenerator et CarteParametresTechniques, `pompageImpossibles` et `leadEnChargement` sont tous deux là. Le cas « taux du rectangle » de ModeTerrain.test est remplacé par ACAL2073 (décision « Garder le contour »). La fusion 1d387b82b7 n'a aucun conflit.
- vitest frontend (ComparerModules, EtapeSchema, EtapeToit) : 3 fichiers, 118 tests verts. vitest apps/web (layoutEditor, etatVide) : 2 fichiers, 91 tests verts.
- eslint frontend sur les 7 fichiers js/jsx changés : sortie 0. apps/web n'a pas de configuration eslint, donc rien à lancer.
- `tsc -p apps/web` : 514 erreurs dans tout le paquet. Sur les fichiers touchés, une seule : l'import `jsdom`, ligne 4 de etatVide.test.ts, qui existait avant la branche.
- D-ACAL-242 : aucun golden, aucun contract_sample, aucune exception modifiés. ACAL1982 ne fait que LIRE `roof_layout_v2.schema.json`.
- Mutants, chacun remis en état (`git status` propre). Tous ont rougi sur une assertion :
  - M1 `degrade()` non rééchelonné : 2 tests ACAL1829 rouges.
  - M2 borne « N % ombragé » : 2 rouges.
  - M3 borne droite figée à « plein soleil 100 % » : 1 rouge.
  - M4 couleur de l'accès 0 au bout gauche : 1 rouge.
  - M5 `normeAbsente={false}` : 1 rouge.
  - M6 bulle « Nouveau pan » toujours en texte souris : 1 rouge.
  - M7 `motDeLaCible` toujours « cible » : 2 rouges.
  - M8 et M9 : `consigneOuverture` retirée de undo, puis de flyToCenter : 1 rouge chacun.

## Bloquants de la fiche ecrans-a
- B1 ACAL1829 : CORRIGÉ (28405e003e), `EtapePanneaux.jsx::degrade`, `borneAcces` et `LegendeSoleil`.
  - Couleurs : le dégradé va de l'accès min à l'accès max servis. Chaque bout est peint de `couleurAccesActive(min)` et `couleurAccesActive(max)`, la fonction et la palette qui teignent la carte (`shadingUi.ts::buildHeatmapColorFn` l.1158).
  - Arrêts : les arrêts de rampe intérieurs sont gardés. Le dégradé CSS linéaire suit donc exactement la rampe par morceaux de `shadingEngine.ts::rampe`.
  - Mots : « accès solaire 60 % » pour 0,6, soit le sens du soleil reçu. « plein soleil 100 % » ne s'écrit que si l'accès arrondi atteint 100.
  - Preuve : M1 à M4 rouges, et le test compare le 1er arrêt à rgb(0,6) et le dernier à rgb(max).
- B2 ACAL1514 : NON. Aucun commit ne la touche. `EtapePanneaux.jsx` l.351 écrit toujours « part de la consommation à recalculer » après un rechargement.
  - Il n'y a ni statut repassé à partiel ni demande au serveur.
  - Dans le dépôt, 1514 est BLOCKED (non cochée) et ACAL1917 `[ ]` porte cette clause : aucune fausse coche.
- B3 ACAL1312 : PARTIEL. L'en-tête de la feuille 50 dit maintenant vrai (e38ebba439 : « les feuilles 51 à 55 gardent encore les leurs, ACAL1312 reste ouverte »).
  - Les règles restent : `grep -c @media` donne 51:2, 52:3, 53:8, 54:6, 55:7.
  - La tâche est BLOCKED dans le PLAN, pas cochée. Ce n'est donc plus un constat faux, mais du travail ouvert.
- B4 ACAL1315 : CORRIGÉ (e38ebba439). `E2E_HOOKS.md` cite `maquettes-v2/` (le dossier existe) et `<Nom>-v2.png`, `-reel.png`, `-planche.png`, `paires.json`, `-v1/-trio` « pour mémoire ».
  - C'est exactement ce qu'écrit `calepinage-maquettes.spec.js` (l.11-18 et l.250-251), conformément à D-ACAL-233.

## Bloquant (branche entière)
- B2 (repris d'ecrans-a, non corrigé) : ACAL1514. « Couvrir la facture » perd sa part de consommation après rechargement : `EtapePanneaux.jsx` l.351.
  - Le statut « corrigé » du lane n'est pas repassé à partiel, et la demande croisée au serveur n'a pas été posée.
- Aucun nouveau bloquant dans les 7 commits. Vérifié sur le code :
  - ACAL1831 : `calibres_masques` est vrai seulement avec le gabarit `neutre` (`sld.py` l.55-61 : aucune norme choisie). Le lien `/calepinage/reglages#norme` pointe vers `ReglagesNorme.jsx` `id="norme"`.
  - Bulle « Nouveau pan » : « touchez de nouveau Ajouter un pan » annule bien (`useAjoutPan`, l.438).
  - Libellé « Posés ÷ … » : le site public n'est pas touché (`opts.chiffrage` indéfini, donc pas de `renommerDt`).

## Facultatif
- ACAL1829 : la légende lit l'accès ANNUEL (`serializeLayout` puis `solarAccessAnnuel`). La carte peut afficher un mois (`heatmapMonth`, mode expert). Le commit le reconnaît.
- ACAL1829 : avec un min dans [0,995 ; 1[, les deux bornes disent « plein soleil 100 % » (effet d'arrondi).
- ACAL1829 : `serializeLayout()` est relu à chaque rendu de la légende.
- ACAL1831 : la phrase a deux deux-points (« non calculées : norme électrique non choisie »). Le titre du bouton « Ajouter un pan » dit encore « (Échap) » au doigt (`EtapeToit.jsx` l.362).
- Repris d'ecrans-a, toujours vrais : ACAL1284 (pas de stopPropagation), ACAL1832 (test monté seul), ACAL1668 et 1212 (motif dans `title` seulement), ACAL1287 (contrôle trivial après F5).

## Non vérifié
- ACAL1982 : spec e2e lue, eslint 0, mais jamais jouée (pas de pile). Le seuil du « tiers libre » n'est pas étalonné.
- Rendu réel de la légende à l'écran : non vu. Le test tourne sur la palette `site`, la production sur `atelier`, mais c'est la même fonction de part et d'autre.
- Les fichiers relus sans mutant dans la fiche ecrans-a restent non mutés.

Arbitrage de l'orchestrateur : ACAL1514 est BLOCKED au plan (non cochée) et sa clause est portée par la tâche ouverte ACAL1917 ; c'est une tâche qui reste à faire, pas un défaut de cette branche. À planifier, ne bloque pas le pli.
PRÊTE
