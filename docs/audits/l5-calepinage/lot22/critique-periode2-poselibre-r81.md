# Critique lot22 : plis reprise-periode2, reprise-pose-libre, defauts-r81

Vérificateur en lecture seule, worktree `suspicious-pasteur-9b857a`, branche `dev-lot22`, le 06/12/2026.
Chaque verdict a été lu dans le vrai code : le diff et ses appelants.

## Ce qui a tourné

- `cd frontend && npx vitest run src/features/calepinage/commun/PretAEnvoyer.test.jsx src/features/calepinage/atelier/Rail.test.jsx src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx src/features/calepinage/production/BandeauProvenanceProduction.test.jsx`
  - Résultat : `Test Files 4 passed (4)`, `Tests 322 passed (322)`.
- `PYTHONIOENCODING=utf-8 python scripts/check_api_shapes.py`
  - Résultat : `exit=1`, avec 5 alertes, toutes dans `frontend/src/features/calepinage/electrique/VerdictElectrique.test.jsx:1114`. Le mock de `/calepinage/moteur/resultat/` porte des champs `id` et `libelle` que le serveur ne renvoie pas.
  - `git blame -L 1105,1116` attribue ces lignes à 13282cc30 et d5bf904db. Ces deux commits sont hors des 9 commits critiqués ici, et aucun des 9 ne touche ce fichier (`git show --stat ac26a43bc cb2d70d30 9c9deb04c`).
  - La garde est donc ROUGE sur la branche, mais pas à cause de ces plis. Le correctif est à faire là où ce mock a été écrit.

## Ce qui n'a PAS tourné

- Les tests Django : `python -c "import django"` donne ModuleNotFoundError. Les tests suivants ont été lus, pas exécutés :
  - `test_acal_annee_moyenne.py::PeriodePartielleTest::test_mode_annee_type_avec_fichier_court_une_seule_decision`
  - `test_calx5_simulation.py::SimulationAutomatiqueTest::test_un_resultat_range_comme_une_annee_sur_fichier_court_est_relance`
  - `test_pret_a_envoyer.py::test_filtre_par_etape_couvre_le_rangement_de_l_ecran`
- Les tests apps/web : il n'y a pas de `node_modules` (`apps/web/node_modules/.bin/vitest` manque).

## Verdicts par commit

### A. Pli reprise-periode2

**a9cf1d2a3 : ok.** `periode_meteo._serie_deposee` traite toute série au `service` `'fichier'` comme une série déposée, quel que soit le mode.

- Le code confirme le message du commit :
  - `services/simulation.py::_fournisseur_meteo` simule le fichier déposé dans les deux modes (`elif fichier is not None: reponse = fichier`) avant de regarder la branche `tmy`.
  - `services/transposition.py::transposer_serie_horizontale` garde le `service` de la série reçue.
- Ce qui ne change pas :
  - PVGIS TMY porte `service 'tmy'`, il n'est donc pas touché.
  - Une série de 12 mois n'est pas touchée non plus : `_periode` renvoie None.
- La chaîne et le lecteur décident sur le même mensuel, donc pas de désaccord possible entre eux :
  - la chaîne : `services/chaine_pertes.py` l.1413, `periode_de_la_serie(...)` ;
  - le lecteur : `periode_partielle`.
- Aucun lecteur de P50 ne dépend de `meteo.mode`. Contrôle fait par grep sur tmy dans `selectors_devis`, `electrique`, `planche` et `assistant` : ils ne s'en servent que pour les températures.
- `selectors_devis.py::contrat_depuis_servi` sert `perime` avec le message de période et `kwc_simule`. Aucun P50 n'est servi, aucun zéro n'est inventé.

**2800d7100 : ok.** `simulation_auto.py::_lancer` consulte `empreinte_deja_calculee` (même empreinte ET `motif_range_comme_annuel` vide) avant de choisir sa voie.

- Voie de niveau 14 : un ancien résultat « rangé comme annuel » est relancé.
- Voie de niveau 15 (`par_le_moteur`) : `layout.py::_emettre_pose_enregistree` part sans aucun court-circuit sur l'empreinte. Le chemin va ensuite :
  - à `ventes/conception/receivers.py::mettre_en_file`, qui dédoublonne seulement par marqueur de cache ;
  - puis au moteur, puis à `porte_calepinage.productible_de_la_pose`, qui simule quand le résultat est `perime` avec `kwc_simule` None ;
  - puis à `simuler_calepinage`, qui reprend la même garde.
- Pas de boucle : une fois recalculé, le résultat porte `portee periode_partielle` et un motif vide.

### B. Pli reprise-pose-libre (apps/web)

**b4dc8afb1 : ok.** `layoutEditor.ts::poseLibreAuPanActif` est appelé dans `loadArea`, `recalc`, `clearEditorState`, `occupiedCenters`, `reenterCustomLayout`, `hydrateLayout` et `enterFreeMode`. `applyWorkshopSnapshot` repose `panPoseLibre`. Pas de faute de correction trouvée. Une réserve d'annulation est notée en FACULTATIF 2.

**a04bbf188 : ok.** `freeMode.ts::figee` ne fige plus l'inclinaison d'une pose affleurante.

- `phraseToitPoseLibre` dit en clair ce qui change : l'orientation et l'inclinaison avant et après. Le texte n'a ni code ni nom technique.
- `flush` est déjà un champ sérialisé (`prefill.ts` l.221). Le commit n'ajoute aucune clé nouvelle au document.
- Le commit n'a pas de test d'intégration, ce que la lane dit elle-même.

