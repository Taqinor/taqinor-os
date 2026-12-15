# Contre-vérification des verdicts cloud (lot 25), 2026-12-15

Sources : `origin/cloud/verdicts-<zone>:docs/audits/l5-calepinage/lot25/verdicts-cloud-<zone>.md` (ecrans-a, outil-toit, serveur, mixte-a, mixte-b). Textes : `origin/lot25/documents-2:docs/plans/PLAN_AUDIT_*.md`. Tests lus à `19b2535bc` (merge de la PR 1662). CI : run 49578257151, tous les jobs verts : backend-tests-shard 0-7, frontend-vitest-shard 1-4, frontend-static (node:test), web-build-test, e2e-shard 1-2. Seul `backend-testdb` est sauté.

Preuve de passage en CI :
- backend : nom du test présent dans le log `-v 2` des 8 shards. Le log a 50 995 noms. `--exclude-tag=pdf --exclude-tag=slow` : aucun test cité n'est tagué.
- vitest : 1 125 fichiers, 0 sauté (3511 + 3219 + 3153 + 3069 passés).
- node:test : 4 584 tests, 3 sautés, tous des budgets `dist/`.
- apps/web : 362 fichiers, 0 sauté.
- e2e : `calepinage-parcours.spec.js:695 › ACAL987` coché ✓ dans le shard 1.

Règle appliquée : seules sont cochables les tâches dont le verdict GLOBAL est « TEST NOMMÉ » seul. Une réserve écrite dans le détail par la session elle-même (test manquant, écran) exclut la tâche.

## 1. Tâches cochables (65), avec le test qui les porte

Légende : **CV-ok** = contre-vérifié ici (texte complet relu, test lu à 19b2535bc, passage en CI constaté) ; **nuage** = verdict du nuage non contre-vérifié ici.

### ecrans-a (13)
- ACAL893 — frontend/src/features/calepinage/PanneauAllees.portee.test.jsx::l'atelier n'écrit plus le défaut : aucun bouton, aucun champ société, un lien vers Réglages › Allées — CV-ok
- ACAL967 — frontend/src/pages/ventes/ToitureDesignCibleAvec.test.mjs::ACAL967 — phraseCalepinageCharge… — nuage
- ACAL1232 — frontend/src/features/crm/workspace/DevisTab.test.jsx::QJR534 … > T4-V2-024 — « Réviser » : état en cours dit, puis la fiche du lead relue — CV-ok
- ACAL1243 — frontend/src/features/crm/workspace/DevisTab.copieRefusee.test.jsx::ACAL1243 — presse-papier refusé après l'envoi… — CV-ok
- ACAL1245 — frontend/src/components/AssigneePicker.test.jsx::ACAL1245 — liste vide + nomServi… — nuage
- ACAL1256 — frontend/src/pages/ventes/generator/PanneauAgricole.test.jsx::bandeau pompes sans prix (ACAL1256) ; frontend/src/features/ventes/etudePompagePreview.test.mjs::T4-U3-004 (node:test, `ok 1295` dans frontend-static) — CV-ok
- ACAL1424 — frontend/src/features/calepinage/atelier/Approbation.test.jsx::un refus SANS motif est rendu SOUS le champ « motif »… — CV-ok
- ACAL1434 — frontend/…/ReglagesGabaritsObstacle.test.jsx::refus 400 : le motif se pose sous « Source » avec aria-invalid — nuage
- ACAL1666 — frontend/src/features/calepinage/atelier/PanneauBatterie.test.jsx::ACAL1666 — stratégie changée… ; serveur : apps/calepinage/tests/test_calx270_reserve_appareils.py::test_hors_secours_la_reserve_deduite_n_est_pas_publiee — CV-ok
- ACAL1708 — frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx::ACAL1708 — « Voir les valeurs » ouvre la page Démarrage rapide… — CV-ok
- ACAL1723 — frontend/src/features/calepinage/documents/PanneauDocuments.test.jsx::EtapeDocuments — la carte « Schéma électrique » livre le schéma dessiné (ACAL1723) — CV-ok
- ACAL1740 — frontend/src/features/calepinage/equipements/FichesIncompletes.test.jsx::ACAL1740 — aucun nom de clé… ; MaterielElectrique.test.jsx — CV-ok
- ACAL1974 — frontend/src/features/calepinage/releve/ReleveVisite.test.jsx::ACAL1974 — … 502 puis 401 au rejeu : la photo reste en file… — CV-ok

