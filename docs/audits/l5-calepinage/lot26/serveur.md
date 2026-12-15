# Lot 26 — paquet « serveur » (cinq tâches)

Branche : `cloud/lot26-serveur`, partie de `origin/lot25/pli-2`. Date : 15/12/2026.
Rien n'est coché, aucune PR, rien dans `main`, rien contre la production.
Aucun golden, aucun `contract_samples`, aucune liste d'exceptions, aucun plafond de requêtes modifié.

## Résumé

| Tâche | État trouvé | Ce qui a été fait | Commit |
|---|---|---|---|
| ACAL1959 | Correctif déjà en place ; le test ne discriminait pas la LID | Cas `lid` ajouté au test des neuf étapes + un test par la simulation réelle | `7128e549` |
| ACAL984 | Garde déjà en place pour les cinq clauses | Cas manquant ajouté : zone + champ au sol dans les trois documents | `6ce9b0a1` |
| ACAL2055 | Pas faite | Corrigée : la date vit une fois dans ventes, clé `cree_apres_le_niveau` | `9e4b8682` |
| ACAL2074 | Part serveur : le motif d'omission de l'étape est servi | Deux tests par la simulation réelle ; trois points restent ouverts (voir plus bas) | `e6832fd2` |
| ACAL2082 | Part serveur : le serveur dit déjà « périmée » et retire la P50 | Test API ajouté ; un constat à trancher (voir plus bas) | `0eec4814` |

## ACAL1959 — les neuf étapes lisent la fiche du module posé

- Trouvé : `services/etapes/__init__.py::fiche_du_module` existe et les neuf étapes l'appellent.
- La LID était déjà prouvée par un autre test (`ModulePoseTest.test_la_lid_du_module_pose_est_appliquee`) ; ce qui manquait, c'est son cas dans le test des neuf étapes.
- Mutant « relire `contexte.get('fiche_module')` » joué étape par étape : rouge pour bifacial, diodes, IAM, mismatch ombrage, MPPT, ohmique CC, onduleur, vieillissement ; **vert pour la LID** (le test ne la couvrait pas).
- Tests :
  - `apps.calepinage.tests.test_calx166_lid.ModulePoseToutesEtapesTest.test_chaque_etape_lit_la_fiche_du_module_pose` (cas `lid` ajouté : défaut PERC, posé TOPCon) ;
  - `apps.calepinage.tests.test_calx5_simulation.ModulePoseCascadeTest.test_la_lid_publiee_est_celle_du_module_pose` (neuf, par `simuler_calepinage` : la cascade publiée porte la LID du module posé).
- Rouge sous mutant LID : `AssertionError: 'p-type PERC' != 'N-type TOPCon'`.
- Les neuf modules de test cités par la tâche : tous verts (32, 27, 17, 40, 36, 22, 23, 33 et 14 tests).
- Non vérifié : le module `test_calx5_simulation` entier (resté sans sortie plus de 12 minutes sur cette machine, arrêté ; seule la classe ajoutée a tourné). Le calepinage 2039 n'a pas été rejoué en direct.

## ACAL984 — une conception, trois documents

- Trouvé : `test_cal171_planche.CroisementDesDocumentsTest` couvre les clauses (1) à (4), `test_acal_compte_surfaces_pose_partout.UneSurfaceNEstComptee1FoisTest` la clause (5) ; les tests passent par le rendu réel (`svg_de_planche`, `octets_dxf`, plan de câblage, `pans_du_document`).
- Mutants joués, tous rouges : côtés du module permutés (`planche portrait, module 1 : …`), rang d'échelle faussé (`1/47 imprimé, 1/44.3 dessiné`), polyligne TOITURE doublée (`DXF portrait : TOITURE en double`).
- Test ajouté : `apps.calepinage.tests.test_cal171_planche.CroisementDesDocumentsTest.test_zone_plus_champ_au_sol_les_documents_ne_dessinent_que_le_pose`.
- Limites : ce test ajouté n'a pas eu son propre mutant ; les contrôles d'échelle et de TOITURE ne portent pas sur le plan de câblage (il n'a ni barre d'échelle ni calque TOITURE dans le test existant).

## ACAL2055 — la date du niveau « pose réelle » servie par ventes

