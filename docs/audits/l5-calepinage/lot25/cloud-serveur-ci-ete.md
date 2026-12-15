# Lane ci-ete : ACAL1230 + D-CIQ-28

Aucune migration. Aucun golden, aucune liste d'exceptions, aucun contract_samples modifié (`git diff --stat` : 3 fichiers seulement).

Branche `cloud/ci-ete`, commit f79ea712c0a24d2e949f7328280508159ba814df, poussé.

## Statut : fait
- Pas déjà construit : `git log --all -S` ne renvoie que ACAL1227 (l'alerte « été non lu »), rien pour ACAL1230.
- La table commune `MOIS_ETE_FACTURE` (apps/ventes/horaire/base.py:16) et sa lectrice `serie_mad_mensuelle` (apps/ventes/horaire/conso.py:25) sont maintenant aussi lues par le C&I : `etude_ci._serie_hiver_ete`, appelée depuis `_consommation`, sur la feuille `facture_hiver_mad`. Aucune copie de la table.
- Appelant en production : apps/ventes/domain/etude_ci.py `etudier_ci` → `_consommation_retenue` → `_consommation`. Points d'entrée : apps/ventes/etude_ci_view.py:152 (aperçu) et apps/ventes/conception/etudes_lignes.py:311 (`etude_ci_calculee`, utilisé par `rafraichir_etude_ci_devis` et par la création).
- Le lead est lu par getattr dans `_couche_lead`, comme `_facture_hiver_lead` existant. crm/devis_selectors.py n'est pas touché (sinon le contrat CIQ1 bougerait).
- Case cochée sans montant : alerte `ete_suppose_egal_hiver`, champ_lead `facture_ete`. Texte : « Facture d'été supposée égale à celle d'hiver (« Été différent » coché sans montant) : renseignez « Facture été » sur la fiche. »
- Nouveaux devis seulement (mécanisme existant « l'étude rangée décide », comme dans inclinaison_etudes, sans nouveau niveau) : voir `ete_de_la_fiche_lu(devis)`.
  - Une étude rangée suit la règle D-CIQ-28 seulement si elle en porte la trace (`SOURCE_ETE_LUE` dans la source de l'hypothèse consommation, ou l'alerte de supposition).
  - Sans étude rangée, la règle s'applique sans devis ou sur un brouillon jamais envoyé.
  - Sinon c'est la règle d'avant, et ACAL1227 dit l'été non lu.

## Tests (modèle RAPIDE, base test_erp_ciete, --keepdb)
- Rouge d'abord : `python manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview.EteDeLaFicheDciq28 --keepdb --noinput` → « Ran 6 tests … FAILED (failures=3, errors=1) ». Le test (4) a ensuite été scindé en deux : 7 tests.
- Vert : `python manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview --keepdb --noinput --parallel 3` → « Ran 63 tests … OK ».
- Mutants (classe EteDeLaFicheDciq28, 7 tests), tous rouges :
  - table recopiée dans etude_ci → FAILED (failures=1), test parité ;
  - supposition tuée → FAILED (errors=1) ;
  - « rangée décide » tué (toujours lu) → FAILED (failures=2).
- Rejeu de 25 modules C&I et étude (grep des imports etude_ci / suppositions_ci, plus golden_devis_viewset, regles_calcul_rendu_origine) et de la garde calepinage.test_imports_croises_ventes → « Ran 894 tests in 268.636s FAILED (failures=1) ». Le seul échec est `CliquetDesImportsCroisesTest.test_aucune_hausse` (26 fichiers > plafond 25). Il est rejoué sur wt-base25 (2909ce1b8b) avec la même base : même échec (« Ran 5 tests … FAILED (failures=1) »). Il est préexistant : je n'ajoute aucun import de calepinage.
- `lint-imports` → « Contracts: 22 kept, 0 broken ». flake8 (E501 ignoré) rc=0, py_compile rc=0.
- Preuve inter-arbres, sans mock de build_quote_data : script /tmp/claude-0/s/407185961971/scratchpad/preuve_acal1230.py.
  - Phase 1 sur le code de wt-base25 : 4 devis C&I (été déclaré en brouillon, coché sans montant, été déclaré envoyé, non coché) sont rangés et leur `build_quote_data` est vidé dans un fichier.
  - Phase 2 sur la branche : rendu seul, rafraîchi, puis recalcul forcé → 128 clés, « écarts : aucun » pour les 4 cas ; étude rangée identique : True ; données nettoyées.
  - Sensibilité : avec le mutant « toujours lu », la phase 2 montre des écarts (economie_ci, alertes) sur 3 cas. La preuve détecte donc bien une régression.

## Non vérifié
- Le PDF lui-même n'a pas été rendu (seulement build_quote_data). Pas de PVGIS ici : la production est simulée par la table de Casablanca. Pas de suite complète ni de build frontend.

## Décisions manquantes
- Un brouillon dont l'étude a été rangée sous la nouvelle règle mais SANS été (lead hiver seul), puis dont le lead reçoit un été, garde l'hiver (l'étude rangée décide) et ACAL1227 le dit. Pour lever ce cas, il faudrait soit une marque sur chaque étude rangée (nouvelle clé : les goldens golden/conception/ci_*.json bougeraient), soit un nouveau niveau regles_calcul avec migration. Aucun des deux n'a été créé.
- Copies et révisions (V+1) : l'étude est purgée puis recalculée sur un nouveau brouillon, donc elle prend l'été. C'est un nouveau devis, comme pour toute autre évolution du moteur.
- Le test existant `test_acal1227_ete_different_alerte_nommant_facture_ete_sans_changer_un_chiffre` (aperçu lead seul) contredit D-CIQ-28 sur un nouvel aperçu. Il est remplacé par les cas fermés (`test_brouillon_range_avant_l_ete_garde_ses_chiffres`, `test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver`), qui gardent les mêmes assertions (message ACAL1227 exact, chiffres inchangés). Le test unitaire ACAL1227 est inchangé.
- Trailer de commit : le brief demande « Claude Fable 5.2 », mais le rappel système impose « Claude Opus 5.5 » + Claude-Session. J'ai suivi le rappel système.
