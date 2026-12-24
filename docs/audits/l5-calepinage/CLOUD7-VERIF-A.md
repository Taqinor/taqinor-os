# Calepinage L5, session cloud 7 — vérification des 103 tâches « déjà construites » (classe a)

Tête inscrite au registre : `ecc1f55c7b620a9db4243009094d3916464d80f3`.

Les rapports n'ont pas tous été rendus sur cette tête. La plupart des lanes ont jugé `94d91d18d9`. Le vérificateur VA a jugé `9e4627aab8`, le vérificateur VB `59e64cfe72`. Les correctifs `665feb7f82` et `ecc1f55c7b` sont postérieurs à VA et n'ont pas été rejugés.

## Méthode

- Lanes Sonnet : test exécuté sur une base Postgres réelle sans migrations, puis navigateur automatisé (Chromium ; ni WebKit, ni GPU, ni PVGIS, ni clé de carte). Certaines lanes ont joué les tests seulement.
- Lanes de correction R1, R1b, R3, R3b, R6, R6b.
- Trois vérificateurs Opus à l'aveugle prévus, deux rendus (VA, 21 tâches ; VB, 20 tâches). Ils priment sur les lanes pour leurs tâches.
- Ce document reporte des verdicts déjà rendus. Aucun test n'a été relancé pour l'écrire.
- Registre : `docs/audits/l5-calepinage/verdicts.jsonl`. Un A n'est qu'une proposition : il ne coche rien.
- « TIENT » ne dit pas que la tâche peut être cochée : voir la lettre et la colonne « non vu ».
- Fichiers du registre : ligne « Files » de la tâche, tests cités, commits de la tâche et appelants de trois symboles au plus par tâche (`audit_tache.py` pour Python, recherche des imports pour le front). Les jumeaux n'ont pas été recherchés un par un.

## Comptes

| Verdict | Nombre |
|---|---|
| TIENT | 74 |
| NE TIENT PAS, corrigé | 5 |
| NE TIENT PAS, non corrigé | 5 |
| NON JOUABLE | 17 |
| EN COURS | 2 |
| Total | 103 |

| Lettre | Nombre |
|---|---|
| A | 34 |
| B | 53 |
| C | 3 |
| D | 5 |
| E | 1 |
| F | 5 |
| non consigné | 2 |

## Verdicts