### outil-toit (13)
- ACAL508 — apps/web/…/roofConfig.test.ts::ACAL508 — nuage
- ACAL578 — backend/django_core/apps/calepinage/tests/test_calx359_bom_fixation.py::TablesPoteauxPiedsTest (test_douze_tables_fois_quatre_donnent_quarante_huit, test_douze_modules_pas_1_15_portee_2_4_sept_pieds, test_entraxe_absent_nomme_la_grandeur, test_portee_non_saisie_nomme_le_pan, test_contour_dix_sur_six_entraxe_deux_et_demi_treize_poteaux, test_sans_surface_ni_portee_les_six_bases_inchangees) — CV-ok
- ACAL731 — apps/calepinage/tests/test_acal_acces_module_document.py::AccesParBandeTest — nuage
- ACAL774 — frontend/src/features/calepinage/production/PanneauProduction.test.jsx::ACAL774 — sans cible servie… — nuage
- ACAL817 — frontend/src/pages/stock/ProduitForm.pompage.test.jsx::ACAL817 — la tension redressée du bus DC tapée part dans le payload, sans arrondi ; apps/stock/test_agr101_fiche_pompage.py::TestAllerRetourApi::test_acal817_bus_dc_redresse_servi_par_produits_pompage — CV-ok
- ACAL831 — apps/calepinage/tests/test_agr125_parite_devis.py::PariteVolumesDevisCalepinageTest::test_acal831_* (4 tests) — CV-ok
- ACAL981 — apps/web/src/scripts/roofPro11/panStats.test.ts::ACAL981 — libellé du bâtiment et motif du contour — nuage
- ACAL1430 — apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1430 — après découpe en 2 pans : même nom partout — nuage
- ACAL1641 — apps/web/src/scripts/roofPro11/cablageHooks2.test.ts::ACAL1641 — l'info-bulle d'un module dit sa chaîne… — nuage
- ACAL1665 — apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1665 — nuage
- ACAL1947 — apps/web/src/scripts/roofPro11/shadingUi.test.ts::ACAL1947 — nuage
- ACAL1966 — apps/web/src/scripts/roofPro11/motifPanVide.test.ts::ACAL1966 — nuage
- ACAL2032 — apps/web/src/scripts/roofPro11/optimizer.test.ts::ACAL2032 — placement libre… (3 cas) ; appelant de production épinglé par apps/web/tests/estimatorPreviewPro11.test.ts l.760-765 — CV-ok