- Cause : `NIVEAU_POSE_REELLE_DECLARE_LE` et `_cree_apres_le_niveau` vivaient dans `calepinage/services/pret_a_envoyer.py`.
- Correctif : la constante est définie une fois dans `ventes/selectors_calepinage.py` ; `production_annoncee_du_devis` rend la clé additive `cree_apres_le_niveau` (strictement après le jour du niveau, faux sans date) ; `controle_un_seul_chiffre` la lit ; les deux noms sont retirés du module calepinage. Hors tests : −2 lignes nettes. Aucune requête ajoutée.
- Tests :
  - `apps.ventes.tests.test_selector_calepinage.SelectorCalepinageTest.test_acal2055_le_bloc_dit_si_le_devis_est_cree_apres_le_niveau` ;
  - `apps.calepinage.tests.test_pret_a_envoyer.PretAEnvoyerRouteTest.test_acal2055_un_seul_chiffre_selon_la_creation_du_devis_par_la_route` (HTTP, sans doublure).
- Rouge sous mutant « comparaison inversée » : `AssertionError: False is not True : 22` et `('info', '') != ('a_regler', 'Resynchroniser le devis')`.
- Modules entiers verts : `test_selector_calepinage` (12 tests), `test_pret_a_envoyer` (113 tests). `lint-imports` : 22 contrats tenus, 0 cassé.
- Non fait : le rouge « avant correctif » n'a pas été joué (la base n'existait pas encore) ; le mutant en tient lieu.

## ACAL2074 — étape `optimiseur` : part serveur seulement

- Servi et testé : le motif d'omission de l'étape sort dans `cascade.etapes` par la simulation réelle, avec le champ manquant (`FicheTechnique.opt_rendement_pct`).
  - `apps.calepinage.tests.test_acal_etape_optimiseur.ServiParLaSimulation.test_fiche_sans_rendement_servie_omise_avec_motif_et_champ`
  - `apps.calepinage.tests.test_acal_etape_optimiseur.ServiParLaSimulation.test_sans_optimiseur_servie_omise_avec_son_motif`
  - Rouge sous mutant « champ retiré » : `'Champ manquant : « FicheTechnique.opt_rendement_pct »' not found in …`.
- **Pas fait, à dire clairement :**
  1. **Aucune page publiée n'a été relue.** Les sites de référence (`www.pvsyst.com`, `support.tigoenergy.com`) sont hors du réseau autorisé de cette session. `data/plages_usuelles.json` est inchangé : aucune bande, aucune adresse « lue », aucune date de lecture n'a été écrite.
  2. **Le motif « sans bande » de l'étape n'est servi nulle part.** `cascade.plages` ne rend que `etapes`, `total` et un `motif_absence` global fait d'adresses ; le texte `sans_bande[].motif` de l'optimiseur n'est lu par aucun code. Le servir demande une clé de plus dans `cascade.plages`, dont la forme est figée par `test_calx141_contrat_cascade` et deux `contract_samples` : à trancher par l'orchestrateur.
  3. **L'écran** (`apps/web/src/scripts/roofPro11/optimizer.ts`) n'est pas dans ce paquet.
- Le test « aucun optimiseur » compare au texte d'exclusivité de la chaîne (`chaine_pertes.EXCLUSIVITES`), pas à `MOTIF_AUCUN_OPTIMISEUR` : c'est ce texte-là qui est servi. Il n'a pas eu de mutant propre.

## ACAL2082 — P50 du total « Toutes les zones » : part serveur seulement

