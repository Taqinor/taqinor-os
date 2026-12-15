# Critique Q — origin/lot25/defauts-r95 (5a32a7d31) et origin/lot25/telephone (5bbfbd092), 15/12/2026

Lecture : `git diff origin/dev-lot25...<branche>` (A : 13 fichiers, +280/-37 ; B : 5 fichiers, +96/-3), fichiers relus par `git show <ref>:<chemin>`.
Exécuté (scratchpad, `git archive` + jonction vers `C:\dev\taqinor-nm-lot24`, jonctions retirées par `cmd /c rmdir`) :
B `vitest EtapeToit.test.jsx -t ACAL1982` → 3 passed ; B `node --test themeAtelier.test.mjs` → pass 32, fail 0 ;
A `vitest PanneauProduction.test.jsx -t "ACAL710|R95|ACAL1634"` → 11 passed. NON EXÉCUTÉ : tests Python (python bloqué), `zones.test.ts` (apps/web sans node_modules).

## Bloquant (justesse / conformité)

1. **2e89eb9d5 (R95 n° 2) — partiel.** Pas une écriture (`electrique.py::_simulation_servie` sert un `copy.deepcopy`, l. 1633-1635).
   Mais le bloc servi peut CONTREDIRE ses propres énergies. La simulation d'un calepinage de lead lit la consommation de la
   conception (`simulation.py::construire_contexte` l. 783, `document_avec_conso_de_la_conception`), alors que
   `simulation.py::empreinte_simulation` hache le `document` BRUT (l. 804-806, `'document': empreinte_document(document)`).
   Quand la conception est recalculée sur une autre consommation (cas du test : version 3 à 8 panneaux, puis version 5 à 16), le résultat reste « à jour »,
   `energie.consommation_kwh` et `par_mois` restent ceux de la v3, et le bloc dit maintenant « lus sur la conception du lead
   (version 5…) » avec la couverture v5. Résultat : une couverture qui n'est plus autoconsommé ÷ consommation affichée à côté.
   Avant le correctif, la définition nommait la v3, avec les taux de la pose : c'était cohérent. Même effet dans le PDF
   (`rapport/__init__.py:267` → `resultat_calepinage` ; `rapport/synthese.py:352` lit `taux_couverture`) et dans la présentation compacte
   (`documents/presentation_compacte.py:120` → `resultat_servi`).
   Le test `test_conso_couv_auto.py::test_r95_le_bloc_servi_relit_la_conception_d_aujourd_hui` appelle `relire_les_taux_a_la_conception`
   EN DIRECT. Si l'on retire les 4 lignes ajoutées à `electrique.py::resultat_calepinage` (l. 1800-1809), il reste vert : l'appelant de
   production n'est pas testé (règle 2 du brief).
2. **a7311d577 (R95 n° 3) — partiel (conformité).** La clause ACAL1634 (PLAN l. 1723) dit « production dans 25 ans : la fiche du module ne
   porte pas sa dégradation ». Le code sert `PHRASE_SANS_DEGRADATION = 'Production sur la durée : la fiche du module ne porte pas sa
   dégradation.'` (`LigneSurLaDuree.helpers.js`). Le message de commit dit « celle de la clause », ce qui est faux. `verdicts-R95.md`
   (1634) renvoyait ce libellé au décideur, et `decisions.yml` n'a aucune décision sur ACAL1634 (grep). L'écart est délibéré (« aucun
   horizon lu ») et peut se défendre, mais il n'est pas tranché. L'unification en une seule phrase, le lien et le champ servi sont bien tenus (tests verts).
## Verdicts
- **1cf1b570c — ok.** Les cas posés par la mission :
  - Pan sans pose tenue : tout rendu de l'optimiseur remet `layoutState` à `null` (`scene3d.ts:2495`), donc `poseTenue` est faux et `poseDessineeDuPanActif` rend `undefined` : on garde le solveur, comme avant.
  - Site public et estimateur : `opts.chiffrage === undefined`, donc `poseTenue` est faux (`panExistant.ts:22-23`), ce que confirme l'assertion du test (`lire(undefined)` → 27).
  - Calcul en cours : aucune branche nouvelle ; le dernier gagnant est mis à l'échelle (`zones.ts::liveActiveResult`).
  - Appelant jumeau `optimizer.ts:671` (note du nombre) : il dit désormais lui aussi la pose tenue, ce qui est cohérent avec le Total.
  - `majNoteChassis` (l. 725, 880) est appelé juste après `renderScene`, qui a vidé `layoutState` : rien ne change pour lui.
