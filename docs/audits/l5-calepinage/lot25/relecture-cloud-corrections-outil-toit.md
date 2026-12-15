# Relecture adverse — origin/cloud/corrections-outil-toit
Tête relue : 5a46c27100 (relue avant : 73527cc034) · base : origin/dev-lot25 bdcd40f2b9 · 2026-12-15
Tâches visées (73527cc034) : 59 commits. Code produit : ACAL1902, 1828, 2080, 515, 1661, 1501, 717, 1732 ; 51 commits de tests seuls (765522e508 ACAL1752 compris).
Suite : 604e252d60 (fusion de dev-lot25, non relue) puis 5a46c27100 (ACAL2051, 2 fichiers : shadingUi.ts, shadingUi.test.ts).

## Exécuté (73527cc034)
- D-ACAL-242 : `git diff --stat` filtré golden / contract_samples / exceptions / .snap : VIDE.
- apps/web vitest, 19 fichiers : 18 verts (825) ; userJourneyPro11 vert 51/51 avec fs.strict false (rouge d'environnement sinon). tsc : 0 erreur.
- frontend : eslint exit 0 ; vitest 583/583 (2 rouges flaky sous charge dans ToitureDesign.test.jsx, verts seuls et en relance).
- Python, 6 classes touchées : 63 OK.
- Mutants produit tous ROUGES : 1902, 1828, 2080, 515, 1661, 1501, 717, 1732, 1752 (3 mutants).
- Mutants tests seuls tous ROUGES : 1618, 764, 781, 813, 820, 851, 853, 584, 506, 1903, 1620, 549, 696 (« 100 − total_pct » vert mais équivalent), 754 (Python).

## Suite relue : 5a46c27100 (ACAL2051, heure de l'ombre)
- Ce qui change : `shadingUi.ts::heureLegaleDuMoment` convertit la cellule solaire [h ; h+1[ de la matrice (`shadingEngine.ts::partMasqueeDeLHeure`,
  bornes h et h+1) en heure civile : milieu de cellule + midi civil du site (`dayProfiles.ts::sunTimes`, NOAA : 720 − 4·lon − équation du temps
  + 60·décalage) − 12, arrondi à l'heure. `publierOmbrePourEcran` publie cette heure, ou rien (ni saison ni heure) sans longitude.
- Fuseau : `dayProfiles.ts::decalageMarocH` (déjà sur dev-lot25, source unique, miroir serveur `decalage_maroc_h`) dit UTC+0 depuis le
  20/09/2026 (décret 2.26.530 cité dans le code), et avant cette date UTC+1 hors ramadan, UTC+0 pendant (Intl). La prémisse « UTC+1 sauf
  ramadan » est donc le régime d'AVANT dans le dépôt. Sonde : décalage aujourd'hui 0, 1er juin 2026 1, 1er mars 2026 (ramadan) 0, février 2027 0.
  Le décalage est pris à la date de lecture, pas au mois de l'ombre : sans effet depuis le décret (0 toute l'année).
  Le texte d'ACAL2051 ne dit pas solaire ou horloge ; la phrase ERP dit « vers <heure> h » (`EtapePanneaux.jsx` l.586), ce qui est honnête pour un arrondi.
- Calcul à la main (mi-mois, décalage 0, midi civil = 12 h + (−lon)·4 min − équation du temps) vs sonde vitest :
  - janvier, −7,6° : 12 h + 30,4 + 9,4 min = 12,66 h ; sonde 12,663 h ; cellule 12 h solaire → 12,5 + 0,66 = 13,16 → 13 (sonde 13).
  - janvier, −5° : 12 h + 20 + 9,4 min = 12,49 h ; sonde 12,490 h ; cellule 12 h → 12,99 → 13 (sonde 13) ; cellule 9 h → 10 (sonde 10).
  - novembre, −7,6° : 12 h + 30,4 − 15,4 min = 12,25 h ; sonde 12,249 h. Juillet, −7,6° : 12,61 h ; sonde 12,607 h.
  Sens juste : un site plus à l'ouest voit le midi solaire plus tard à l'horloge. Le test « +30° de longitude ⇒ 2 h plus tôt » le confirme.
- Jumeaux : `data-ombre-heure` est lu par `constructeur.js::lireOmbre` seulement (git grep). Rien n'est rangé au document, donc aucun PDF ni
  page client. `courbeDirectPerdu.ts::phraseDirectPerdu` (mode expert) dit « … h solaire » : il est honnête.
- vitest shadingUi.test.ts : 119/119 ; filtre ACAL2051 : 6 verts. eslint : apps/web n'a pas de config (erreur de config, rien de lint).
- Mutants (filtre ACAL2051, arbre remis propre après chacun, puis supprimé) :
  - M1 longitude de signe inversé → ROUGE (2) ; M2 (midi civil − 12) de signe inversé → ROUGE (2) ;
  - M3 décalage horaire forcé à 0 → ROUGE (1) ; M6 l'appelant publie `moment.hour` → ROUGE (1) ;
  - M4 milieu de cellule (+0,5) retiré → resté VERT ; M5 équation du temps retirée (12 − lon/15) → resté VERT.

## Bloquant
Aucun. La conversion est juste, dans le bon sens, arrondie et dite « vers ». Le fuseau suit la source unique du dépôt.
73527cc034 : les 8 corrections produit ferment le défaut chez l'appelant réel, le jumeau 1902 est traité, aucun test affaibli.

## Facultatif
- 5a46c27100 : M4 et M5 restent verts. Les cas du test (Casablanca, cellules 9 h et 12 h) donnent la même heure avec ou sans le milieu de
  cellule ou l'équation du temps. Un cas sur une borne d'arrondi les fixerait. Au Maroc, l'écart reste sous 1 h.
- 5a46c27100 : le curseur « Heure du soleil » (toiture-3d-pro-11.astro, `rp9-sun-hour`) affiche une heure solaire sans le dire. Antérieur, hors ACAL2051.
- 5a46c27100 : le produit cellule solaire × `typicalDayByMonth[m][h]` (`momentOmbreLePlusLourd`, comme `applyShadeFactors`) suppose les
  heures PVGIS en heure solaire. Convention antérieure, non vérifiée.
- 515 `zones.ts::pivoterSiteActif` : sur un document ancien sans marque `poseManuelle`, une retouche d'un pan non actif est perdue. Un pan
  effacé non visité est sérialisé sans pose.
- 1732 `choisirModuleDuPanActif` : la pose libre est rejouée à la nouvelle taille (chevauchement possible) et les pans verrouillés reçoivent le module.
- 1902 : l'écart et les cotes du module manquent au balayage. 2080 : layoutEditor écoute encore à l'étape Toit (noté par la lane).
  1828 : PARTIEL, à juger à l'écran.
- 1501 : le chemin ERP n'a pas de test. 1661 : 3,3 s d'attente réelle. 696 : un servi à plus de 0,1 du déduit n'est pas testé.

## Non vérifié
- Le décret 2.26.530 lui-même (pas de source externe consultée ; repris de `dayProfiles.ts`, antérieur à la suite). Ni D-ACAL ni decisions.yml ne le citent.
- Rendu réel à l'écran (alerte d'ombre ERP, 1828, gestes 2080/1661, 3D). Les classes Python qui demandent la base, dont ACAL864.
- La fusion 604e252d60 (contenu de dev-lot25). 36 commits de tests seuls relus sans mutant (liste dans la relecture de 73527cc034, `ot-*.diff`).

PRÊTE