### serveur (27)
- ACAL569 — apps/calepinage/tests/test_calx359_bom_fixation.py::GrandeursDuDocumentTest::test_regle_rangees_paysage_ne_compte_que_le_paysage — nuage
- ACAL636 — apps/calepinage/tests/test_calx225_troncons_sections.py::FacteurDeRegroupementTest::test_noyau_compare_ib_a_facteur_fois_iz — nuage
- ACAL701 — apps/calepinage/tests/test_plages_usuelles_donnees.py::PlagesUsuellesDonneesTest::test_chaque_bande_est_sourcee_et_bornee — nuage
- ACAL704 — apps/calepinage/tests/test_acal_annee_moyenne.py::AnneeMoyenneTest — nuage
- ACAL724 — apps/calepinage/tests/test_calx168_mismatch_ombrage.py — nuage
- ACAL1173 — apps/ventes/tests/test_acal_drapeau_moteur_calepinage.py::CommandeDryRun::test_acal1173_calepinages_dessin_vs_moteur_sans_ecrire — nuage
- ACAL1194 — apps/calepinage/tests/test_acal_compte_surfaces_pose_partout.py::EcartsAzimutSurfacesTest::test_sol_180_lu_270_aujourd_hui_180_apres — nuage
- ACAL1196 — apps/ventes/tests/test_acal_liste_blanche_3d_publique.py::…::test_acal1196_brouillon_rapide_sans_vue_3d_puis_servie_une_fois_verifie — nuage
- ACAL1203 — apps/ventes/tests/test_regles_calcul_nouveaux_rendus.py::ReglesCalculDryrunCommandeTests::test_acal1203_niveau_15_agricole_etude_pompage_recalculee — CV-ok
- ACAL1237 — apps/ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_sans_conso_meme_kwh_an_brouillon_et_envoye — nuage
- ACAL1247 — apps/calepinage/tests/test_acal_recalculer_tout.py::RecalculerToutTest::test_commercial_ne_voit_que_les_jobs_de_sa_portee — CV-ok
- ACAL1249 — apps/calepinage/tests/test_acal_generer_devis_portes.py::SurfacesCocheesSansBaseTest::test_selection_ancienne_avec_pan_existant_a_jour — nuage
- ACAL1309 — apps/calepinage/tests/test_acal_liste_forme.py::ValeursRangeesDeLaListeTest::test_six_lignes_lues_sans_rien_recalculer (+ test_le_compte_de_requetes_ne_suit_pas_les_lignes, test_points_a_regler_lus_sur_le_verdict_range) — CV-ok
- ACAL1600 — apps/stock/test_cal_fiche_degradation.py::FicheDegradationServieParApiTests (3 tests) — CV-ok
- ACAL1636 — apps/calepinage/tests/test_calx298_section_site.py::ModelesEmployesTest::test_acal1636_pvgis_nomme_la_transposition — nuage
- ACAL1639 — apps/calepinage/tests/test_acal_refus_simulation.py::RefusSansPanTest::test_acal1639_le_refus_sans_module_mene_a_toit_ou_panneaux — nuage
- ACAL1649 — apps/calepinage/tests/test_acal_refus_simulation.py::ManquantsDeSimulationTest::test_acal1649_le_refus_meteo_se_dit_sans_cle_brute — nuage
- ACAL1660 — apps/calepinage/tests/test_calx317_rapport_ombrage.py::AccesEnPourcentTest::test_acces_imprime_en_pourcent_arrondi — CV-ok
- ACAL1672 — apps/calepinage/tests/test_acal_norme_et_variabilite.py::CompositionPublieeTest::test_composantes_retenues_composees — nuage
- ACAL1716 — apps/calepinage/tests/test_calx297_rapport_etude.py::MiseEnPageTest::test_aucune_section_n_est_imprimee_vide — nuage
- ACAL1722 — apps/calepinage/tests/test_calx359_bom_fixation.py::FixationParPanTest::test_composant_d_egout_l_encart_nomme_la_quantite_du_projet_ou_la_saisie — nuage
- ACAL1744 — apps/calepinage/tests/test_calx297_rapport_etude.py::HorsReseauTest::test_hors_reseau_imprime_defaillance_pire_mois_et_banque — nuage
- ACAL1751 — apps/calepinage/tests/test_acal_archivage_actif.py::ExemplesDeBibliothequeTest::test_acal1751_production_sans_confirmation_refuse_puis_ecrit_avec — nuage
- ACAL1960 — apps/calepinage/tests/test_calx172_ecretage.py::ProprieteMonotoneTest::test_acal1960_heures_ecretees_publiees_par_an — nuage
- ACAL1963 — apps/calepinage/tests/test_moteur_async.py::TacheDeFondTest::test_cache_vide_echec_au_troisieme_passage — nuage
- ACAL2056 — apps/calepinage/tests/test_pret_a_envoyer.py::UnSeulChiffreTest::test_acal2056_devis_signe_info_sans_geste_non_signe_garde_le_geste — nuage
- ACAL2064 — apps/ventes/tests/test_quote_engine_documents.py::TestDocLiteralTemplates::test_un_devis_accepte_garde_la_date_sans_prix_revisable (+ test_la_validite_dit_prix_revisable_au_dela, test_les_couvertures_portent_la_meme_reserve_de_validite) — CV-ok (voir FACULTATIF)

### mixte-a (9)
- ACAL987 — apps/calepinage/tests/test_calx321_manque_par_document.py::InventaireEtatIntermediaireTest (3 tests) ; frontend/e2e/calepinage-parcours.spec.js:695 › ACAL987 (e2e-shard 1, ✓ 58.8 s) — CV-ok
- ACAL993 — apps/calepinage/tests/test_design_context.py::ContexteConceptionTest::test_acal993_chiffrage_lu_par_la_porte_de_ventes — nuage
- ACAL1207 — frontend/…/DevisGeneratorEditBlocs.test.jsx::T4-X4-006 — nuage
- ACAL1235 — apps/ventes/tests/test_qx32_devis_events_selector.py::test_acal1235_signe_porte_le_nom_de_l_acteur ; apps/crm/tests_crx37_jalons_devis.py::test_acal1235_signe_nomme_l_utilisateur_de_l_acceptation ; frontend/src/components/ChatterTimeline.test.jsx::ACAL1235 — CV-ok
- ACAL1258 — apps/ventes/tests/test_agr121_etude_pompage_preview.py::PompeExistanteSansKwPlaqueTests::test_acal1257_taille_sert_les_articles_sans_prix ; frontend/src/pages/ventes/generator/PanneauAgricole.test.jsx::ACAL1258 (2 tests) — CV-ok
- ACAL1259 — apps/ventes/tests/test_agr121_etude_pompage_preview.py::PompeExistanteSansKwPlaqueTests::test_acal1259_debit_declare_production_sur_le_kw_derive_des_cv — nuage
- ACAL1306 — apps/calepinage/tests/test_pret_a_envoyer.py::test_filtre_etape_et_etape_inconnue_400 — nuage
- ACAL1320 — apps/calepinage/tests/test_acal_resync_annonce.py::ResyncAnnonceTest::test_acal1320_apercu_dit_ce_qui_change_et_n_ecrit_rien ; frontend/src/pages/ventes/ToitureDesign.acalResyncRefus.test.jsx::ACAL1320 ; AtelierPanneaux.test.jsx::R2-13 — CV-ok
- ACAL1340 — apps/calepinage/tests/test_calx317_rapport_ombrage.py::LegendeAccesSolaireTest::test_stops_du_serveur_egaux_au_contrat — nuage

