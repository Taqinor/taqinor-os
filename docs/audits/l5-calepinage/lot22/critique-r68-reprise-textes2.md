# Critique lot 22 — plis R68a, R68b, reprise-textes2

Critique en lecture seule. Chaque commit est lu par `git show <sha>`. Aucun fichier du produit n'est modifié. La config temporaire `apps/web/vitest.scratch.config.ts` a été créée puis supprimée : `ls` répond « No such file or directory ».

## Verdicts par commit

### R68a (`lot22/defauts-r68a`)

| sha | verdict | motif |
|---|---|---|
| 387bb3888 | TIENT | `retraitsSociete.ts::poserRetraitsSurPansDecoupes` est appelée dans `formesToit.appliquer` (`roof-tool-pro11.ts`, après `areas.splice`, avant `loadArea`). Les pans découpés sont neufs : `zones.ts::buildAreasFromShape` ne crée aucune arête, donc aucun retrait manuel ne peut être écrasé. Sans table de retraits, rien ne se passe (retour anticipé). |
| 44f5884d3 | TIENT | `panExistant.ts::MOTIF_MARGES_NON_REIMPOSEES` est ajouté aux deux phrases de `phrasePoseLibreTenue`. La phrase est vraie : `tenirPoseLibre` ne vérifie que les contraintes dures (`setbackM:0, gapM:0`). Les tests `optimizer.test.ts:924-956` ont été mis à jour par le pli. |
| b60a00672 | **À REPRENDRE** | `origine` est périmée d'un pan à l'autre. Le texte affiché est faux (voir ci-dessous). |
| a2e779e4c | TIENT | D8 : quand la pose ne bouge pas (`memesPositions(cible, poses)`, seuil 5 mm), retour anticipé sans photo d'annulation. Un écart de moins de 5 mm est invisible à l'écran. |
| bb679af81 | TIENT | D9 : la note `rp9-layout-note` est réécrite, avec « La pose passe en placement libre. » si la pose n'était pas libre. `poser` vaut `hydrateLayout(p, undefined, 'free')` (`roof-tool-pro11.ts:3449-3452`) et repose les modules à l'identique, donc « compte inchangé » est vrai. |

**b60a00672, constat.** Fichier `apps/web/src/scripts/roofPro11/alignementRangees.ts`, lignes 235 (`let origine … = null`), 256 (capture), 261-263 (`retourOrigine` puis `MOTIF_ORIGINE_PERDUE`), relu identique à bb679af81.

