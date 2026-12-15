# Lot 25 : contre-vérification des 38 verdicts « test nommé » (15/12/2026)

Source : `docs/audits/l5-calepinage/lot25/contre-verif-38.md` (révision 19b2535bc, relecteurs neufs, mutants exécutés quand vitest ou Python sans base suffisait).
25 CONFIRMÉ, 13 REJETÉ. Ci-dessous les tâches CONFIRMÉES cochées par cet enregistrement, avec leur test nommé. Les mutants serveur à base de données n'ont pas été exécutés (le relecteur l'écrit) ; le vert se lira sur la CI.

- ACAL1434 : frontend/src/features/calepinage/reglages/ReglagesGabaritsObstacle.test.jsx::refus 400 : le motif se pose sous « Source » avec aria-invalid ; frontend/src/api/calepinageApi.golden.test.mjs::SPL291 ; frontend/src/api/iaApi.tampon.test.js.
- ACAL1259 : frontend/src/pages/ventes/generator/PanneauAgricole.test.jsx::production au débit déclaré ⇒ « estimation · débit déclaré par vous » ; backend/django_core/apps/ventes/tests/test_agr121_etude_pompage_preview.py::PompeExistanteSansKwPlaqueTests::test_acal1259_debit_declare_production_sur_le_kw_derive_des_cv.
- ACAL731 : backend/django_core/apps/calepinage/tests/test_calx109_modules_disponibles.py::UneEntreeEstUneEntreeDuDocumentTest::test_sous_chaines_servies_et_null_sans_le_champ ; test_acal_acces_module_document.py::AccesParBandeTest.
- ACAL774 : frontend/src/features/calepinage/production/PanneauProduction.test.jsx::ACAL774 — sans cible servie, « aucun module » ouvre l'onglet Matériel électrique.
- ACAL981 : apps/web/src/scripts/roofPro11/panStats.test.ts::ACAL981 — libellé du bâtiment et motif du contour ; zones.test.ts::ACAL981 buildingLabel.
- ACAL1430 : apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1430 — après découpe en 2 pans : même nom partout.
- ACAL1947 : apps/web/src/scripts/roofPro11/shadingUi.test.ts::ACAL1947 — pan « Zone 1 » (id z1), module z1#1 en chaîne 2.
- ACAL569 : backend/django_core/apps/calepinage/tests/test_calx359_bom_fixation.py::GrandeursDuDocumentTest::test_regle_rangees_paysage_ne_compte_que_le_paysage.
- ACAL636 : backend/django_core/apps/calepinage/tests/test_calx225_troncons_sections.py::FacteurDeRegroupementTest::test_le_reglage_sourcé_fait_choisir_plus_gros_et_le_dit ; test_calx69_registre_servi.py::ContratRegistreTest::test_le_contrat_egale_ce_que_sert_le_selecteur.
- ACAL701 : backend/django_core/apps/calepinage/tests/test_plages_usuelles_donnees.py::PlagesUsuellesDonneesTest::test_chaque_bande_est_sourcee_et_bornee.
- ACAL704 : backend/django_core/apps/calepinage/tests/test_acal_annee_moyenne.py::AnneeMoyenneTest::test_garde_fou_rendement_specifique.
- ACAL724 : backend/django_core/apps/calepinage/tests/test_calx168_mismatch_ombrage.py::ModulesEquipes::test_chaine_mi_equipee_garde_une_perte_entre_les_deux.
- ACAL1173 : backend/django_core/apps/ventes/tests/test_acal_drapeau_moteur_calepinage.py::CommandeDryRun::test_acal1173_calepinages_dessin_vs_moteur_sans_ecrire.
- ACAL1194 : backend/django_core/apps/calepinage/tests/test_acal_compte_surfaces_pose_partout.py::CommandeAzimutSurfacesTest::test_dry_run_liste_sans_ecrire.
- ACAL1249 : backend/django_core/apps/calepinage/tests/test_acal_generer_devis_portes.py::SurfacesCocheesSansBaseTest::test_selection_ancienne_avec_pan_existant_a_jour.
- ACAL1636 : backend/django_core/apps/calepinage/tests/test_calx298_section_site.py::ModelesEmployesTest::test_acal1636_pvgis_nomme_la_transposition.
- ACAL1649 : backend/django_core/apps/calepinage/tests/test_acal_refus_simulation.py::ManquantsDeSimulationTest::test_acal1649_le_refus_meteo_se_dit_sans_cle_brute.
- ACAL1716 : backend/django_core/apps/calepinage/tests/test_calx297_rapport_etude.py::MiseEnPageTest::test_aucune_section_n_est_imprimee_vide ; ::AucunJargonDansLeRapportTest::test_acal1656_aucun_code_interne_sur_le_resultat_reel.
- ACAL1722 : backend/django_core/apps/calepinage/tests/test_calx359_bom_fixation.py::FixationParPanTest::test_composant_d_egout_l_encart_nomme_la_quantite_du_projet_ou_la_saisie.
- ACAL1751 : backend/django_core/apps/calepinage/tests/test_acal_archivage_actif.py::ExemplesDeBibliothequeTest::test_acal1751_production_sans_confirmation_refuse_puis_ecrit_avec.
- ACAL1960 : backend/django_core/apps/calepinage/tests/test_calx172_ecretage.py::ProprieteMonotoneTest::test_acal1960_heures_ecretees_publiees_par_an ; test_calx191_hors_reseau.py::ContenuPublieTest::test_acal1960_les_heures_sont_comptees_par_an.
- ACAL1963 : backend/django_core/apps/calepinage/tests/test_moteur_async.py::TacheDeFondTest::test_cache_vide_echec_au_troisieme_passage.
- ACAL2056 : backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::UnSeulChiffreTest::test_acal2056_devis_signe_info_sans_geste_non_signe_garde_le_geste ; backend/django_core/apps/ventes/tests/test_selector_calepinage.py::SelectorCalepinageTest::test_acal2056_production_annoncee_dit_si_le_devis_est_signe.

Déjà cochées avant : ACAL1207, ACAL1665.
Rejetées (restent ouvertes) : ACAL967, 1245, 993, 1306, 1340, 508, 1641, 1966, 1196, 1237, 1639, 1672, 1744.
