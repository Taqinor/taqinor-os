# Verdicts R95 — trace `ACAL/traces/2026-12-15/preuves-R95.md` (vérificateur, 15/12/2026)

Base : main 19b2535bc (merge PR #1662, `gh pr view 1662` : backend-tests 0-7, frontend-vitest 1-4, web-build-test,
e2e, ci-gate SUCCESS). Code lu via `git archive 19b2535bc | tar -x` (scratchpad). Plan : `git show
origin/lot25/documents:docs/plans/PLAN_AUDIT_CALEPINAGE.md`. Toutes les captures citées ont été ouvertes.
Abréviations : ER = `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx`,
PP = `frontend/src/features/calepinage/production/PanneauProduction.test.jsx`, BE = `backend/django_core/apps/calepinage/tests/`.

## Bloquant

- **ACAL1629 — NON COCHABLE (clause « refus météo du balayage »).** Le refus réel du balayage en météo
  pluriannuelle est `services/chaine_pertes.py::_refuser_irradiance_horizontale` → `MeteoIndecise(MOTIF_TMY_HORIZONTAL,
  champ='meteo.gi_w_m2')`, et `MeteoIndecise(ValueError)` n'est PAS une `SimulationRefusee` (absente de
  `simulation.py::REFUS_D_ENTREE`). Grep : aucun `except` dans simulation.py/balayage.py ne la convertit (seul
  `except Exception` = simulation.py:1350, abonné). Donc `tasks.py::balayer_calepinage` la prend dans `except Exception`
  → `_echec_inattendu` → MOTIF_ERREUR_INATTENDUE (« erreur inattendue »), jamais MOTIF_BALAYAGE_METEO.
  Le test `BE/test_acal_refus_simulation.py::test_acal1629_balayage_meteo_refusee_sans_cle_technique` injecte une
  `SimulationRefusee` (classe que la prod ne lève pas ici) ; `BE/test_calx153_tmy_vs_pluriannuel.py::MotifRefusBalayageTest`
  appelle `motif_refus_balayage` directement et saute la branche `except`. Aucun ne discrimine.
  Atteignabilité réelle non prouvée (ACAL1715 transpose la série TMY avant la chaîne) — d'où « non cochable » et non « faux ».
  Geste : dans `tasks.py::balayer_calepinage`, `except (SimulationRefusee, MeteoIndecise) as refus:` (import depuis
  `services.chaine_pertes`). Test à écrire (même fichier) : `test_acal1629_balayage_meteo_indecise_dit_la_fenetre` —
  `_echouer_balayage(cp.MeteoIndecise(cp.MOTIF_TMY_HORIZONTAL, champ='meteo.gi_w_m2'))` ⇒ motif publié ==
  `MOTIF_BALAYAGE_METEO`, aucune sous-chaîne `gi_w_m2`/`meteo.`. Le reste de la tâche est tenu :
  temps dépassé `test_acal1629_balayage_temps_depasse_dit_de_reduire_la_grille` (discrimine) ; avant-lancement VU
  (capture `e601_optimiser_meteo`) + `PanneauOptimiser.test.jsx` « ACAL1629 — une phrase d'avant-lancement… ».

## Verdicts par tâche

