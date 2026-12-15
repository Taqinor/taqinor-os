# Lot 24 — état réel des « défauts » des verdicts du 05-06/12 sur le HEAD actuel

Vérificateur en lecture seule, 15/12/2026. NOTE : écrit dans le scratchpad, l'écriture dans le worktree suspicious-pasteur-9b857a est refusée par un hook (autre worktree) ; à recopier dans docs/audits/l5-calepinage/lot24/. Dépôt : worktree `suspicious-pasteur-9b857a`, branche `dev-lot24`, HEAD `40a3bad49`
(= `origin/main` `014686d35` + Fold `lot23/fiche-devis` + Fold `lot23/economie-arrondi`).

Sources lues : `lot22/tri-F-a.md` (10 D + 4 G), `lot22/tri-F-b.md` (3 D), `lot22/missions-R84-suite.md` § « Défauts réels non corrigés »
(11 puces, 12 identifiants), `lot22/inventaire-restes.md` (cadre), `lot22/missions-R92-suite.md` (corrections déjà établies à `c1ac88ed8`),
`REPRENDRE-ICI.md` §14-15 de `origin/lot23/suite-preuves`.

## Commandes jouées (preuves communes)

- `git merge-base --is-ancestor <pile> HEAD` : `702c2e3f5` 0, `c1ac88ed8` 0, `8c0964867` 0 (les trois piles sont ancêtres de HEAD).
- `git log --format='%H …' 702c2e3f5..HEAD > log-pile-head.txt` (923 commits) puis `grep -c "^<sha>"` : les 22 commits de correction cités
  plus bas sont TOUS dans `702c2e3f5..HEAD` (donc ancêtres de HEAD), sauf `e850dc0f0` et `265bdc6b3`, ancêtres de `702c2e3f5` lui-même
  (`merge-base --is-ancestor` = 0). (`merge-base --is-ancestor` direct a dépassé 20 s sur certains SHA : la liste de `git log` le remplace.)
- `git log c1ac88ed8..HEAD -- <26 fichiers>` : seuls ont bougé depuis la pile R92 : `BoutonDevis.jsx` (`47040633d` ACAL1705),
  `CarteDevisCree.jsx` (`7df26cced` ACAL866 a, `47040633d`), `PhotoSiteCalage.jsx` (`1861a2c71` ACAL1443), `EtapePanneaux.jsx`
  (`b5359b377`, `777da889c` ACAL1504, `5b4b334e6`, `a3294bdef`), `poseSurfaces.ts` (`c1ac3c7df`, CI seulement). Aucun commit sur
  `shadingEngine.ts`, `scene3d.ts`, `underlay.ts`, `vueFermetureToit.ts`, `siteRotation.ts`, `documents/__init__.py`, `ventes/views/devis.py`,
  `ventes/serializers.py`, `alignementRangees.ts`, `layoutEditor.ts`, `optimizer.ts`, `freeMode.ts`, `panVerrouille.ts`, `retraitsSociete.ts`,
  `plages_usuelles.py`, `views/electrique.py`, `LigneSurLaDuree.jsx` : les corrections du lot 22 n'y ont pas été défaites.
- `git log 702c2e3f5..c1ac88ed8 -- shadingEngine.ts scene3d.ts underlay.ts poseSurfaces.ts vueFermetureToit.ts ventes/views/devis.py ventes/serializers.py`
  : seulement `8ca9e72e5` (R69 ACAL1718), `52a1d286c` et `c82cdde5d` (ACAL1412) — aucun ne traite un défaut de la liste R84.
- Branches lot 23 NON pliées (`merge-base --is-ancestor origin/lot23/<b> HEAD` = 1) : `defauts-tri-1`, `etats-simulation`, `outil-toit`,
  `outil-toit-2`, `outil-toit-reprise`, `simulation-en-cours`, `suite-preuves`. Pliées (= 0) : `serveur`, `atelier-react`, `chiffrage-devis`,
  `vue-client-chiffres`. Leurs commits de correction (non pliés) sont cités au cas par cas.