**65710c798 : ok.** `moduleSelect.ts::moduleEffectifDuPan` est utilisé par `layoutEditor`, `optimizer.moduleDuPanActif`, `zones.kwcDeLaPose` et `zones.moduleDuPan`. Quand un module n'a pas de cotes, `panStats.ts` l.100 retombe sur `PANEL_FOOTPRINT_M2`, ce qui donne le même chiffre qu'avant.

**825280617 : ok.** « Aucun module » ne s'affiche plus que si la recommandation ET la pose dessinée valent toutes deux 0 (`recompute`, `poseDessinee`). Une réserve d'état périmé est notée en FACULTATIF 3.

### C. Pli defauts-r81 (frontend)

**ac26a43bc : ok.**

- `RailGuide.jsx` ajoute un état `neutre` avec `aria-busy` : pendant la première lecture, rien n'affiche « à régler ».
- `lecturePretAEnvoyer.js` écarte une lecture partie avant une écriture plus récente.
- Les tests adaptés passent : `Rail.test.jsx` et `EtapeResultats.test.jsx` sont dans le lot vitest ci-dessus, 4 fichiers sur 4 au vert.

**cb2d70d30 : ok, avec un écart connu (constat 1).** `ETAPE_DU_CODE` range `ombrage_chiffre`, `kwh_declare` et `hypotheses_conso` sous `resultats`.

- Le serveur sert bien ces trois points en `?etape=resultats` : `views/pret_a_envoyer.py::PRODUCTEURS_PAR_ETAPE['resultats']` contient `controles_de_porte` (qui produit `kwh_declare`, `services/pret_a_envoyer.py` l.230-257) et `controles_du_resultat` (qui produit `ombrage_chiffre` et `hypotheses_conso`, l.807-816).
- Aucun point ne disparaît de l'étape où l'écran le range maintenant. Les comptes du rail et de la liste filtrée concordent.

**9c9deb04c : ok.** `MENTION_ATELIER` devient « Estimation rapide de l'atelier ». Le grep de « avant la simulation » hors goldens ne trouve plus que des commentaires et les nouvelles assertions négatives : aucun test ne garde l'ancien texte. Les goldens `toitureDesign.*.html` sont exclus, une autre lane s'en charge.

## Constats

1. **Écart de contrat, connu et nommé, qui ne bloque pas.** Commit cb2d70d30.
   - Ce qui est faux : `backend/django_core/apps/calepinage/contract_samples/calepinage_pret_a_envoyer.json` (`etape_du_code`, l.43, 45, 46) range encore les trois codes sous `"panneaux"`.
   - Ce que fait l'écran : il les range sous `resultats`.
   - Pourquoi le CI ne rougit pas :
     - `frontend/src/features/calepinage/commun/PretAEnvoyer.test.jsx` l.459-468 (`RANGES_PAR_LE_SERVEUR_EN_RESULTATS`) nomme l'écart.
     - `test_pret_a_envoyer.py::test_filtre_par_etape_couvre_le_rangement_de_l_ecran` (l.1621-1643) vérifie seulement que `attendus <= rendus`, et `PRODUCTEURS_PAR_ETAPE['panneaux']` contient aussi ces producteurs.
   - Effet : aucun chiffre servi n'est faux. Seul le contrat ne décrit plus l'écran.
   - Correction proposée : mettre ces trois clés à `"resultats"` dans le sample (lane serveur). Le test backend reste vrai, puisque `PRODUCTEURS_PAR_ETAPE['resultats']` les produit.
   - Lu avec `sed -n 1615,1665p .../test_pret_a_envoyer.py`, `sed -n 20,90p .../views/pret_a_envoyer.py` et `grep -n "ombrage_chiffre\|kwh_declare\|hypotheses_conso" .../services/pret_a_envoyer.py`.
   - Ne demande pas de reprendre le commit.

2. **Garde check_api_shapes rouge sur la branche, hors de ces plis.** Le détail est dans « Ce qui a tourné ». Ce n'est imputable à aucun des 9 commits.

## FACULTATIF

1. `periode_meteo.periode_de_la_serie(meteo, mode, mensuel)` fait `del mode`. Le paramètre ne sert plus et induit en erreur. Le docstring de `periode_servie` (« None … une année type ») est désormais imprécis.
2. b4dc8afb1 : les photos d'annulation (`layoutHistory.ts::photoAtelierDepuisCtx`, l.167-171) portent `freeState` et `activeAreaId`, mais pas `freeMode`.
   - Séquence : pan A en placement libre, puis « Voir » sur le pan B (qui remet `freeMode` à false), puis Ctrl+Z.
   - Résultat probable : l'état libre de A revient alors que `freeActive()` reste faux.
   - Non reproduit, faute de `node_modules` dans apps/web. L'annulation à travers un changement de pan était déjà incohérente avant ce commit.
3. 825280617 : `layoutPlan` et `layoutOptimalCount` ne sont remis à zéro que dans `clearEditorState` et `loadArea`.
   - Si `optimizer.liveResolveFlat` sort tôt (`refusPanExistant` / `poseTenue`), ou si la scène n'est plus montée, `poseDessinee` peut lire un compte périmé et masquer « Aucun module ».
   - Pas prouvé.
4. a04bbf188 : aucun test d'intégration ne vérifie que `setRoofType` ajoute la phrase au statut.

A REPRENDRE: AUCUN
