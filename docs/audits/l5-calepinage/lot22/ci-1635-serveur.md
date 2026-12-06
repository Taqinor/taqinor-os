# CI PR 1635 - jobs serveur (run 47639842592) - lecture seule
Journaux : C:/Users/kasri/AppData/Local/Temp/claude/s/966809459046/scratchpad/ci1635/{s0,s1,s2,s4,s5,s6,s7,stage,agg}.log
Shard 3 vert. backend-tests = agrégat (échoue parce qu'un shard échoue).

## Tests en échec (shard : test : attendu/reçu)
- s0 : CRASH du runner (MaybeEncodingError, un subTest AssertionError "Budget de requêtes dépassé : 26 requêtes exécutées, plafond 25" non picklable). Test NON identifié (nom tronqué dans le journal), shard interrompu à ~118 sous-suites. Piste : budget de requêtes d'un test, dont l'aide ne lit pas le même nom ; à rejouer en local.
- s1 : ventes.test_regles_calcul_rendu_origine.SchemaElectriqueNouveauxRendusTests.test_retrait_du_schema_a_l_instant_reel_du_deploiement (2 subtests : schema_electrique_ouvert, schema_ats_srm_ouvert) l.702 assertFalse(predicat(signe_le(2026-12-07 10:59))) -> True is not false
- s1 : calepinage.test_prod2_modele_thermique.FicheIncompleteTest.test_sans_coefficient_de_puissance_aucun_calcul l.144 : 'temp_coeff_pmax_pct_c' absent de « La fiche du panneau ne porte pas son coefficient de puissance (« Coefficient de température Pmax ») ... »
- s2 : calepinage.test_calx82_modules_document.RefusNommeLeChampTest.test_un_pan_non_pave_au_module_inconnu_est_refuse_aussi l.288 : startswith faux ; reçu « Pan « Pan Est-Ouest libre » : le module choisi pour ce pan est introuvable — ... »
- s2 : core.test_electrique_purete.ImportsDuPaquet.test_aucune_globale_mutable : [('schema.py', ['_LARGEUR_GRAS'])] != []
- s4 : calepinage.test_acal_services_sans_orphelin.ServicesAppelesDraineTest.test_aucune_fonction_publique_de_service_sans_appelant_hors_module : rc 1 != 0 ; 4 fonctions sans appelant (nom_du_champ, motif_periode, conformite_onduleur, motif_client_du_quantile)
- s5 : calepinage.test_calx5_simulation.SimulationAutomatiqueTest.test_un_resultat_range_comme_une_annee_sur_fichier_court_est_relance l.1435 : '7 mois' absent de « simulation périmée : ... comptait comme une année les 1 mois (janvier) ... il manque février à décembre ... »
- s6 : calepinage.test_modeles_zones.RefusTest.test_sans_source_refuse_sous_le_champ l.124 : 'coupe_feu' absent de « Le gabarit « Bande coupe-feu » ne peut pas être enregistré sans SOURCE ... »
- s6 : calepinage.test_calx300_section_pertes.MotifsLisiblesTest.test_batterie_sans_produit_et_site_raccorde_nomment_la_donnee l.342 : 'produit batterie' absent de « Aucune batterie n'est déclarée sur ce calepinage : la batterie n'est pas calculée... »
- s6 : calepinage.test_politique_pertes_pvgis.AucunePerteCacheeTest.test_aucun_litteral_de_perte_en_dur l.169 : "test_calx141_contrat_cascade.py:591: cascade = {'etapes': [{'etape': 'horizon', 'perte_pct': 2.0, ...}]," trouvé
- s7 : ERROR calepinage.test_acal_verdict_unique.ChiffrageEgalDevis.test_chiffrage_egal_devis l.586 build_devis_auto -> AutoDevisError « Le catalogue de la société ne permet de composer aucune installation résidentielle ... (panneau, onduleur) »
- s7 : calepinage.test_acal_regle_de_copie.OnduleurReprisLuParSesLecteursTest.test_les_phrases_de_la_resynchro_disent_repris_de_l_original_jamais_designe (2 subtests, l.727) : 'repris de l’original' absent de « Le calepinage porte %s à l’étape Électrique : ce devis, créé avant que le devis suive l’étape Électrique, n’en tient pas compte ... »
- s7 : ventes.test_services_surface.SurfaceServicesVentesTests.test_la_surface_publique_est_exacte l.479 : SURFACE_PUBLIQUE oublie ['MESSAGE_SIMULATION_EN_COURS','SimulationEnCours','tache_qui_simule_la_pose'] (attendu ([],[]))

## stage-names (7 gardes rouges, scripts/ci_guards.py)
1. check_calepinage_provenance_constantes.py : noms_reglages_meteo.py:13 NOM_REGLAGE_MODE_METEO, :14 NOM_REGLAGE_FENETRE_ANNEES sans provenance (commit d657fed35)
2. check_seuils_electriques.py (+ scripts.tests.test_check_seuils_electriques.DepotReelTests.test_la_garde_est_verte_sur_le_depot) : core/electrique/schema.py:762 _LARGEUR_GRAS_DEFAUT, :763 _TAILLE_TITRE sans source (cf7608140)
3. check_services_appeles.py (+ scripts.tests.test_check_services_appeles.DepotReelTests...) : 4 services sans appelant (voir s4)
4. check_duplicats_litteraux.py : bloc 6 lignes copié ventes/quote_engine/ci/couverture.py:91-96 = residential/cover.py:42-47 (78d772953)
5. check_ancres_taches.py : ACAL2055 pret_a_envoyer.py::NIVEAU_POSE_REELLE_DECLARE_LE introuvable ; ACAL2054 models.py::Devis.regles_calcul, moteur.py::_devis_neuf ; ACAL2064 generate_devis_premium.py::_doc_text : fichier introuvable (chemin nu)

## Causes
Voir rapport final. Classement non vérifié par rejeu local : l'attribution aux commits repose sur git log origin/main..HEAD -- fichier.