- `cd backend/django_core && lint-imports --contract ventes-n-importe-pas-la-simulation-du-calepinage` → « (ACAL2018) KEPT — Contracts: 1 kept, 0 broken ».

## Classement

| Classement | Nombre | Identifiants |
|---|---|---|
| CORRIGÉ → à rejouer | 15 | 554, 574, 584, 710, 935, 1503, 1527, 1528, 1625, 1829, 2018, 1425, 1443, 1705, 2032 |
| Sans correctif de code requis → geste à rejouer | 3 | 404, 701, 1280 |
| PAS CORRIGÉ → à corriger | 10 | 942, 1408, 1515, 1828, 2042, 2030, 1422, 866, 2013, 2020 |
| ATTEND UNE DÉCISION | 1 | 515 |
| Total | 29 | 13 D (tri F) + 4 G (tri F-a) + 12 identifiants (R84) |

Dont « PAS CORRIGÉ mais correctif DÉJÀ ÉCRIT sur une branche lot 23 non pliée » : 1408/1515 (`32e7258b5`, `origin/lot23/outil-toit-2`),
2030 (`231cbbd3d`), 1422 (`73a8e2306` puis `b9e3d5852`, `origin/lot23/outil-toit-reprise`). Ne pas les réécrire : reprendre ces commits.

## Détail par défaut

Format : (a) constat — `fichier:ligne` ; (b) état sur HEAD et preuve ; (c) classement et geste.

### Tri F — défauts (13)

- **ACAL515** — (a) `apps/web/src/scripts/roofPro11/siteRotation.ts:61-64` (`pivoterSite`) compte `geometry.count` / `result.panels` (pose auto)
  comme « posés » : « retirez la pose avant de pivoter » est impossible à l'écran. Appelant : `zones.ts:859-862` (`pivoterSiteActif`).
  (b) Code inchangé (aucun commit depuis `c1ac88ed8`) ; `lot23/defauts-tri-1` (`f56b197af`, non plié, docs seules) le range en question au
  fondateur. (c) **ATTEND UNE DÉCISION** (REPRENDRE §14 : « seule une pose faite à la main bloque le pivot — recommandé »). Après réponse :
  `siteRotation.ts:58-66`, petite (≈ 5 lignes + test `siteRotation.test.ts`).
- **ACAL554** — (a) `layoutEditor.ts::hydrateLayout` vidait l'historique de l'atelier au report → « Rien à annuler ». (b) Corrigé par
  `407b9712c` (06/12 07:47, ancêtre) : `layoutEditor.ts:1725` et `:1745-1746` ne vident l'historique de l'atelier que `if (nouveauDocument)`
  (`viderHistoriqueAtelier`, `:1189`). (c) **CORRIGÉ → rejouer** sans enregistrer : étape Panneaux, mode Expert, 3 pans, « Appliquer ces réglages à… »
  sur la ligne de A, cocher B et C, confirmer, lire module et compte de B et C, ↶ une fois, relire (geste complet : `missions-R92-suite.md` R92).
- **ACAL574** — (a) `panVerrouille.ts::refuserGestePente` ne testait pas `existant` : pente/azimut écrits sur un pan existant (chiffre faux).
  (b) Corrigé par `c7a884a11` (ancêtre) : `panVerrouille.ts:20` lit `motifPanVerrouille(...) ?? motifPanExistant(...)` ; appelant de production
  `roof-tool-pro11.ts:3692` (`penteRefusee`, utilisé `:3695`, `:3704`, `:3712`, `:3722`, `:3737`). (c) **CORRIGÉ → rejouer** sans enregistrer :
  pan avec panneaux, cocher « Pan existant », tenter pente, azimut, pivoter, redimensionner, module, « Déplacer les panneaux » ; relever modules
  et production avant/après (R92).