- **5a32a7d31 — ok.** `logger` est bien défini dans `nasa_power.py:37` et `pvgis_serie.py:69`. Un grep de `__name__`, `HTTP {`, `JSON invalide` et `(529)` dans
  `calepinage/services` ne trouve plus aucun motif de service distant technique (il ne reste que des « reçu : <type> » de validation, hors de la tâche).
  `test_calx155_appels_pvgis.py:610` construit lui-même l'ancien texte : il ne casse pas.
- **879a55663 (ACAL1813) — ok.** MapLibre pose et retire bien `maplibregl-show` : grep de `maplibre-gl-dev.mjs`, `classList.add('maplibregl-show')` puis `setTimeout(remove)`.
  La règle `:not(.maplibregl-show)` s'efface donc dès le geste. Le fondu de sortie reste celui de MapLibre (`transition: opacity 1s ease 1s`,
  feuille 6.4.1), car la règle ne touche pas `transition`. Le message apparaît donc comme avant une fois la feuille chargée.
  La limite « CSS chargé avant la carte » est tenue : `roofbuilder.css` est importé statiquement par `pages/ventes/ToitureDesign.jsx:103`, et toutes
  les routes de l'atelier passent par ce module (`module.config.jsx:59-61` `/calepinage/:id`, `router/index.jsx:691`). La feuille arrive
  avec le chunk, avant `import('@roofbuilder')` (`useAtelierBoot.js:365`).
- **5bbfbd092 (ACAL1982) — ok.** Le rail n'est horizontal que dans `@media (max-width: 639px)` (`56-coque-responsive.css` l. 151-439, rail l. 253).
  À 640-1279 px, il garde 68-72 px de large (l. 143, 452). Sur tablette, au bureau et sur un téléphone à l'horizontale (≥ 640 px), on ne passe donc jamais par
  `piecesDuTelephone`, ce que confirme le test « bureau ».
  Pan déjà cadré : les marges ne sont lues qu'aux appels de `cadrerDansZoneLibre` (entrée d'étape, boot, plein écran). Les dernières
  marges servent aussi à la fermeture et à la bulle du glissé (`cadrageToit.ts:168,177`), qui suivent donc la même zone libre (voulu).
  `#rp9-etat-vide` est bien masqué par `el.hidden` (`etatVide.ts`), ce qui rend le `:has(#rp9-etat-vide:not([hidden]))` fiable.

Compte : ok 4, partiel 2, non-fait 0, faux 0, régression 0.

## Non couvert
- Devis envoyé : je n'ai pas vérifié si la conception d'un lead peut changer après l'envoi (`devis_retenu.conception_du_calepinage`), ni ce qui en résulterait, au regard du point 1. ; Exécution réelle des tests Python R95 n° 2 et n° 5, et de `zones.test.ts` (R95 n° 1) ; aucun rendu vivant (WebKit 390 × 664).

## FACULTATIF
- B : `borneMarge` borne chaque marge à 60 %, mais pas leur somme ; `zoneLibre.ts:54` fait `Math.max(1, h - haut - bas)`. Une puce dépliée sur deux ou trois lignes plus la légende, sur un téléphone court, peuvent ne laisser que 1 px, et le toit est alors dézoomé à l'extrême.
- B : avant l’arrivée de la feuille MapLibre, un geste montre le voile 100 ms, sans fondu (la règle reprend dès le retrait de la classe). ; la règle `:has(#rp9-etat-vide…)` vaut aussi avec `data-avance='1'`, où la consigne est à 12 px : la pastille descend alors à 164 px sans besoin.
- B : un téléphone dont le rail est masqué (`[hidden]`) ne compte aucune pièce.
- A : `_taux_des_energies` relit les taux sur des énergies arrondies par an, d'où un écart possible de ±1e-4 avec un calcul frais. Avec `freeMode` sans panneau et `layoutState` présent, le pan rend `null`.

A REPRENDRE:
1. `backend/django_core/apps/calepinage/services/simulation.py:804` (empreinte_simulation) ou `services/electrique.py:1800` :
   une conception dont la consommation a changé doit PÉRIMER le résultat (hacher le document avec la consommation de la
   conception), et non renommer la version au-dessus des énergies de l'ancienne. À défaut, ne relire les taux que si la
   consommation simulée est encore celle de la conception courante. Ajouter un test qui passe par `resultat_calepinage`
   (ou `GET resultat/`) et qui rougit quand on retire l'appel.
2. `frontend/src/features/calepinage/production/LigneSurLaDuree.helpers.js::PHRASE_SANS_DEGRADATION` : faire trancher le libellé
   (une D-ACAL qui écarte « dans 25 ans ») ou reprendre le texte de la clause ACAL1634, et ne plus écrire « celle de la clause » tant que ce n'est pas le cas.