### mixte-b (3)
- ACAL1411 — apps/calepinage/tests/test_calx364_reprise_visite.py::EcartDessinTest::test_plusieurs_pans_sans_ecart ; frontend/src/features/calepinage/atelier/RepriseVisite.test.jsx::ACAL1411 — CV-ok (voir FACULTATIF)
- ACAL1704 — apps/calepinage/tests/test_pret_a_envoyer.py::ControlesElectriquesTest::test_materiel_choisi_fiche_incomplete_dit_la_vraie_cause ; frontend/src/features/calepinage/commun/PretAEnvoyer.test.jsx::ACAL1704 — CV-ok (voir FACULTATIF)
- ACAL1749 — frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.test.jsx::ACAL1749 ; apps/web/tests/roof.test.ts (refus > 10 ha) ; apps/calepinage/tests/test_acal_liste_forme.py::LectureDeLaCarteSansBaseTest::test_kwc_du_document_arrondi_au_centieme_ou_none — CV-ok

## 2. Tâches rejetées (à ne pas cocher), avec la clause manquante

Verdicts « TEST NOMMÉ » contredits par la contre-vérification :
- **ACAL1810 (ecrans-a)** — partiel.
  - Clause « Persistance : le relevé en file survit au rechargement (magasin IndexedDB de la file) » : non jouée. `ReleveVisite.test.jsx` l.27 garde la file dans le magasin en mémoire de jsdom (« comme sans IndexedDB »), et le « rechargement » l.462-473 n'est qu'un remontage dans le même contexte JS. Aucun test du dépôt ne touche IndexedDB pour la file du relevé (grep `indexedDB|fake-indexeddb` sous `frontend/src/features/calepinage` : 0).
  - Clause « fini quand … apparaît dans `GET releve/` » : `GET releve/` est simulé. La spec sur pile `calepinage-atelier-telephone.spec.js::ACAL1810` n'est pas lancée par ci.yml (grep `atelier-telephone` dans ci.yml : 0).
  - La session l'écrit elle-même (« Réserves écrites ») mais garde « TEST NOMMÉ ».
- **ACAL1735 (mixte-b)** — réserve « test manquant » cachée dans le détail.
  - La session écrit : « Non couvert par un test : le câblage du moteur `roof-tool-pro11.ts` (l.1198 `idsDecoupe`, l.3695 `confirmerPente` → `propagerPenteDecoupe`) ».
  - Vérifié : aucun test d'apps/web n'épingle cet appel. `git grep propagerPenteDecoupe|idsDecoupe` dans les tests ne renvoie que `zones.test.ts`, qui teste le helper seul.
  - Chemin ERP (EtapeToit) et serveur : testés et passés en CI.
- **ACAL1663 (mixte-b)** — réserve cachée.
  - La session écrit : « Non testé : le relais DOM `zones.ts:1243` → `EtapePanneaux.jsx:184` de la mention ; preuve en direct PA2.3 due ».
  - Clause du « fini quand » non jouée de bout en bout : « Plusieurs modèles posés ne s'affiche plus » à l'écran, et « comme la barre » (aucune assertion barre = carte à 4,90 kWc).

Exclues au tri (étape 1) pour une réserve dans l'en-tête ou dans la note :
- **ACAL1532 (mixte-b)** — « preuve en direct … reste due » est donnée comme réserve d'écran. La session l'avait mise dans sa liste « TEST NOMMÉ seul ».
- **ACAL1622 (mixte-b)** — remarque S4 sur le libellé du bouton : le texte dit « Relancer », l'écran dit « Réessayer ». C'est une réserve de texte, et la session l'avait mise dans sa liste « seul ».
- **ACAL922 (serveur)** — note TEXTE dans l'en-tête.
- Toutes les tâches à verdict composé (ÉCRAN, TEST À ÉCRIRE, TEXTE, DÉFAUT mêlés à TEST NOMMÉ) sont exclues par construction.
- Les 7 tâches serveur encore « en cours » ne sont pas jugées.