- **ACAL584** — (a) `alignementRangees.ts::monterAlignementRangees` : « Gauche » n'agissait pas mais disait « Rangées alignées » (D7) ;
  Ctrl+Z après enregistrement sans effet (D8). (b) Corrigé par `b60a00672`, `20985a805` (D7), `a2e779e4c` (D8), `bb679af81` (D9), tous dans
  `702c2e3f5..HEAD` : `alignementRangees.ts:154-165` (pavage d'origine), `:295`, `:308-321` (« rien n'a bougé ») ; appelant
  `roof-tool-pro11.ts:3467`. (c) **CORRIGÉ → rejouer, SIMULE** (D8 exige « Enregistrer » puis Ctrl+Z) : Centre (jeu 0,065 m), Gauche, Ctrl+Z,
  Droite, Justifié, Enregistrer, Centre, Ctrl+Z, Centre sur pan déjà centré (R93).
- **ACAL710** — (a) `LigneSurLaDuree.jsx` arrondissait la garantie 84,9 à 85 %. (b) Corrigé par `2192bf61b` (ancêtre) : `LigneSurLaDuree.jsx:20`
  (`formatNumber(pct, { maxDecimals: 4 })`) utilisé `:51` (ligne) et `:75` (tableau). (c) **CORRIGÉ → rejouer** sans enregistrer, onglet
  Production d'un calepinage DÉJÀ simulé qui sert 84,9 (`GET resultat/` → `production.duree_de_vie.garantie.pct_a_25_ans`) ; s'il n'en existe
  aucun sur la pile, passer en mission SIMULE.
- **ACAL935** — (a) `BoutonDevis.jsx` : 409 sans état, « À compléter : 2 points » absent, résumé à chaud 6 contre rail 4 (`views/electrique.py`).
  (b) Corrigé par `5cee53ffa`, `c63c5562e`, `8142eac59`, `04ed8d043` (tous ancêtres) : `CarteDevisCree.jsx:31` (`cal-devis-etat`),
  `BoutonDevis.jsx:300` (refus amené dans la vue), `:911`, `views/electrique.py:340` (`points_a_regler`), `refusDevis.js:34` (libellé de champ).
  (c) **CORRIGÉ → rejouer, SIMULE** (« Générer le devis » enregistre et écrit un devis, jamais envoyé) : cadre, résumé, rail, refus « surface
  sans module » (R93).
- **ACAL942** — (a) `backend/django_core/apps/calepinage/services/documents/__init__.py:455` : `a_resultat = isinstance(resultat_brut, dict) and
  bool(resultat_brut)` est vrai pour tout résultat non vide, même non simulé ; alors `base_ok` (`:461`) est vrai et chaque carte passe par
  `_etat_du_document` (`:302-399`), où seuls `rapport_etude` (`:328-330`) et `diagramme_pertes` (`:390-392`) disent « il manque le calcul » ;
  `document_asbuilt` (`:376-379`), `export_projet_json` / `presentation_compacte` (`:395-399`) se disent DISPONIBLES sans simulation, et
  `plan_cablage` / `rapport_ombrage` disent un autre motif. (b) **Non corrigé** : `git blame` → ligne 455 datée 09-23 (`2a2dfcc346`) ; la
  boucle `:467-476` (motif neuf pour les neuf cartes) date du 11-21 (`65863cc70f`), AVANT le verdict R42 : elle ne couvre que `resultat`
  vide. `9609fe480` ne touche que `PanneauDocuments.jsx` (relecture après « Enregistrer »). Aucun commit sur ce fichier depuis `c1ac88ed8`.
  (c) **PAS CORRIGÉ → à corriger** : faire dépendre `a_resultat` d'un résultat SIMULÉ (`resultat_brut.get('simule')`, en gardant l'exception
  pompage `:460`) ou servir `MOTIF_SANS_SIMULATION_DOCUMENT` dans `_etat_du_document` pour toute carte quand `not resultat.get('simule')` ;
  ne pas toucher `contract_samples/calepinage_documents.json` (D-ACAL-242). Petite (≈ 5-15 lignes + test Django dans le module de test
  documents existant, la CI tranche). Puis rejeu SIMULE (Enregistrer, ouvrir Documents sans relancer la simulation, lire les neuf cartes).