- Trouvé : les deux écrans lisent `GET calepinages/<id>/resultat/`. Quand la pose a changé depuis la simulation, le serveur rend `simulation_perimee: true`, `production: null` et un `motif` : il ne sert jamais la P50 de l'ancienne pose. La garde restante est côté écran (hors de ce paquet).
- Test ajouté : `apps.calepinage.tests.test_acal_verdict_non_persiste.VerdictNonPersisteTest.test_acal2082_pose_modifiee_la_lecture_dit_perimee_sans_p50_et_n_ecrit_rien` (commits `0eec4814` puis correctif du test après relecture).
- Rouge sous mutant « `simulation_perimee` forcé à faux » : `AssertionError: False is not true`.
- **Ce que le test ne prouve PAS : « la lecture ne met rien en file ».** Une première version l'affirmait ; le premier relecteur a montré qu'elle restait verte avec un lancement de simulation ajouté dans la vue (la classe est un `TestCase` : les rappels `on_commit` ne s'exécutent pas ; et au niveau 15 la simulation du calepinage part sous le nom `ventes.relancer_conception`, celui que le test tolérait). L'affirmation a été retirée du test, de son nom et de ce rapport. Le message du commit `0eec4814` la porte encore : il est faux sur ce point.
- **Constat, vérifié par le relecteur :** cette lecture met une tâche en file. Chemin : `views/electrique.py::resultat` → `resultat_calepinage` → `suppositions.reference_de_longueur` → `devis_retenu._lire_conception` → `ventes/conception/service.py::_conception_ou_calcul` (l. 459-461) → `receivers.mettre_en_file(origine='remplissage')` → `ventes.relancer_conception`. Elle part quand le lead n'a aucune conception rangée. Le défaut existait avant cette branche. **Réponse de l'orchestrateur (15/12) : ce comportement reste tel quel** (porte de lecture voulue et dédupliquée côté ventes). Aucun test ne le garde ni ne l'interdit aujourd'hui.

## Machine et tests à base

- Postgres 16 local avec pgvector, Python 3.13.
- Les tests à base ont tourné sur une **base créée depuis les modèles** (migrations non rejouées, réglage jetable hors dépôt) : la base complète, par rejeu des 2 421 migrations, était encore en construction à l'écriture de ce rapport. Un écart né d'une migration de données ne serait donc pas vu ici.
- Hôtes refusés par le réseau de la session : PVGIS (`re.jrc.ec.europa.eu`), `www.pvsyst.com`, `support.tigoenergy.com`.
- Contrôle de style : `python -m flake8 --isolated --max-line-length=120` propre sur tous les fichiers touchés.

## Contrôles larges (base créée depuis les modèles)

- `test_calx310_plan_cablage` : 48 tests, OK. `test_acal_compte_surfaces_pose_partout` : 20, OK. `test_acal_etape_optimiseur` : 10, OK. `test_calx141_contrat_cascade` : 30, OK.
- `lint-imports` : 22 contrats tenus, 0 cassé. `scripts/check_api_shapes.py` : OK.
- `test_calx390_budgets_requetes` : 23 tests, **1 échec** — `LignesLuesUneFoisTest.test_q_la_page_de_liste_coute_autant_a_5_qu_a_25_lignes_concues` (`66 != 30`). Rejoué sur `origin/lot25/pli-2` sans aucun de mes commits : même échec, mêmes nombres. Il ne vient donc pas de ce paquet ; je ne sais pas s'il existe aussi sur une base migrée (la CI de la PR le dira). Aucun plafond n'a été touché.

## Relecture

- Premier relecteur neuf (opus) : **PAS PRÊTE**, un seul point bloquant — le test d'ACAL2082 affirmait « rien en file » sans le prouver. Corrigé (voir ACAL2082). Il a jugé ACAL1959, ACAL2055 et ACAL2074 tenues et prouvées par ses propres mutants, ACAL984 verte sans mutant de sa part.
- Ses remarques gardées, non corrigées : les phrases de `controle_un_seul_chiffre` portent « 21/11 » en dur (comme avant) : si la date bouge dans ventes, ces phrases seront fausses ; `cree.date()` donne le jour UTC (comportement d'avant, conservé).
- Second relecteur neuf : voir la dernière ligne de ce fichier.

Second relecteur neuf (opus), 15/12/2026 : **PRÊTE**, aucun constat bloquant. Il a rejoué 73 tests pointés (tous verts) et cinq mutants de son choix, tous rouges (fraîcheur de la simulation servie, comparaison de date dans ventes en `>=` puis en `<`, lecture de la clé inversée, LID lue sur le module par défaut) ; flake8 propre, `lint-imports` 22 contrats tenus. Non vérifié par lui : les modules entiers `test_pret_a_envoyer` et `test_calx5_simulation`, les mutants du rapport qu'il n'a pas rejoués, l'échec de plafond déjà présent sur la branche de départ, une base migrée. Remarque gardée : le test ajouté d'ACAL984 est une garde pour l'avenir (aucun document ne lit aujourd'hui les surfaces sans positions).