- `origine` (et `courant`) sont des variables de fermeture de `monterAlignementRangees`, montée une seule fois. Ils ne sont jamais remis à zéro quand on change de pan, de module ou de document.
- Activer un autre pan (`roof-tool-pro11.ts:2643`) passe par la branche « lattice » de `hydrateLayout` (`layoutEditor.ts:1705-1724`). Cette branche n'appelle pas `signalerPoseRelue`, et rien n'est émis non plus si le pan n'a pas de pose sauvegardée. Le sélecteur garde donc la valeur du pan précédent.
- Scénario :
  1. Sur le pan A, choisir « Centre ». `origine` reçoit les poses de A.
  2. Ouvrir le pan B, pavé en grille, avec un autre nombre de modules. Le sélecteur affiche toujours « Centre ».
  3. Choisir « Gauche (pavage d'origine) ». `retourOrigine` renvoie null (longueurs différentes) et la note affiche « Le pavage d'origine n'est plus repris : des modules ont été posés ou déplacés depuis l'alignement ».
- Ce message est faux : rien n'a été posé ni déplacé sur B. De plus, « Gauche » ne peut pas restaurer B.
- Variante : B est en placement libre. L'événement remet `courant` à jour, mais `origine` reste celle de A, et le même faux motif s'affiche. Dans un cas fabriqué (même compte de modules, même alignement), l'origine de A pourrait même être reposée sur B.
- Attendu : remettre `origine = null` (et resynchroniser `select`/`courant`) à chaque activation de pan ou relecture de document, ou rattacher l'origine à l'identifiant du pan.

### R68b (`lot22/defauts-r68b`)

| sha | verdict | motif |
|---|---|---|
| 4ea55a5bd | **À REPRENDRE** (partiel) | Seule l'étiquette « Surface : » refuse l'aire absurde. Les deux tableaux de statistiques l'affichent encore. |
| 21c61e569 | **À REPRENDRE** (moyen) | La carte attribue toujours le « 0 tient » au contour du toit, alors que la cause peut être ailleurs. |
| f8acd73d5 | TIENT | En placement libre, la note vaut `NOTE_COUPURE_LIBRE` et ne dit jamais « Coupure réelle ». Test-du-test présent dans `coupuresPavage.test.ts:110-133`. |
| a4c778bd2 | TIENT | `obstaclesUi.ts::obstacleHorsDesPans` lit l'emprise (`anneauObstacle` : rectangle, cercle, polygone) et applique `anneauxSeChevauchent`. Un obstacle entièrement dehors est signalé ; un obstacle qui contient le pan ne l'est pas. Callers aux lignes 1617 et 1679. |

**4ea55a5bd, constat.**

- `apps/web/src/lib/roof.ts:122-141` ajoute `SURFACE_TOIT_MAX_M2` et `MESSAGE_TOIT_DEMESURE`. Le commentaire de la ligne 136 dit « Seuil unique de l'atelier : tout lecteur l'importe d'ici ».
- Seul `roof-tool-pro11.ts:430` (`roofAreaLabel`) l'importe : grep de `SURFACE_TOIT_MAX_M2` et de `roofAreaLabel` dans `apps/web/src`, aucun autre lecteur.
- La même aire, non bornée, reste affichée en m² à deux endroits :
  - le tableau par pan, `zones.ts:720` (`Math.round(p.areaM2)`) ;
  - le tableau du site, `panStats.ts:373` (`${cellule(v.areaM2)} m²`).
- Scénario : un document dont les coordonnées sont des mètres lus comme des degrés. L'étiquette affiche le message de refus, mais les tableaux de statistiques, juste en dessous, affichent une aire de l'ordre du milliard de m².
- Le plan (ACAL1749, D-ACAL-232) demande que cette surface soit « refusée avec un motif, pas affichée ».
- `prefill.ts:106` (le pré-remplissage de « surface toit » par `geodesicArea`) n'est pas non plus borné. Le pli reconnaît lui-même que le côté serveur n'est pas fait.

**21c61e569, constat.**

- `totalPose` (`surfacePose.js`) applique maintenant la même priorité que le serveur, `posees ?? declare`. Cette partie tient.
- Le problème est dans `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx:260-265`. Quand `tient === 0`, la carte affiche « Aucun panneau ne tient sur le contour du toit : vérifiez ce contour à l'étape Toit ».
- `tient` vient de `data-tiennent` (`optimizer.ts:642-643`). Il vaut 0 aussi quand le contour est juste, dans ces cas :
  - les retraits de la société mangent tout le pan (le cas même de 387bb3888 : petit toit plat avec un retrait de rive de 0,80 m) ;
  - des obstacles couvrent le pan ;
  - le module est plus grand que le pan ;
  - le seuil d'accès solaire écarte tous les modules.
- Scénario : toit plat de 3 × 1,5 m, retrait de rive société 0,80 m. L'atelier (`causeDuPanVide`) nomme bien le retrait, mais la carte envoie corriger le contour, qui est juste. La cause affichée est fausse.
- Attendu : une phrase neutre (« Aucun panneau ne tient sur ce pan ») ou la reprise de la cause mesurée.

### reprise-textes2 (`lot22/reprise-textes2`)

| sha | verdict | motif |
|---|---|---|
| 727332375 | TIENT | `simulation.py::_serie_de_chaine` ajoute `service` et `motif_composantes`. Les lecteurs de la série sont du texte seul : `pvgis_serie.py:171 motif_composantes_de` (repli sur la même constante que PVGIS) et `etapes/bifacial.py:202-204 _est_un_fichier`. Ces champs n'entrent ni dans `hash_entree` ni dans `empreinte_simulation`, et le golden calx196 ne passe pas par cette fonction. |
| 24310bc63 | TIENT | Nouvel état `non_relu` dans `lecturePretAEnvoyer.js`. Tous ses lecteurs l'affichent sans jamais montrer « Prêt à envoyer » : `RailGuide.jsx:32-62` ; `GroupesPretAEnvoyer.jsx:368-453` ; `PretAEnvoyer.jsx:190-207` ; `etatVerdict.js::etatPerime` (`COMPTE_NON_RELU`), lu par `AffectationChaines.jsx:580`. Course vérifiée : `perimer` passe avant que `allSettled` pose l'échec. |

## Rouge CI probable

Aucun trouvé.

- Le grep des anciens libellés dans `apps/web/src`, `frontend/src`, `e2e`, `frontend/e2e` et `apps/web/tests` (« Placement libre conservé — », « Rangées alignées (Gauche », « 0 panneaux · 0,00 kWc », « Coupure réelle ») ne trouve que des tests mis à jour par les plis eux-mêmes, ou des commentaires.
- flake8 (longueur max 120) sur `simulation.py` et `test_calx62_meteo_fichier.py` : exit 0.

## Exécuté / non vérifié

- **frontend :** `npx vitest run` sur `PretAEnvoyer.test.jsx`, `AffectationChaines.test.jsx` et `EtapePanneaux.test.jsx` : 3 fichiers, 211 tests verts. `node --test surfacePose.test.mjs` : 17 pass, 0 fail.
- **apps/web :** `tests/roof.test.ts` passe avec un second fichier (2 fichiers, 56 tests verts).
- **apps/web, non lancés (environnement) :** `alignementRangees.test.ts`, `edgesUi.test.ts`, `obstaclesUi.test.ts` et `optimizer.test.ts`. `apps/web/node_modules` est vide, et `maplibre-gl` et `three` sont introuvables, même avec un alias vers le `jsdom` de `frontend`. Le test `coupuresPavage.test.ts` n'a pas été lancé non plus ; il a seulement été lu.
- **Tests serveur** (`test_calx62_meteo_fichier.py`, golden calx196) : lus, non exécutés (Django absent).
- **Non vérifié :** l'ancestralité de f8acd73d5, a4c778bd2, 727332375 et 24310bc63 dans la HEAD actuelle (`lot22/defauts-r70`) ; la commande a dépassé le délai. Les 7 autres commits sont bien dans HEAD. Les lignes citées pour b60a00672, 4ea55a5bd et 21c61e569 ont été relues dans `git show <sha>:<fichier>`.
- Aucun rendu navigateur n'a été fait : les scénarios sont déduits de la lecture du code.

## OPTIONNEL (hors correction)

- 44f5884d3 : quand `freeGeom()` est null (`rowWidthM ≤ 0`, `freeMode.ts:81-99`), le repli `r ?? {gardes:n,…}` (`layoutEditor.ts:1615-1619`) dit « Vérifié » alors que rien n'a été vérifié. Cas limite.
- 44f5884d3 : avec un retrait de 0, la mention des marges « qui ne valent que pour vos prochains gestes » est vraie mais inutile.
- 387bb3888 : les retraits manuels du pan remplacé par la découpe étaient déjà perdus avant ce pli (antérieur).
- f8acd73d5 : la note ne se repeint pas au basculement libre/calculé ; elle se repeint seulement à la saisie et quand les champs sont remplis de nouveau.
- a4c778bd2 : un obstacle juste dehors, mais dont le dégagement touche le pan, peut encore gêner le pavage (antérieur).
- 21c61e569 : aucun repli sur `result.count`, ce qui manquait déjà avant ce pli (pas une régression).

A REPRENDRE: b60a00672 4ea55a5bd 21c61e569