- **ACAL1503** — (a) `retraitsSociete.ts::poserRetraitsSurPanActif` : retraits société non posés (D3). (b) Corrigé par `387bb3888` (ancêtre) :
  `retraitsSociete.ts:71` (`poserRetraitsSurPansDecoupes`), appelant de production `roof-tool-pro11.ts:1200`. (c) **CORRIGÉ → rejouer, SIMULE** :
  nouveau calepinage, puce « Plat » AVANT « Créer le toit », 3 × 1,5 m, relever les retraits, Enregistrer, recharger, rouvrir, console (R93).
- **ACAL1527** — (a) Même cause qu'ACAL554 (copie superficielle ; « Rien à annuler »). (b) Corrigé par `407b9712c` (voir ACAL554).
  (c) **CORRIGÉ → rejouer** sans enregistrer : Zone 1 Jinko 710 W, Zones 2-3 en Canadien, report sur 2 pans, Ctrl+Z et ↶, lire le MODULE ET LE
  COMPTE des zones 2 et 3 (R92).
- **ACAL1528** — (a) `freeMode.ts::freeGeomFrom` : à la réouverture, empreinte re-pavée, orientation re-choisie, panneaux libres chevauchés.
  (b) Corrigé par `0243dd550` et `a04bbf188` (ancêtres) : `freeMode.ts:180-187` (`verrousPoseLibre`), lu par `optimizer.ts:781-783` et `:1417` ;
  posé par `roof-tool-pro11.ts:2133`, `:2654`, `layoutEditor.ts:1491`, `:1644`, `:1721`. (c) **CORRIGÉ → rejouer, SIMULE** : Ctrl+clic 2 panneaux,
  Ctrl+C, Ctrl+V (note unique « Collé — 2 panneaux »), collage dans un autre pan, collage refusé, Enregistrer, recharger, rouvrir, relire le sens (R93).
- **ACAL1625** — (a) `plages_usuelles.py::_motif_absence` disait « lue » une page HelioScope refusée. (b) Corrigé par `baa46be67` (ancêtre) :
  `plages_usuelles.py:106-108` (« pages lues, sans bande applicable » / « non lue (refus du site) ») ; `lot23/serveur` (`40069af77`, plié) le
  confirme. (c) **CORRIGÉ → rejouer**, API seule, sans simulation : `GET resultat/` d'un calepinage déjà simulé, lire `cascade.plages.motif_absence`.
- **ACAL1829** — (a) `EtapePanneaux.jsx` : `ligneMax` vide sans chiffre. (b) Corrigé par `6b6a2624a` (ancêtre), toujours en place après les
  commits ACAL1504 (`b5359b377`, `777da889c`) : `EtapePanneaux.jsx:346-359` (motif quand `ligneMax` est vide), rendu `:432`. (c) **CORRIGÉ →
  rejouer** sans enregistrer : étape Panneaux, planche v1 | v2 | réel 1440 × 900, lire la carte « Le plus de panneaux » avant et après l'avoir choisie (R92).
- **ACAL2018** — (a) `porte_calepinage.py::production_du_plan_par_defaut` importait `calepinage.services.simulation`. (b) Corrigé par
  `0428fed2c` (06/12 00:36, dans `702c2e3f5..HEAD`) : `porte_calepinage.py:245` importe `services.refus_simulation` ; contrat
  `backend/django_core/.importlinter:830-839` ; `lint-imports --contract …` → KEPT (joué, voir plus haut) ; `git grep` d'un import direct de
  `calepinage.services.simulation` sous `apps/ventes` hors tests : vide. (c) **CORRIGÉ → « rejouer » = preuve sans écran** : la sortie
  `lint-imports` ci-dessus + le test Django du façade (`pose_pour_moteur`) en CI ; aucune simulation.