| Tâche | Verdict | Lettre | Reste non vu | Source |
|---|---|---|---|---|
| ACAL351 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL385 | TIENT — frontend/e2e/calepinage-mesures-ecran.spec.js « ACAL385 » (l.506) (spec corrigée 4a2c95446a) | A | cas avec pile non rejoués par le vérificateur ; cas ACAL1293 et ACAL989 non joués par R3 | VA, L3, R3 |
| ACAL437 | NE TIENT PAS, corrigé dans ecc1f55c7b — atelier/Rail.test.jsx « ACAL437 » ; production/DiagrammePertes.test.jsx | B | hauteur réelle et absence de saut non mesurées à l’écran ; WebKit ; correctif non rejugé par le vérificateur | VA, L3, R3b |
| ACAL464 | TIENT — test_calx162_niveau_irradiance.py::UneDiodeTest | A | écran non joué (réglage éteint, D-ACAL-305) | VA, L3 |
| ACAL487 | TIENT — apps/web/tests/propositionViewerFull.test.ts « ACAL487 » (assertion 9e4627aab8) | B | vue publique jamais jouée à l’écran | VA, L3, R3 |
| ACAL490 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL549 | TIENT — optimizer.test.ts « ACAL549 — causeDuPanVide » ; motifPanVide.test.ts | B | cause dans la barre d’état non vue | VA, L3 |
| ACAL700 | TIENT — production/PanneauProduction.test.jsx « résultat incomplet (ACAL700) » ; BandeauProvenanceProduction.acal.test.jsx | B | écran joué avec réponse substituée ; maquette ; PVGIS | VA, L3 |
| ACAL726 | TIENT — shadingUi.test.ts ; documents/PanneauDocuments.test.jsx « ACAL726 » | B | pièce jointe et page du rapport (stockage d’objets absent) | VA, L3 |
| ACAL792 | TIENT — atelier/PanneauBatterie.test.jsx « réglages propres à la stratégie (ACAL792) » ; test_calx268_commande_horaire.py | A | relance de simulation non jouée | VA, L3 |
| ACAL813 | TIENT — atelier/PanneauOptimiser.test.jsx « ACAL813 » | A | balayage réel (PVGIS) ; réponses substituées | VA, L3 |
| ACAL815 | TIENT — test_agr125_parite_devis.py ; pompage/PompagePanel.test.jsx « ACAL815 » | A | calcul de pompage réel à l’écran | VA, L3 |
| ACAL853 | TIENT — estimatorRuntimePro10Pro11.test.ts « runtime ACAL853 » ; zones.test.ts « ACAL853 — liveActiveResult » | B | écran du site public (carte, PVGIS) | L4 |
| ACAL858 | NE TIENT PAS, non corrigé : décision manquante — test_pret_a_envoyer.py::test_acal858_onduleur_du_calcul_est_propose_pas_designe | D | rend « info » au lieu de « à régler » (43e164e231, aucune décision écrite) | L4 |
| ACAL890 | NON JOUABLE, tenue par la session cloud 2 | F | tenue par la session cloud 2 | orchestratrice |
| ACAL935 | TIENT — BoutonDevis.test.jsx ; plan/AffectationChaines.test.jsx (cas non nommés dans le rapport) | B | cadre du devis non joué à l’écran | L4 |
| ACAL938 | TIENT — PanneauMasseLestage.test.jsx (cas non nommé dans le rapport) | A | — | L4 |
| ACAL1031 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1252 | TIENT — test_acal_annee_moyenne.py ; relevé T5/dryrun-annee-moyenne-2026-11-26.md | F | liste « collée dans la PR » non vérifiable ici | L4 |
| ACAL1253 | TIENT — test_acal_regle_de_copie.py ; EtapeElectrique.carteOnduleur.test.jsx (cas non nommés dans le rapport) | B | simulation de la copie et écart de production non comparés | L4 |
| ACAL1254 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1280 | TIENT — atelier/Rail.test.jsx « ACAL1280 — pièces de la coque » ; themeAtelier.test.mjs | A | cibles de 44 px non mesurées | L4 |
| ACAL1286 | EN COURS | — | aucun verdict rendu | R5 attendu |
| ACAL1296 | TIENT — shadingUi.test.ts ; EtapePanneaux.test.jsx (cas non nommés dans le rapport) | A | carte réelle (clé factice) | L4 |
| ACAL1298 | NE TIENT PAS, corrigé dans a266c7a1de (11 écarts) — atelier/coque/etapes/EtapePanneaux.test.jsx (cas non nommé) | B | verdict de fidélité dû | orchestratrice |
| ACAL1301 | TIENT — EtapeSchema.test.jsx ; SchemaUnifilairePanel.test.jsx (cas non nommés dans le rapport) | B | zoom et changement de raccordement non essayés | L4 |
| ACAL1302 | TIENT — EtapeResultats.test.jsx ; PanneauProduction.test.jsx (cas non nommés dans le rapport) | E | texte périmé : 4 tuiles quand l’écart PVGIS existe (D-ACAL-208 / 202) ; réponse interceptée | L4 |
| ACAL1307 | TIENT — documents/PanneauDocuments.test.jsx (ACAL1726/1301/1931) | B | fidélité à la maquette (relecteur neuf) ; largeurs et hauteurs de cartes différentes | L5 |
| ACAL1310 | TIENT — CalepinageList.test.jsx « ACAL957/1310 filtres repliés… » | B | fidélité à la maquette (relecteur neuf) ; aucune carte d’essai avec production | L5 |
| ACAL1311 | TIENT — reglages/ReglagesSimulation.test.jsx (ACAL1311) ; module.config.test.jsx | B | fidélité à la maquette (relecteur neuf) ; « Remplir » non cliqué à l’écran | L5 |
| ACAL1313 | TIENT — releve/ReleveVisite.test.jsx | B | fidélité à la maquette (relecteur neuf) ; capteurs réels ; 3 photos au lieu de 6 | L5 |
| ACAL1314 | TIENT — client/VueClient.test.jsx | B | fidélité à la maquette (relecteur neuf) ; 3D réelle ; 2 tuiles sur 3 (kWh non servi) | L5 |
| ACAL1327 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1346 | EN COURS (spec corrigée 3a062e6f2e) | — | quatre scénarios verts non prouvés ; WebKit | L5 (R5 attendu) |
| ACAL1347 | NON JOUABLE, e2e/calepinage-perf.spec.js « ACAL440: glissé » (médiane 408 ms, machine chargée) (spec corrigée 02fa7dd9c6) | F | mesure au repos | L5 |
| ACAL1348 | TIENT — e2e/calepinage-mesures-ecran.spec.js « ACAL989 » (2 passés) (spec corrigée 0609b7fd0b) | B | la garde accepte « même rangée, à gauche » et mesure 2 appareils sur 3 | L5 |
| ACAL1439 | TIENT — BoutonDevis.test.jsx « ACAL1439 409 module_substitue » | B | refus « confirmation_taille » non rejoué à l’écran ; 409 simulé | L5 |
| ACAL1449 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1501 | TIENT — apps/web roofPro11/shadingUi.test.ts (ACAL1501) | B | kWh de la pastille (PVGIS) ; dry run sur l’existant (geste du fondateur) | L5 |
| ACAL1516 | TIENT — apps.calepinage.tests.test_acal_affectation_couleurs ; roofPro11/scene3d.test.ts | B | étiquettes « Chaîne n » au-dessus du toit ; WebKit | L5, R3 |
| ACAL1518 | TIENT — atelier/Fixation.test.jsx (cas non nommé dans le rapport) | A | contenance vue par la lane seule (spec temporaire) | VA, L6 |
| ACAL1554 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1612 | TIENT — zones.test.ts « ACAL1612 » ; affichageErp.kwcSimulation.test.ts | B | ligne « simulation : X kWh/an (écart) » non jouable à l’écran | VA, L6 |
| ACAL1641 | TIENT — cablageHooks2.test.ts « ACAL1641 » ; e2e/calepinage-parcours.spec.js « ACAL1641 » | A | un seul des deux passages d’écran ; fond de carte vide ; WebKit | VA, L6 |
| ACAL1673 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1713 | TIENT — core.tests.test_electrique_schema (cas non nommé dans le rapport) | A | PDF téléchargé = dessin en blocs, sans nomenclature | VA, L6 |
| ACAL1721 | TIENT — test_la_vue_export_dxf_passe_l_affectation_publiee ; test_calx314 (cas non nommé) | A | polylignes par pan non vues sur la pile | VA, L6 |
| ACAL1726 | TIENT — documents/PanneauDocuments.test.jsx (ACAL1726) | B | fidélité à la maquette (relecteur neuf) ; états après simulation non atteints | VA, L6 |
| ACAL1732 | TIENT — cablageModules.test.ts « ACAL1732 » | A | second pan avec panneaux non joué à l’écran | VA, L6 |
| ACAL1757 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1806 | TIENT — frontend/e2e/calepinage-maquettes.banc.js (instrument) ; BandeauProvenanceProduction.test.jsx (Démarrage rapide réaligné 066b5db66c) | B | verdict visuel ; Main et ToitSombre (pas de clé de carte) ; états après simulation | VA, L6, R1 |
| ACAL1807 | NE TIENT PAS, corrigé dans 665feb7f82 — BandeauxCoque.test.jsx ; e2e/calepinage-atelier-telephone.spec.js (5 réussites sur 6, 1 échec avant mesure) | B | WebKit ; avec une phrase d’alerte la puce reste et les 45 % ne sont pas garantis ; correctif non rejugé par le vérificateur | VA, L6, R3b |
| ACAL1809 | NE TIENT PAS, non corrigé : suspendu à D-ACAL-328 (« à confirmer ») — BarreProjet.test.jsx (l.64 fige le repli dans « Plus ») | D | tablette : pas visible d’un seul toucher ; WebKit | VA, L6 |
| ACAL1810 | TIENT — releve/ReleveVisite.test.jsx (cas non nommé dans le rapport) | B | WebKit ; aucun test IndexedDB réel au dépôt ; « appareil » au lieu de « téléphone » | VA, L6 |
| ACAL1828 | TIENT — underlay.test.ts « ACAL1828 — thème sombre… » | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; photo réelle assombrie : test seul ; GPU, WebKit | VB, L2b |
| ACAL1829 | TIENT — EtapePanneaux.test.jsx « ACAL1829… » ; ComparerModules.test.jsx | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; GPU, WebKit | VB, L2b |
| ACAL1830 | TIENT — VerdictElectrique.test.jsx « ACAL1830… » ; BandeauxCoque.test.jsx | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; GPU, WebKit | VB, L2b |
| ACAL1831 | TIENT — EtapeSchema.test.jsx ; themeAtelier.test.mjs | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; fiches complètes | VB, L2b |
| ACAL1833 | TIENT — PanneauProduction.test.jsx « incomplet : plafond… » | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; résultat injecté ; PVGIS | VB, L2b |
| ACAL1834 | TIENT — PanneauDocuments.test.jsx « ACAL1834… » | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; 700 px : D-ACAL-313 | VB, L2b |
| ACAL1835 | NE TIENT PAS, non corrigé : correctif fe975ec17e tenu ; plafond de 22 contrôles non tenu, 24 mesurés à 1180 × 820 — BandeauxCoque.test.jsx (P90-12) ; le plafond n’a aucun test | D | WebKit tactile ; cas avec alerte d’ombre non mesuré | VB, L2b |
| ACAL1836 | TIENT — ReleveVisite.test.jsx « ACAL1836… » | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; WebKit, vrai téléphone | VB, L2b |
| ACAL1837 | TIENT — VueClient.test.jsx « ACAL1837… » | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; production servie ; WebKit | VB, L2b |
| ACAL1838 | TIENT — VueClient.test.jsx « ACAL1838… » ; soleilPlay.test.ts | B | clause « fidèle à la maquette » jugée à l’écran par VB, sans test ; WebKit | VB, L2b |
| ACAL1839 | TIENT — scene3d.test.ts « ACAL1839 — jeu présentation… » | C | trou de test : trois mutants survivent (verre, jeuScene, cadre clair) ; GPU, WebKit, ciel | VB, L2b |
| ACAL1841 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1905 | TIENT — BoutonDevis.test.jsx « ACAL1905 — écriture sans réponse… » (2 mutants rouges) | A | non rejoué à l’écran par VB | VB, L6b |
| ACAL1917 | TIENT — ComparerModules ; EtapeSchema.test.jsx (ACAL1917) | C | trou de test : part de « Couvrir la facture » lue à la taille convertie ; % des deux cartes non revu par VB (vu par R6 avec données injectées) | VB, L6b, R6, R6b |
| ACAL1921 | TIENT — shadingUi.test.ts « ACAL1921 — garde… » (mutant rouge) | A | — | VB, L6b, R6 |
| ACAL1943 | TIENT — EtapeSchema.test.jsx (l.198) (texte amendé D-ACAL-233) | C | trou de test : marge du bouton or du devis (.cdoc-devis), mutants survivants | VB, L6b |
| ACAL1975 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL1984 | NE TIENT PAS, corrigé dans 1618696c50 — electrique3d.test.ts « ACAL1984 — chaque panneau… » (mutant : 2 rouges) | B | plusieurs pans : test seul ; GPU, WebKit | VB, L6b, R6 |
| ACAL2019 | NE TIENT PAS, non corrigé : une variante part hors du moteur (views/simulation.py::simuler, contre D-ACAL-279) ; correction en cours, non poussée — test_acal_simuler_variante.py fige l’appel direct | D | simulation réelle (pas de travailleur de fond) | VB, L6b, R6 |
| ACAL2025 | NE TIENT PAS, non corrigé : gravité faible : devis_apercu.py::onduleur_du_calepinage_lie redonne l’onduleur du devis, voulu par R92-12, décision à inscrire — test_acal_design_context_devis.py (les fonctions nommées sont supprimées) | D | autres lecteurs des lignes du devis non audités | VB, L6b, R6, R6b |
| ACAL2026 | TIENT — test_plan_par_defaut.py (D-ACAL-230) | A | vrai lead | VB, L6b, R6 |
| ACAL2028 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL2029 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL2035 | NON JOUABLE, tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | B | tâche-agrégat d’acceptation : rejeu réservé à l’orchestrateur ; couverte par ses tâches | orchestratrice |
| ACAL2044 | TIENT — test_acal_empreinte_simulation.py::MemoireVingtSimulationsTest (D-ACAL-230) | A | vrai lead | VB, L6b, R6 |
| ACAL2052 | TIENT — test_acal_regle_de_copie.py::OnduleurDeLOriginalTest::test_onduleur_designe_a_la_main_sur_l_original_est_repris_et_juge_s_il_convient | B | enregistrement d’acceptation avec capture non écrit ; devis des copies non généré | L1 |
| ACAL2144 | NE TIENT PAS, corrigé dans 41924e157d + 59e64cfe72 — test_calx163_etape_thermique.py::CoefficientDeChaleurAbsentTest ; DiagrammePertes.test.jsx « ACAL2144 » ; test_acal_completude_simulation.py | B | correctif non regardé au navigateur ; PVGIS ; résultat déjà simulé sans identifiant produit | L1, R1, R1b |
| ACAL2150 | TIENT — test_acal_ecart_devis.py::test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention ; BandeauProvenanceProduction.test.jsx « R77 (O1) » | A | PDF et outil de toit non joués | L1, R1 |
| ACAL2153 | TIENT — test_calx145_parametres_simulation.py::ProfilDepartCitationsEnFrancaisTest ; test_calx141_contrat_cascade.py::TextesServisDesEtapesSansMajusculeTest::test_aucune_reference_des_pertes_ne_cite_une_phrase_anglaise | A | — | L1 |
| ACAL2154 | TIENT — test_cal178_dxf.py::DxfPorteLesChainesTest ; PanneauDocuments.test.jsx ; SchemaUnifilairePanel.test.jsx | A | écran non joué | L1 |
| ACAL2155 | TIENT — test_pret_a_envoyer.py::test_materiel_designe_dit_la_conception_en_recalcul ; test_calx310_plan_cablage.py ; test_calx233_sld_libelles.py | F | mot à arbitrer : « Prêt à envoyer ? » dit « Désigné, conception en recalcul », pas « provisoire » ; écran non joué | L1 |
| ACAL2156 | TIENT — test_cal175_sorties.py::MemoireDeLInventaireTest | A | — | L1 |
| ACAL2158 | TIENT — test_calx297_rapport_etude.py::test_lot69_point_au_dessus_du_souhaite_* ; PompagePanel.test.jsx ; core/tests/test_agr116_conception.py | A | écran et PDF non joués | L1 |
| ACAL2159 | TIENT — apps/ventes/tests/test_acal_orientation_pose.py::test_zone_plate_vide_et_modules_au_sol_rien_n_est_suppose | A | — | L1 |
| ACAL2160 | TIENT — apps/ventes/tests/test_acal_pans_du_document.py ; BoutonDevis.test.jsx ; PanneauOptimiser.test.jsx (cas non nommé dans le rapport) | A | écran non joué | L1 |
| ACAL2161 | TIENT — test_calx317_rapport_ombrage.py::test_une_seule_echelle_celle_imprimee_dans_l_image ; ::test_image_jointe_avant_son_echelle_est_a_rejoindre | A | dépôt réel de la carte (stockage d’objets absent : un test du module échoue pour cela) | L2 |
| ACAL2162 | TIENT — test_cal211_plan_pose.py::test_lot70_acal2162_cote_sortie_du_cadre_ni_sur_le_titre_ni_sur_la_rose_et_rappel_continu | A | PDF non regardé à l’œil | L2 |
| ACAL2163 | TIENT — EtapePanneaux.test.jsx « deux cartes chiffrées à l’ouverture et au rechargement… » | A | rechargement simulé dans ce test | L2 |
| ACAL2164 | TIENT — CalepinageList.test.jsx ; Fixation.test.jsx « ACAL2164 » ; BandeauxCoque.test.jsx et ReleveVisite.test.jsx (1ba309f085, cas non nommés dans le rapport) (tests ajoutés 1ba309f085) | B | anneau de Largeur et « Terminer le tracé » : géométrie jamais vue au navigateur ; variante téléphone non testée | L2, R1 |
| ACAL2165 | TIENT — cadrageToit.test.ts « lot 69 — téléphone en portrait » ; obstaclesUi.test.ts ; cibleAuto.test.ts ; cablageHooks2.test.ts | B | cadrage prouvé par calcul, pas sur la carte à 390 × 844 | L2 |
| ACAL2166 | NON JOUABLE, tenue par la session cloud 2 | F | tenue par la session cloud 2 | orchestratrice |
| ACAL2167 | TIENT — obstaclesUi.test.ts « ACAL2167 — … le regarder n’écrit rien » | A | écran non joué | L2 |
| ACAL2171 | TIENT — EtapeSchema.test.jsx::ACAL2171 | A | écran non joué | L2 |
| ACAL2172 | TIENT — test_cal211_plan_pose.py (assertions commentées ACAL2172 ; cas non nommé dans le rapport) | A | PDF non regardé à l’œil | L2 |
| ACAL2173 | TIENT — apps/calepinage/tests/test_calx390_budgets_requetes.py (cas non nommé) (garde 0358a84179) | A | — | orchestratrice |
| ACAL2174 | TIENT — test_acal_rapport_etude_servi.py::PreparationDuRapportEnBaseTest ; PanneauDocuments.test.jsx « ACAL2174 » | A | vrai travailleur de fond et durée réelle | L2 |
| ACAL2175 | TIENT — test_pv78_conception_lead.py::PoseAuSolDonneLeCompteTests::test_la_conception_porte_le_nombre_de_panneaux_poses_au_sol | A | écran non joué | L2 |
| ACAL2176 | TIENT — BarreProjet.test.jsx « ACAL2176 » | B | aucune mise en page réelle à 390 × 844 (repli, taille de cible) | L2 |
| ACAL2177 | TIENT — MaterielElectrique.test.jsx::ACAL2177 ; BarreProjet.test.jsx « ACAL2177 » ; test_api_detail.py::test_acal2177_* | A | écran non joué | L2 |