## 3. Bilan de l'échantillon et extension

Échantillon de 20 (4 + 4 + 6 + 4 + 2) :
- 18 confirmés ;
- 2 contredits : ACAL1810 (ecrans-a) et ACAL1735 (mixte-b).

Comme plus d'une erreur sur vingt est trouvée, la zone **mixte-b** est déclarée **non fiable** :
- 1735 est rejetée ;
- 1532 et 1622 figuraient à tort dans sa liste « seul » ;
- 1663 est rejetée à l'extension.

Extension à 10 tâches :
- mixte-b : ses 3 dernières tâches cochables, 1411, 1663 et 1704. 1663 est rejetée, 1411 et 1704 sont confirmées.
- ecrans-a (la seconde zone fautive) : 7 tâches, 893, 1232, 1243, 1424, 1708, 1723 et 1740, toutes confirmées. Pour chacune : fichier présent et vert dans les shards vitest, 0 test sauté.

Total contre-vérifié : 30 tâches, 3 rejetées.

## 4. Non vérifié
- 38 tâches cochables marquées « nuage » : leur test n'a pas été relu ici.
- Aucun mutant n'a été rejoué : Django est absent de l'hôte, et aucun test n'a été lancé localement. Le passage en CI est constaté par les logs du run 49578257151, pas par une exécution locale.
- Pour les tâches backend, le passage est prouvé par le nom du test dans le log. Le statut « ok » de chaque nom n'a pas été extrait un à un, mais les 8 shards sont verts.

## FACULTATIF (remarques, non bloquantes)
- ACAL2064 :
  - Le rendu de bout en bout (accepté / envoyé, fr/en/ar) passe par `generate_premium_pdf` (gabarit historique).
  - Les couvertures résidentielle et C&I ne sont jouées qu'au niveau de `pastille_validite`, avec `validite_prix_convenu` posée à la main. Le niveau de règles 15 du Given n'est pas posé dans le test.
  - La chaîne `builder.py` (clé posée hors branche de marché) → `cover.py:271` / `commercial/cover.py:69` / `industriel/cover.py:206` tient à la lecture.
  - Un mutant qui casse l'appel d'une couverture passerait.
- ACAL1666 : le « fini quand » (« ne dit plus Réserve de secours déduite ») est tenu par composition. L'écran ne poste plus les appareils (vitest), et le serveur ne publie pas de réserve hors secours (`test_hors_secours_la_reserve_deduite_n_est_pas_publiee`, passé en CI). Aucun test unique de bout en bout.
- ACAL578 : la porte HTTP `GET bom-fixation/` n'est pas jouée ; le test passe par `_grandeurs_du_document` + `_lignes_de_fixation`.
- ACAL2032 : le « changement de module » est un plan re-pavé à 3,6 m, pas un vrai choix de module.
- ACAL1411 : le « fini quand » cite « Comparaison à faire à la main : deux pans ». L'écran dit « Comparaison à faire à la main » puis « Motif : pans à rapprocher à la main » (le motif servi, comme le texte le permet entre parenthèses). Le mot « deux » n'est pas affiché.
- ACAL1704 : la clause « Puissance des panneaux face à l'onduleur : Non calculé : fiche du module incomplète » est remplacée par ACAL2016 (verdicts lus de la conception). Le test asserte « Non calculé : conception non calculée ».
- ACAL1309 : les états du Given (brouillon / prêt / envoyé / signé) n'existent pas dans le modèle. La ville du client est retirée par ACAL1750 (`test_acal_liste_forme.py` l.76).
- ACAL1247 : comptes 5/2/3 au lieu de 10/2/8, même règle.
- ACAL1203 : l'étude de pompage est doublée (`faux_pompage`) ; le test vérifie qu'elle est appelée avec `force=True`, au niveau forcé, en brouillon.
- ACAL1660 : le test est dans `test_calx317_rapport_ombrage.py`, pas dans le fichier nommé par le texte. Il lit le HTML (`_table_blocs`, appelé l.496 pour le PDF), pas le PDF.
- ACAL817 : la session dit son test serveur « sauté par la CI du commit ». Il a bien tourné dans la CI de la PR 1662.