### Tri F-a — gestes à rejouer (4)

- **ACAL404** — (a) Relecture indépendante de 100 % des URL de `backend/django_core/apps/calepinage/data/profil_depart.json` non consignée.
  (b) Rien à corriger dans le code. (c) **Geste à rejouer**, sans écran ni simulation : une ligne par entrée (clé | URL | valeur | lue | écart).
- **ACAL701** — idem sur `backend/django_core/apps/calepinage/data/plages_usuelles.json`. (c) **Geste à rejouer**, sans écran.
- **ACAL1280** — (a) Cibles 44 px, focus visible, tailles de texte : aucune assertion. (b) Toujours aucune : `Rail.test.jsx:812-813` ne teste que
  clavier et rôles ; la CSS ne fixe que `min-width: 44px` (`frontend/src/styles/calepinage/50-coque-atelier.css:149`) ; aucun commit depuis
  (`git log -3 -- Rail.test.jsx`). (c) **Geste à rejouer** sur la pile (mesure, clair puis sombre, sans enregistrer) ; si une mesure échoue,
  c'est un défaut à ouvrir (pas pré-classé ici).
- **ACAL1425** — (a) Trace antérieure à la correction des cotes d'un contour tracé. (b) Corrigé par `e850dc0f0` (ancêtre de `702c2e3f5`) :
  `surfacePose.js:200` (`saisieDepuisSurface`), appelants `useSurfacePose.js:78`, `:102`. (c) **CORRIGÉ → rejouer** sans enregistrer : onglet
  Terrain d'un champ « contour tracé » déjà enregistré, `roof_layout` relu avant/après (identique).

### Tri F-b — défauts (déjà ci-dessus) : ACAL1625, ACAL1829, ACAL2018.

### `missions-R84-suite.md` — « Défauts réels non corrigés » (11 puces)

- **ACAL1408 / ACAL1515** — (a) La rampe rend le panneau ombré le plus pâle ; le blanc n'est pas sur la rampe de la légende. R84 nommait
  `shadingEngine.ts`, mais la teinte est écrite par `apps/web/src/scripts/roofPro11/scene3d.ts:1019-1030` (`ecrireTeintesPanneaux`, gain
  `:2595`, appel `:2666`). (b) **Non corrigé sur HEAD** : aucun commit sur `scene3d.ts` ni `shadingEngine.ts` depuis `702c2e3f5`. Correctif
  ÉCRIT mais non plié : `32e7258b5` (« sRGB converti en linéaire avant le gain », `scene3d.ts` + `scene3d.test.ts`) sur `origin/lot23/outil-toit-2`,
  jamais critiqué (REPRENDRE §15). (c) **PAS CORRIGÉ → à corriger** : reprendre `32e7258b5` (cherry-pick), critique, plier. Petite.
- **ACAL2042** — (a) Bande sombre sur le bord haut du toit choisi ; cause non lue (`scene3d.ts`, couche `rp9-3d` ; contour or `cotesAretes.ts:57`,
  `:135`, `:148`). (b) **Non corrigé** : aucun commit sur `scene3d.ts` depuis `702c2e3f5`. (c) **PAS CORRIGÉ → à corriger**, cause à établir
  d'abord (pistes REPRENDRE §14 : `scene3d.ts:1819`, `:2216` — dalle `0x8b9099` translucide quand `dim` / sans `teintes`). Moyenne.
- **ACAL1828** — (a) Pan gris (179,179,180) identique en clair et en sombre. (b) **Non corrigé** : `underlay.ts:408` et `mapDraw.ts:640-664`
  suivent déjà le thème ; la lane `lot23/outil-toit` (`5a91a949c`, non pliée) le dit « contesté » : gris introuvable dans le dossier, piste 3D
  non vérifiée. Le constat n'est donc ni réfuté ni corrigé. (c) **PAS CORRIGÉ → à corriger** avec ACAL2042 (même fichier, même piste :
  `scene3d.ts:1819-1823` et `:2216`, couleurs de dalle non thématisées). Moyenne.