## Constats hors promesse

- Étape Résultats sans simulation : deux lignes identiques « Choisir la norme électrique de votre société » (`nomsPertes.js::MANQUES_CLAIRS`). (VB)
- Trous de test sur ACAL1839, 1917 et 1943 : promesse tenue, aucun test ne la garde ; une lane est en cours. (VB)
- Le bouton de fermeture du toast fait 20 × 20 px, sous 44 px (`frontend/src/ui/Toaster.jsx`). (R3)
- L'envoi de l'image de toit qui échoue en arrière-plan montre un toast à l'utilisateur. (R3)
- « Renseigner » avec `?onglet=fiches` arrive en Guidé sur l'étape Panneaux sans le champ ; cause non établie. (L1)
- À l'enregistrement, « Pan Sud » et « Pan Nord » deviennent « Zone 1 » et « Zone 2 » ; renommage voulu par ACAL1430. (L6, VA, L6b)
- Ouvrir la liste « Lead de la copie » dans le tiroir « Avancé » ferme le tiroir. (L4)
- La puce « De la consommation — » reste vide quand la pose affichée a une autre taille que les cartes. (R6, R6b)
- Une pose écrite par l'API hors de la grille de l'atelier a des chaînes servies mais reste grise ; refus voulu, message non vérifié. (R3)
- Puce de Panneaux masquée au téléphone : ses boutons « Pourquoi ce chiffre ? » ne sont plus atteignables tiroir réduit. (R3b)
- « Calcul en cours » peut s'afficher même si la mise en file a échoué. (L5)
- Vu sans enquête : « Puissance à renseigner » alors que l'étape Panneaux affiche des kWc. (R6)
- Le cadre « conception en recalcul » apparaît comme ligne transitoire au rejeu à la tablette. (L2b)
- Commentaires ou libellés périmés : « le 21 du mois » (ACAL487), « côte à côte » (ACAL815), « estimation de l'atelier » (ACAL1612), `E2E_HOOKS.md` l.1056-1057 (ACAL1809). (VA)
- Repli `exporter_dxf(affectation=None)` sans test. (VA)
- `check_forme_code` rouge sur la base de travail des lanes (`EtapePanneaux.test.jsx`, +1 ligne) ; R3b le dit vert ensuite. (R1, R3, R6)

