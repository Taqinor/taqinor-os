# Relecture adverse — lot25/defauts-r95
Tête relue : 5a32a7d31b · base : origin/dev-lot25 2909ce1b8b (base de fusion unique 0354654e05, `git merge-tree` sans conflit) · 15/12/2026
Tâches visées : R95 n° 1, 2, 3, 5 (numérotation des commits ; correspondance lue dans `ACAL/traces/2026-12-15/preuves-R95.md` :
n° 1 = question (b) Total 27 × 710 W, n° 2 = question (a) « Pourquoi ce chiffre ? », n° 3 = ACAL1634 deux phrases, n° 5 = « TimeoutError » NASA POWER).
Aucun golden, aucune liste d'exceptions, aucun `contract_samples` touché (`git diff --stat`).
## Exécuté
- Python sans base (venv, `erp_agentique.settings.dev`) : CalepinageDeLeadTest + NasaPowerComparaisonTest + test_pvgis_serie : 34 tests OK.
- Mutant n° 5 NASA (remettre `type(erreur).__name__`) : ROUGE (3 sous-cas). Mutant n° 5 PVGIS (« surchargé (529) ») : ROUGE.
- Mutant n° 2 helper (`relire_les_taux_a_la_conception` sans `bloc.update`) : ROUGE.
- Mutant n° 2 câblage (supprimer l'appel dans `electrique.py::resultat_calepinage`) : test_conso_couv_auto 27 tests RESTÉ VERT.
- frontend : `vitest run PanneauProduction.test.jsx` 116/116 ; eslint des 4 fichiers : propre.
- Mutant n° 3 (`phraseDuMotifDuree` rend le motif rangé) : ROUGE (4 tests).
- apps/web : `vitest run zones.test.ts optimizer.test.ts` 280/280 ; `tsc -p tsconfig.check.json` rc 0 (apps/web n'a pas de config eslint).
- Mutant n° 1 (`poseDessineeDuPanActif` rend `undefined` hors disposition) : ROUGE (test R95 n° 1).
- Lecture du chemin de production : n° 1 `zones.ts::renderAreasPanel` → `liveActiveResult` → `poseDessineeDuPanActif`, et le tableau du site
  (`computePanStats`/`computeSiteStats`) passe par le même `liveActive` : fermé. n° 2 `resultat_calepinage` sert une copie (`deepcopy` dans
  `_simulation_servie`), lu par les vues, `selectors.py` et le rapport : fermé (même règle `_taux_publies` que le calcul, même source de kWc).
- Sortie réelle du client NASA quand un paramètre manque (script) : « … ne porte pas les cinq paramètres demandés (ALLSKY_SFC_SW_DWN, … T2M, WS10M) … ».
## Bloquant
- B1 (jumeau oublié, n° 3) — `services/rapport/production.py::_table_pluriannuelle` imprime le motif RANGÉ tel quel
  (`escape(motif_lisible(motif))`, `motif_lisible` ne réécrit que les clés techniques) : le PDF du 601 dit encore « le tableau pluriannuel est OMIS »,
  celui du 677 « les années suivantes ne sont pas projetées ». Les deux écrans disent maintenant une troisième phrase, l'atelier ERP une quatrième
  (`affichageErp.ts::SANS_DEGRADATION` « Dans la durée : non estimée — … »). Le défaut R95 n° 3 (« deux libellés pour un même cas ») reste vrai dès qu'on
  ouvre le PDF. Correction simple : ramener le motif à une phrase au service (serveur), pas seulement dans deux composants React.
- B2 (conformité au texte, n° 3) — le commit et le test se disent « celle de la clause ACAL1634 ». Faux : la clause demande
  « production dans 25 ans : la fiche du module ne porte pas sa dégradation » ; la branche affiche « Production sur la durée : la fiche du module ne porte
  pas sa dégradation. » (`LigneSurLaDuree.helpers.js::PHRASE_SANS_DEGRADATION`). La raison (aucun horizon lu, ne pas inventer 25 ans) est défendable, mais
  verdicts-R95 l'avait déjà laissé « à trancher par le décideur » : aucune décision dans `decisions.yml` (grep 1634 / « 25 ans » vide). ACAL1634 ne peut
  pas être cochée sur ce texte tant que la clause n'est pas amendée ou la phrase tranchée.
## Facultatif
- n° 2 : aucun test ne passe par `resultat_calepinage` (mutant du câblage resté vert sans base) ; un test avec base sur un calepinage de lead le fermerait.
- n° 5 : même motif, même écran, deux restes techniques préexistants : `nasa_power.py` (liste des clés `ALLSKY_SFC_SW_DWN…`, sortie ci-dessus) et
  `comparaison_horizontale` « Entrée illisible : {refus} » (texte brut d'une `ValueError`). Hors constat R95 (qui visait « TimeoutError »), mais D-ACAL-228.
- n° 1 : le docstring de `optimizer.ts::poseDessineeDuPanActif` dit encore « `undefined` hors disposition ».
- n° 2 : `taux_de_la_conception` (lecture de la conception du lead) est désormais appelée à chaque GET du résultat.
## Non vérifié
- Aucun rendu navigateur (601 rouvert hors disposition, Total 16) ; tests Django avec base non exécutés (pas de Postgres).
- R95 n° 4 et le bloquant ACAL1629 (`MeteoIndecise` en balayage) ne sont pas dans cette branche.
A REPRENDRE:
- B1 PDF du rapport : motif « sans dégradation » encore en deux phrases (et différent de l'écran).
- B2 phrase de ACAL1634 différente de la clause, présentée comme « celle de la clause » : faire trancher ou amender le texte.