- **ACAL2030** — (a) Select « Genre » du champ au sol à 28 px, rayon 4 : `apps/web/src/scripts/roofPro11/poseSurfaces.ts`. (b) **Non corrigé
  sur HEAD** (seul commit depuis la pile : `c1ac3c7df`, CI). Correctif écrit non plié : `231cbbd3d` (1 ligne + `poseSurfaces.test.ts`), sur
  `origin/lot23/outil-toit` et `outil-toit-reprise`. (c) **PAS CORRIGÉ → à corriger** : reprendre `231cbbd3d`. Très petite.
- **ACAL866** — (a) Liste des devis en 20,7 s (délai front 20 s → « 0 devis ») : `backend/django_core/apps/ventes/views/devis.py:256-295`
  (≈ 20 `prefetch_related`) et `:361-368` (`DevisListeSerializer`). (b) Partie (a) « Voir le devis » : FAITE (`7df26cced`, plié par `2a207b1dd`) —
  mais `FicheDevisParId.jsx:31` redirige vers `/ventes/devis?devis=<id>&apercu=1`, donc la LISTE se charge toujours. Lenteur : **non corrigée**
  (aucun commit sur `views/devis.py` ni `serializers.py` depuis `702c2e3f5`). (c) **PAS CORRIGÉ → à corriger** : alléger le `queryset` de
  l'action `list` (prefetch utiles à `DevisListeSerializer` seulement) et les champs calculés par ligne ; mesure par compte de requêtes
  (`assertNumQueries` dans le test existant de la liste) puisque Django ne tourne pas sur l'hôte. Moyenne. Ne touche pas au calcul des montants.
- **ACAL1443** — (a) Jumeau natif `<input type="file">` dans `PhotoSiteCalage.jsx` (l.599 à l'époque). (b) Corrigé par `1861a2c71` (06/12 13:51,
  dans `c1ac88ed8..HEAD`) : `PhotoSiteCalage.jsx:602` rend `SelecteurFichier` (bouton français) ; le seul `<input` restant (`:557`) est le
  curseur d'opacité. (c) **CORRIGÉ → rejouer** sans simulation (dépose une photo de site : écriture de fichier, pas d'enregistrement du
  calepinage) : bloc calage d'une photo, lire le bouton « fichier de calage », capture 1440 × 900 claire et sombre. Exige une pile qui sert HEAD.
- **ACAL1705** — (a) La carte « Devis … créé » n'était ni ramenée dans la vue ni focalisée. (b) Corrigé par `47040633d` (06/12 13:49, dans
  `c1ac88ed8..HEAD`) : `CarteDevisCree.jsx:14-21` (`scrollIntoView` + `focus` sur `amenerA`), appelant de production `BoutonDevis.jsx:877`
  (`amenerA={creations}`). (c) **CORRIGÉ → rejouer, SIMULE** (« Générer le devis ») : page défilée en bas, générer, lire que la carte est
  visible et `document.activeElement` = `cal-devis-cree` ; un re-rendu (changer d'onglet et revenir) ne re-défile pas. Exige une pile qui sert HEAD.
- **ACAL1422** — (a) Cadrage de fermeture sur tout le conteneur, panneau droit et rail non retranchés : `apps/web/src/scripts/roofPro11/vueFermetureToit.ts:23`
  (`cibleFermetureToit`), appelant `roof-tool-pro11.ts:2468`. (b) **Non corrigé sur HEAD** (aucun commit sur `vueFermetureToit.ts` depuis
  `702c2e3f5` ; `2fac176f4` ne traite que le double-clic). Correctifs non pliés : `73a8e2306` (critique `9b4050c40` : « sans effet », l'appelant
  ne passait pas `margesPx`), puis `b9e3d5852` (reprise : touche `roof-tool-pro11.ts`, `cadrageToit.ts`, `vueFermetureToit.ts`), jamais
  critiqué ; branche `origin/lot23/outil-toit-reprise` coiffée d'un WIP `dedeaff95` (ACAL551, non testé). (c) **PAS CORRIGÉ → à corriger** :
  partir de `outil-toit-reprise`, vérifier que `roof-tool-pro11.ts:2468` passe la zone libre mesurée, finir ou écarter le WIP, critique. Moyenne.
- **ACAL2013** — (a) L'étape Électrique dit « chaînes non calculées » au lieu de la longueur et du nombre de chaînes de la conception (D2,
  calepinages 526 et 529 de l'ancienne pile). (b) **Non corrigé, cause non établie** : `services/equipements.py:276-297`
  (`options_de_la_conception`) n'impose `longueur_forcee` / `nombre_onduleurs` que si la pose compte autant de panneaux que la conception
  (`:289-291`) et qu'aucun onduleur n'est désigné ; aucun commit depuis `702c2e3f5` ne vise ACAL2013 (`grep ACAL2013 log-pile-head.txt` : vide).
  (c) **PAS CORRIGÉ → à corriger** : établir d'abord pourquoi 526/529 tombent hors de la condition `:289-291` (pose ≠ conception, ou pas de
  chaînage servi), puis corriger le chemin ou dire la cause à l'écran (D-ACAL-228). Moyenne, opus.