## À trancher par le fondateur

- ACAL1835 : 24 contrôles visibles à la tablette pour un plafond de 22 (D-ACAL-283, D-ACAL-328). D-ACAL-285 admettait le compte mesuré. Laquelle vaut ?
- ACAL1809 / D-ACAL-328 (« à confirmer ») : à la tablette, « Relevé » et « Montrer au client » sont dans « Plus ». Confirmer et amender le texte, ou corriger.
- `devis_apercu.onduleur_du_calepinage_lie` et D-ACAL-235 (ACAL2025) : le devis sert de source d'onduleur quand ni la saisie ni la conception n'en donnent. C'est voulu (c813161a7f) mais contraire à la lettre de la tâche.
- D-ACAL-310 et D-ACAL-311 : leur source dit encore « rien construit » alors que le code est livré (ACAL2147 et ACAL2148, hors de ces 103).
- ACAL2019 : texte dépassé par D-ACAL-146 (« Relancer la simulation ») ; des appels directs restent voulus.
- Bouton de fermeture du toast sous 44 px : le corriger ou l'accepter.

Autres points signalés par les rapports :

- ACAL858 : « Prêt à envoyer ? » dit « info, proposé par le calcul » au lieu de « à régler », sans décision écrite.
- ACAL2155 : « Désigné, conception en recalcul » ou « provisoire ».
- ACAL1302 : amender le texte (4 tuiles quand l'écart PVGIS est calculé).