| Tâche | Verdict | Preuve |
|---|---|---|
| 1629 | **non cochable** | voir Bloquant. |
| 1631 | avec test nommé | Tuile VUE : `g601_resultats` « 53 % », `g561_resultats` « — » + « Aucune courbe horaire… » ; « Consommation non tracée : … » VU (561). Barres/points de consommation tracés quand servis : NON visibles en capture (conso ≈ 376 kWh/mois sous le repère 1 000, masquée par le pied collant ; `g601_26etapes_plein` : graphe étiré, vide à l'écran). Tests : ER::« même structure, mêmes mots, même ordre que Resultats.dc.html » (l.272 : 12 paires × 2 enfants barre+point, légende « kWh consommés »), ER::« ACAL1631 — « Mois par mois » sans consommation servie… », ER::« tuile sans valeur servie… (ACAL1631…) », ER::« ACAL1631 — consommation absente sans motif servi… » ; graphe qui remplit : PP::« la carte est une colonne flex, le graphe y grandit (flex-grow 1)… ». |
| 1634 | avec test nommé (réserve de libellé) | Moitié « sans dégradation » VUE (`g601_resultats` : « La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS… » + « Voir la fiche du module »). Moitié « avec dégradation » : PP::« ACAL1634 — sans dégradation : le motif servi suit « Année basse » avec le lien… » (l.1586, cas dégradé « Dans 25 ans » dans le même bloc) et PP::« ACAL1634 (revue) — le pied… ». Réserve : l'écran ne dit jamais les mots « production dans 25 ans » du « fini quand » ; il dit le motif servi, et deux libellés coexistent (601 « tableau pluriannuel OMIS », 677 « années suivantes ne sont pas projetées »). À trancher par le décideur. |
| 1638 | avec test nommé | Live : 677 n'a qu'un écart NON calculé (« Écart au devis non calculé… »), le cas « annonce » est inatteignable. ER::« devis lié ⇒ la ligne dit ce que le devis imprime et l'écart avec l'étude technique » (l.1739) + ER::« sans devis lié, ou écart non servi ⇒ aucune ligne… » (l.1748). |
| 1646 | avec test nommé | Aucune charge ignorée sur la pile (`e488_production`). PP::« ACAL1646 — une charge ignorée par le serveur est nommée en mots… » (l.995), PP::« ACAL1646 — toutes les charges ignorées… » (l.1014) ; texte serveur `services/courbe_charge.py:835` identique au fixture. |
| 1650 | avec test nommé | Non joué. ER::« ACAL1650 — guidé : la pastille Résultats du rail compte les manquants… » (l.912 : 409 météo ⇒ « 2 à régler », 2 lignes du refus en tête) + `atelier/Rail.test.jsx` l.982. |
| 1652 | avec test nommé | Trace FAUSSE : `g601_26etapes(_plein)` ne montre ni la liste des 26 étapes ni « Plage de tension de l'onduleur » (6 postes groupés seulement). `production/DiagrammePertes.test.jsx`::« l'étape « mppt » se lit « Plage de tension de l'onduleur »… » (l.552), ER::« ACAL1652 — deux étapes qui demandent le même champ : UNE ligne qui nomme les deux… » (l.664). |
| 1657 | avec test nommé | Live (601) : 4 composantes nommées dans le pied — clause « autres composantes nommées » VUE. Clause « météo seule » : PP::« ACAL1657 — « Année basse » nomme ce qu'elle compte… » (l.1485), PP::« ACAL1657 — le pied de l'étape Résultats dit la même chose » (l.1508). |
| 1914 | avec test nommé | Live : carte Panneaux 17 971 (601) / 8 856 (677) = P50 servi (résultat complet). Incomplet : `EtapePanneaux.test.jsx`::« puce : résultat publié INCOMPLET → … la simulation est CITÉE à côté (ACAL1914)… » (l.1325), « … AVEC panneaux non raccordés servis… » (l.1340), « résultat périmé ou complet → aucune phrase… » (l.1352). Estimation sans non-raccordés : `apps/web/src/scripts/roofPro11/optimizer.test.ts`::« ACAL1914 — l'estimation ne compte que les panneaux raccordés… » (l.1506 : 10/8 raccordés ⇒ ×8/10, <tous ; CI `web-build-test` SUCCESS). |
| 1932 | avec test nommé | Aucun hors réseau sur la pile. `BE/test_calx191_hors_reseau.py::test_acal1932_demarrage_sous_la_veille_dit_pourquoi_le_groupe_ne_tourne_pas` (dispatch réel, 0 h, cause cite 20 % et 30 %) + `atelier/PanneauBatterie.test.jsx`::« ACAL1932 — seuils veille 30 % / démarrage 20 % : « 0 h » s'accompagne de la cause servie… » (l.700) et l.716 (groupe qui a tourné : aucune cause). |
| 1933 | avec test nommé | Live 482 : « sans la perte par faible éclairement, que PVGIS compte », plus d'« égales » (mécanisme générique VU). Cas chaleur : `BE/test_calx195_validation.py::test_la_chaleur_omise_n_est_pas_a_pertes_egales` (l.513) + ER::« omises_vs_pvgis servie : « sans la chaleur des panneaux, que PVGIS compte »… » (l.2019). |
| 1934 | avec test nommé | Non joué. ER::« ACAL1934 — un réglage rempli mais illisible dit sa cause servie, et « Démarrage rapide » ne le compte pas comme vide » (l.707, échantillon contrat) + `BE/test_acal_completude_simulation.py` l.314 (thermique réelle). Libellé « Plein sud » au lieu de « south » : traduction acceptée. |
| 1939 | avec test nommé | Non joué. ER::« ACAL1939 — « Voir les étapes » défile jusqu'au détail APRÈS son montage… » (l.600 : `scrollIntoView({block:'start'})` seulement une fois la zone montée). jsdom ne prouve pas la visibilité à 1440 × 900. |
| 1940 | avec test nommé | Live 646 sans modules : « Posez des panneaux », pas de ligne onduleur (cas inatteignable). ER::« ACAL1940 — sans onduleur désigné : « Aucun onduleur désigné » et « Désigner » vers l'Électrique… » (l.625) ; message de prod `services/electrique.py:1113` « onduleur non désigné — … » = regex de `ResultatIncomplet.jsx::sansOnduleurDesigne`. |
| 1959 | avec test nommé (LID seul) | Code : `services/etapes/__init__.py::fiche_du_module` (pose puis défaut), appelée par les 9 étapes ; grep `get('fiche_module')` résiduel vide. Seule LID discrimine : `BE/test_calx166_lid.py::ModulePoseTest::test_la_lid_du_module_pose_est_appliquee` + `test_un_seul_module_le_defaut_est_inchange`. Les 8 autres étapes reposent sur la lecture du code. |

Compte : 0 sans réserve, 14 avec test nommé, 1 non cochable (1629).

## Erreurs de la trace
- 1652 « VU » sur `g601_26etapes` : faux, la capture ne montre ni les 26 étapes ni la MPPT.
- 1631 « graphe coupé » : exact ; la consommation n'est visible dans aucune capture.
- 601 : le rail dit « 1 à régler » (Résultats) quand la liste Expert compte 6 lignes, hors du cas « refus 409 » de 1650.

## Non couvert
- Atteignabilité réelle du refus `MeteoIndecise` en balayage (pas de pile lancée).
- Jumeau serveur de 1657 (`data/explications.json:956` « neuf années sur dix », rapport PDF) : non comparé.
- Mise en page réelle à 1440 × 900 pour 1939 et 1631.
- Questions ouvertes (a) 53/55 % et (b) TOTAL 27 × 710 W : hors de ces tâches.

## OPTIONNEL
- 1959 : un test paramétré sur les 8 autres étapes (fiche pose ≠ défaut ⇒ valeur de la pose) fermerait le doute.
- 1940 : le test ne vérifie que `onglet=` dans le href, pas la valeur « electrique ».
- 1631 : un test qui affirme `.cal-res-point` absent ET présent selon `consommation_kwh` serait plus lisible que le compte d'enfants.