- **ACAL2020** — (a) « La conception relue porte « selon votre relevé » » : la mention n'existe nulle part. (b) **Non corrigé** :
  `git grep -il "selon votre relev" HEAD -- frontend apps backend` → vide (joué) ; le relevé collé est lu `services/consommation.py:1460-1468`
  (`origine` csv). (c) **PAS CORRIGÉ → à corriger** : livrer la mention là où la conception relue dit sa source de consommation (serveur
  `consommation.py` + l'écran qui la lit), test dans `test_acal_consommation_proposee.py`. Petite à moyenne. La lane peut CONTESTER si un
  libellé de provenance équivalent est déjà servi (alors amendement du texte).
- **ACAL2032** — (a) Un obstacle glissé faisait passer la pose libre de portrait 30° / 1 rangée à paysage 5° / 3 rangées (R68 D1, 06/12 07:28).
  (b) **Corrigé par cause commune** : `0243dd550` (06/12 07:41, APRÈS le verdict, ancêtre) fige sens et inclinaison de la pose libre ;
  `optimizer.ts:779-783` les impose au re-pavage (« réouverture, obstacle ajouté ») ; `layoutEditor.ts:1640-1645` garde chaque panneau qui tient
  (`panExistant.ts:58-81`, `tenirPoseLibre`) et le dit (`:90-96`). Établi par lecture, pas par exécution. (c) **CORRIGÉ → rejouer, SIMULE** :
  pan 12 × 8, 6 panneaux libres portrait 30°, Enregistrer, rouvrir, glisser un obstacle sur 2 panneaux, lire orientation et inclinaison
  (inchangées), compter les déplacés (2), Enregistrer, rouvrir, comparer `freeState`. Si l'orientation bascule encore : défaut à rouvrir.

## Lanes proposées (PAS CORRIGÉ, 10 identifiants, fichiers disjoints)

| Lane | Tâches | Fichiers | Départ | Modèle |
|---|---|---|---|---|
| L24-A « teintes et gris de la 3D » | ACAL1408, ACAL1515, ACAL1828, ACAL2042 | `apps/web/src/scripts/roofPro11/scene3d.ts`, `scene3d.test.ts` (lecture : `underlay.ts`, `mapDraw.ts`, `cotesAretes.ts`) | `origin/main` + cherry-pick de `32e7258b5` seul | opus (deux causes non lues) |
| L24-B « fermeture du toit et sélecteur Genre » | ACAL1422, ACAL2030 | `vueFermetureToit.ts`, `cadrageToit.ts`, `zoneLibre.ts`, `roof-tool-pro11.ts` (l.2468 seulement), `poseSurfaces.ts` (+ tests) | `origin/lot23/outil-toit-reprise` (contient `231cbbd3d`, `73a8e2306`, `b9e3d5852`, WIP `dedeaff95` ACAL551 à finir ou écarter) | opus (deux échecs « fonction orpheline ») |
| L24-C « serveur calepinage : documents, chaînes, relevé » | ACAL942, ACAL2013, ACAL2020 | `services/documents/__init__.py`, `services/equipements.py` (et `services/electrique.py` si la cause y est), `services/consommation.py` + modules de test existants | `origin/main` | opus |
| L24-D « liste des devis lente » | ACAL866 (reste : lenteur) | `backend/django_core/apps/ventes/views/devis.py`, `apps/ventes/serializers.py` + test de liste existant | `origin/main` | opus (moteur de devis voisin, aucune mesure possible sur l'hôte) |

Disjonction : L24-A seul sur `scene3d.ts` ; L24-B seul sur `roof-tool-pro11.ts` / `poseSurfaces.ts` / cadrage ; L24-C seul sur le calepinage
serveur ; L24-D seul sur `apps/ventes`. ATTENTION : `origin/lot23/outil-toit-2` contient aussi `231cbbd3d` et `73a8e2306` (merge `8348c022a`) :
ne pas la plier en bloc en même temps que L24-B ; L24-A n'en prend que `32e7258b5`.

ACAL515 : poser la question au fondateur (recommandé : seule une pose faite à la main bloque le pivot), puis tâche courte sur `siteRotation.ts`.

## Missions de rejeu (CORRIGÉ + gestes, 18 identifiants) — pile reconstruite sur HEAD

La pile de revue servait `c1ac88ed8` ; ACAL1443 et ACAL1705 dépendent de commits postérieurs (`1861a2c71`, `47040633d`) : rebâtir la pile
sur `dev-lot24` avant TOUT rejeu. Les gestes détaillés de 554, 1527, 574, 710, 1625, 1829, 404, 701, 1280, 1425, 584, 935, 1503, 1528 sont
dans `lot22/missions-R92-suite.md` (R92 / R93) ; les traces R92a / R92b de la session du 06/12 sont incomplètes (REPRENDRE §15) : à rejouer en entier.

| Mission | Simulation | Tâches |
|---|---|---|
| RJ-1 « Atelier sans enregistrer » | non | ACAL554, ACAL1527, ACAL574, ACAL1829, ACAL1425, ACAL1443 |
| RJ-2 « Lecture, API, données, mesures » | non (ACAL710 seulement si un calepinage simulé sert 84,9) | ACAL710, ACAL1625, ACAL2018, ACAL404, ACAL701, ACAL1280 |
| RJ-3 « Enregistrer et générer » | OUI (un seul relecteur qui simule à la fois) | ACAL584, ACAL935, ACAL1503, ACAL1528, ACAL1705, ACAL2032 |

ACAL942 rejoint RJ-3 (ou une RJ-4 SIMULE) une fois L24-C pliée ; les tâches des lanes L24-A/B/D se rejouent après leur pli.

## NON VÉRIFIÉ

- Aucun test vitest ni Django lancé ; aucune pile ni écran. Seule exécution : `lint-imports` (ACAL2018, KEPT) et les `git` cités.
- ACAL2032 « corrigé » est établi par lecture du chemin (`optimizer.ts:779-783`), pas par exécution.
- ACAL942 : la forme exacte d'un `resultat` non vide et non simulé après « Enregistrer » (qui l'écrit) n'est pas établie ; la lecture du code
  montre seulement que ce cas rend 3 cartes disponibles sans calcul.
- ACAL2013 : cause non établie ; ACAL866 : lenteur mesurée sur l'ancienne pile seulement (630 devis), non profilée.
- Les correctifs non pliés (`32e7258b5`, `231cbbd3d`, `b9e3d5852`) n'ont été ni relus ligne à ligne ni testés ici.
