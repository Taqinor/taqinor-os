# Preuves en direct — tâches ACAL des autres plans (2026-12-20, session cloud)

Pile de revue locale : base sans migrations (`migrate --run-syncdb`, réglages hors dépôt), `seed_demo` + `seed_catalogue`, front construit (`VITE_E2E=1`, `vite preview` + relais vers l'API), stockage de fichiers simulé (moto). Sans Celery, sans météo PVGIS réelle (proxy), sans WebKit : les clauses qui en dépendent sont listées « à jouer sur le poste ». Données inventées ; aucun envoi réel ; aucun « Accepter » client. Base de origin/lot63/assemblage (a7135ffff9).

Deux passes indépendantes par tâche, sur des données différentes. PASS/FAIL par clause avec la valeur vue ; une clause invisible à l'écran renvoie au test nommé après lecture de son assertion (D-ACAL-183). Captures : `captures/<groupe>/`.

# Lot 63 — voie 03 (devis) — branche lot63/preuves-devis3 (tête = base a7135ffff9, aucune correction)

Pile : pile63 (front 4173 + API sur a7135ffff9). Données inventées, préfixe L3- : leads 5, 15, 16, 18, 19, 20 ; calepinages 2, 8, 14, 15, 16, 17 ; devis 11 (DEV-202612-0005), 15 (-0007), 22 (-0009), 23 (-0010, « envoye » posé au shell), 24 (-0011, « envoye » posé au shell). Aucune acceptation, aucun envoi réel.
Tests backend (DB erp_lot62b, --keepdb --exclude-tag=pdf --exclude-tag=slow ; test_qjr403_quantites_soeurs, test_acal_ombrage_etude_devis, test_ciq109_production_ci, test_acal_liste_blanche_3d_publique, test_regles_calcul_nouveaux_rendus, test_agr123_rafraichir_pompage) : « Ran 219 tests … OK », rc=0 (journal l63d/tests.log).

## BLOCAGE COMMUN (à lire d'abord)
La société 1 (ParametresCalepinage pk=2, section `simulation`) n'a plus `mode_meteo` ni `fenetre_annees` (les deux à None). Mon premier `appliquer_profil` les avait posées ; elles ont été retirées plus tard par une autre action (sans doute un `retirer_profil` d'une autre voie). Résultat : `generer-devis` refuse (`pose_incomplete`) et la re-simulation refuse (« Choisissez le mode météo »). L'écriture de ces deux clés m'a été REFUSÉE par le mode auto (réglage partagé entre les 4 voies) ; je ne l'ai pas contournée. Ce qu'elle ferait : `simulation["mode_meteo"]={"valeur":"pluriannuel"}`, `simulation["fenetre_annees"]=[2020,2021]` sur pk=2. Le calepinage 2 est donc « périmé » et le devis 11 a `base_de_production=None` (motif : « simulation périmée : un réglage de la société a changé… »).
Réglages partagés que J'AI modifiés (premier appliquer_profil, valeurs du profil data/profil_depart.json, posées seulement là où c'était vide) : b0_iam, modele_iam, regle_qualite_module, mismatch, thermique, salissure, lid, indisponibilite, ohmique dc/ac, albedo, bifacial, resolution_minutes, electrique_societe (tolerance_polystring ×2, seuil_bas_dc_ac).
Météo des simulations : client météo INVENTÉ rejoué (test_calx5_simulation._reponse_meteo), pas de PVGIS réel (le proxy le bloque). La 1re simulation du cal 2 ne couvrait que 2 jours de janvier, d'où « 232 kWh / an » en page 2 du PDF du devis 11 : c'est un artefact de MA donnée, pas un défaut du produit.

## ACAL927 — PLAN_AUDIT_DEVIS — pose affleurante : ni structure acier ni socles, le kit de fixation à la place
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 48/48 affleurants : aucune ligne « Structure acier » | PASS : devis 11 (niveau 15, cal 2 24E+24O affleurants), aucune ligne structure | NON JOUÉE EN DIRECT (cal 8 40 affl.+8 sol : generer-devis → pose_incomplete, voir blocage) ; test test_qjr403_quantites_soeurs::ACAL927PoseAffleuranteKitDeFixation::test_48_sur_48_ni_structure_ni_socle_et_le_kit OK | l63d/gen2.json, dv11.json |
| aucun « Socles » | PASS : aucune ligne socle | idem, test ci-dessus OK | dv11.json |
| kit de fixation ajouté, ou alerte dite s'il n'est pas tarifé | PASS : alerte « Pose affleurante : aucun kit de fixation tarifé au catalogue — ligne non ajoutée. » (catalogue démo : id 8 « Kit fixation toiture » 450, nom non reconnu ; id 105 prix 0) | test …test_48_sur_48_ni_structure_ni_socle_et_le_kit OK (assert kit = nb affleurants) | dv11.json |
| mixte 40 affleurants + 8 au sol : structure/socles pour les 8 seuls | non jouable en direct (blocage) | test …::test_40_affleurants_et_8_au_sol OK | tests.log |
| PDF client identique aux lignes | PASS : page 2 du PDF /proposal du devis 11, ni socle ni structure | — | l63-captures/devis/ACAL927-c1-p1.png |
| sans affleurant : identique au bit ; lu seulement au niveau 15 | — | tests …::test_sans_affleurant_identique_au_bit_pres et …::test_le_pipeline_ne_lit_les_affleurants_qu_au_niveau_15 OK | tests.log |

## ACAL999 — PLAN_AUDIT_DEVIS — un seul résolveur base_de_production (brouillon : servi ; envoyé : rangé ; ≤14 : au bit)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| brouillon est-ouest niveau 15 : même base aux entrées et à la page publique | NON PROUVÉE EN DIRECT : cal 2 périmé (blocage) → base None, motif dit (pas de chiffre inventé) | — | dv11.json ; test test_acal_ombrage_etude_devis::OmbrageEtudeDevisTest::test_acal999_niveau_15_meme_base_aux_entrees_et_a_la_page OK |
| envoyé : relit la base rangée même après re-simulation | non jouable (re-simulation refusée) | — | tests …::test_acal999_envoye_puis_resimule_relit_la_base_rangee et BaseDeProductionSansBaseTest::test_envoye_relit_la_base_rangee_jamais_le_vivant OK |
| ≤ 14 : tout au bit | — | — | test …::test_acal999_niveau_14_rien_ne_change OK |
| lecteurs publics passent la base au moteur | — | — | test BaseDeProductionSansBaseTest::test_acal999_les_lecteurs_publics_passent_la_base_au_moteur OK |

## ACAL1195 — PLAN_AUDIT_DEVIS — étude C&I d'un brouillon niveau 15 sur la pose réelle (source « calepinage »)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| bloc production source 'calepinage' + 12 valeurs servies, sans derate | NON JOUÉE EN DIRECT (aucune simulation complète possible, blocage) | — | test test_ciq109_production_ci::TestBaseDeLaPoseCI::test_niveau_15_base_servie_passe_devant_et_production_recalculee et ::test_etudier_ci_passe_la_base_en_calepinage_sans_derate_ni_serie OK |
| base changée → brouillon recalculé | — | — | test …::test_base_changee_change_l_empreinte_meme_base_ne_recalcule_pas OK |
| ≤ 14 / non brouillon figé : inchangé à l'octet | — | — | tests …::test_niveau_14_chemin_d_aujourd_hui et ::test_devis_envoye_garde_son_bloc_fige OK |
| base absente : bloc rangé gardé, motif dit | — | — | test …::test_acal1195_base_absente_garde_le_bloc_range_et_dit_le_motif OK |

## ACAL1196 — PLAN_AUDIT_DEVIS — pas de vue 3D publique d'un brouillon à conception rapide non vérifiée
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| brouillon + calepinage « rapide » : roof_layout null sur /public/proposal/<token>/data/ | PASS : devis 15 (cal 16) → null | PASS : devis 22 (cal 17) → null | l63d/pub15.json, pub15b.json |
| motif journalisé | non visible (journal de pile) | — | test test_acal_liste_blanche_3d_publique::ListeBlanche3DPublique::test_acal1196_vue_publique_brouillon_rapide_roof_layout_null (assertLogs « conception rapide non vérifiée » + null) OK |
| servie une fois vérifiée par une personne | PASS : cal 14 enregistré (layout POST If-Match) → « complet », roof_layout servi (dict result, scenario) | PASS : cal 15 idem | pub15c.json ; test …::test_acal1196_brouillon_rapide_sans_vue_3d_puis_servie_une_fois_verifie OK |
| devis envoyé garde sa vue même rapide | PASS : devis 23, jeton client → roof_layout servi | PASS : devis 24 → servi | test …::test_acal1196_devis_envoye_garde_sa_vue_meme_rapide OK |
| rendu navigateur de la page publique apps/web | à jouer sur le poste | — | apps/web ne tourne pas sur la pile |

## ACAL1000 — PLAN_AUDIT_DEVIS — dry-run « regles_calcul_ecarts_dryrun --niveau 15 » : écarts par devis, aucune écriture
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| liste par devis : référence, statut, changera, figure, avant, après, écart | PASS : en-tête exact ; DEV-202612-0005 brouillon « changera oui », prod_kwh 232→53575, eco_s_ann 377→10563, eco_a_ann 377→17521 | PASS : même devis passé « envoye », --detail → « changera non », mêmes figures | l63d/dry1.txt, dry2.txt |
| aucune écriture | PASS : empreinte (updated_at, regles, statut, total, etude_params) des devis 11/22/23/24 identique avant/après | PASS : idem | l63d/snap_*.txt ; tests ReglesCalculDryrunCommandeTests::test_niveau_15_bloc_recalcule_changera_et_aucune_ecriture et ::test_sortie_et_aucune_ecriture OK |
Note : mes 4 devis ont été mis au niveau 14 le temps du dry-run, puis remis au 15 (devis 11 remis brouillon). « après » vient du repli ville (PVGIS bloqué par le proxy).

## ACAL1201 — PLAN_AUDIT_DEVIS — pompage : m³/jour de la pose réelle au niveau 15, besoin inchangé, envoyé figé
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| niveau 15 : m³/jour lu de la pose, besoin inchangé | NON JOUÉE EN DIRECT (aucune simulation possible, blocage ; pas de lead agricole simulé) | — | test test_agr123_rafraichir_pompage::PoseReellePompageTests::test_niveau_15_m3_jour_de_la_pose_besoin_inchange OK |
| envoyé : garde son m³/jour après re-simulation | — | — | test …::test_envoye_garde_son_m3_jour_apres_re_simulation OK |
| ≤ 14 : dérivées et empreinte identiques | — | — | test …::test_niveau_14_derivees_et_empreinte_identiques OK |

## ACAL1222 — PLAN_AUDIT_DEVIS — libellé du format complet résidentiel (D-AMOT-8)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| la fenêtre « Générer le PDF » dit « Devis premium — options, analyse, garanties » | PASS : DEV-202612-0005 (Playwright, front 4173 sur a7135ffff9) | PASS : DEV-202612-0009 | l63-captures/devis/ACAL1222-c1-p1.png, ACAL1222-c1-p2.png ; vitest src/pages/ventes/DevisListPdfCi.test.jsx 4/4 (lancé dans /home/user/wt/l63/frontend, même SHA, ma copie de travail n'a pas de node_modules) |
| aucun reste de l'ancien libellé dans cette fenêtre | FAIL HORS PÉRIMÈTRE : la même fenêtre affiche encore « …sinon le PDF garde ses 3 pages. » (frontend/src/features/ventes/previewPdf.js:17), alors que le PDF du devis 22 fait 4 pages | idem sur DEV-202612-0009 | captures ci-dessus ; ce texte est figé par LeadDevisPanelSorties.test.jsx:466 et DevisPdfDialog.noteCalcul.test.jsx:208 → hors de mes fichiers, non corrigé |

## À jouer sur le poste
- ACAL999, ACAL1195, ACAL1201 et la passe 2 d'ACAL927 : il faut d'abord `mode_meteo`/`fenetre_annees` de la société (refusé ici, voir blocage) ; ensuite simulation sur la vraie météo PVGIS (bloquée ici par le proxy) ou par Celery.
- ACAL1196 : rendu navigateur de la page publique apps/web (avec et sans vue 3D).

## Amendements proposés (je n'ai pas modifié le plan)
- ACAL927/999/1195/1196/1201, clause « forcé au niveau 15 tant qu'ACAL1001… » : dépassée, le niveau 15 est déjà le niveau courant (REGLES_COURANTES = REGLES_POSE_REELLE_2111, apps/ventes/domain/regles_calcul.py:260). Source : D-ACAL-181 (05/12/2026, migration 0165). Amendement daté du 20/12/2026.
- Clauses « un devis envoyé reste inchangé » : à lire avec D-ACAL-263 (15/12/2026), qui passe aussi les devis envoyés/expirés au 15 (test test_regles_calcul_nouveaux_rendus::Bascule15EnBaseTests::test_devis_envoye_releve_au_15). « Inchangé » veut désormais dire « relit la base rangée », pas « reste au niveau 14 ».
- ACAL1000 : la preuve prévue sur une copie anonymisée de la production est interdite ici ; la remplacer par des données de démonstration inventées plus les deux tests de la commande.
- ACAL1222 : le test s'appelle frontend/src/pages/ventes/DevisListPdfCi.test.jsx, pas DevisList.test.jsx. Ajouter le jumeau previewPdf.js:17 (« garde ses 3 pages ») avec ses deux tests, ou ouvrir une tâche dédiée.

## Corrections
Aucune. Aucun FAIL dans le périmètre de mes fichiers ; aucun commit, tête = a7135ffff9.

# Lane 02 deploy-param-gen — fragment (branche lot63/preuves-deploy-param-gen, HEAD a7135ffff9, aucun commit : aucun FAIL réel)

## ACAL902 — PLAN_AUDIT_DEPLOY — lexique (Voc, Vmp, Isc, DC/AC)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| entrées Voc/Vmp/Isc/Ratio DC/AC, une phrase sans chiffre | PASS (demo_admin) | PASS (demo_resp, recherche par libellé long) | ACAL902-c1-p1.png, -p2.png |
| ordre alphabétique (46 termes) | PASS | PASS | lecture écran |
| accès rail vers /aide/lexique | non joué (code Rail.jsx l.267, testid cal-rail-lexique) | | LexiquePage.test.jsx non lu |

## ACAL1287 — PLAN_AUDIT_DEPLOY — specs acal10 / acal
NON TERMINÉ. acal10 lancé sur la pile : 411 PASS ; 401, 402, 418, 421, 424, 425, 431, 433, 459, 460 FAIL ; 472 interrompu. Causes non analysées une à une ; contexte connu : clé MapTiler absente, Overpass injoignable, PVGIS bloqué. acal.spec.js non lancé. Fichiers d'enregistrement écrits par les specs supprimés (non commités).

## ACAL1351 — PLAN_AUDIT_DEPLOY — lectures lentes sans toast d'expiration
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| pret-a-envoyer retardé 40 s : aucun toast « La connexion a expiré » (échantillons 5..55 s), réponse 200 à 40,9 s, état d'attente propre (squelette) puis « 14 contrôles sur 22 sont bons » | PASS (calepinage 14, lecture seule) | non joué | captures retirées (>150 Ko, dialogue de bienvenue visible) |
| sans l'option, le toast reste | contrôle live non concluant (requêtes annulées côté client à 20,7 s sans toast, lecture /crm/leads idem) | | test axiosVX55Timeout.test.mjs « ACAL1351 : silencieuxExpiration coupe… » (assertion lue : l'option précède toastError, regex sur le source, timeout global 20 s) : node --test 24 pass / 0 fail |
| pret-a-envoyer et design-context posent option + 60 s | | | même fichier, 2e test ACAL1351 (regex sur simulation.js et calepinageApi.js) |

## ACAL571 — PLAN_AUDIT_PARAMETRES — zone de serrage
| clause | passe 1 (produit L2-Module Test 1) | passe 2 (L2-Module Test 2, demo_admin) | preuve |
|---|---|---|---|
| champs step="any" | PASS | PASS | |
| zone sans source refusée (409 + message) | PASS | PASS | ACAL571-refus-p1/p2.png |
| avec source : 201, relue après rechargement (345/415 ; 306/334) | PASS | PASS | ACAL571-relu-p1/p2.png |
| champ vidé : non envoyé, jamais 0 | PASS | non rejoué | corps PATCH vu |
Note : le serveur n'accepte que des entiers (« Un nombre entier valide est requis » sur 300.5) alors que l'écran accepte des décimaux : à trancher. Alerte doublée à l'écran (« Source de la zone de serrage… » + « Serrage source… »). demo_resp reçoit « Réservé à l'administrateur ». DonneesSection.test.jsx non lu.

## ACAL669 — PLAN_AUDIT_PARAMETRES — résistance d'isolement minimale
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| vide par défaut, step any | PASS | | ACAL669-refus0-p1.png |
| 1 enregistré, relu « 1.00 » | PASS | 0,01 PASS | |
| 0 et 5000 / −1 et 1000,5 refusés, message sous le champ | PASS | PASS | |
| 1000 accepté, vide restauré | PASS | PASS | |
Écriture sur réglage société effectuée (valeur remise à vide). NULL des autres sociétés et tests_validation.py non vérifiés.

## ACAL1202 — PLAN_AUDIT_GENERATEUR — ligne plan d'irradiation (non jouée à l'écran)
Pas de devis agricole monté dans la pile. Test : generator/PanneauAgricole.test.jsx « plan des panneaux : pose, référence avec motif lue dans plan_reference, rien sans la clé » (assertions lues : texte exact pose / référence+motif / repli / absente = null). vitest : 46 passed.

## ACAL1216 — PLAN_AUDIT_GENERATEUR — économie d'exemple (non jouée à l'écran)
Test : DevisGeneratorEstimationExemple.test.mjs (QJR35, ACAL1204) ; vérifie sur le source la puce « exemple » et la dérivation, pas l'absence de 9 160 MAD à l'écran. node --test : 24 pass / 0 fail (avec axiosVX55Timeout). Clause « renseignez la facture hiver/été » non vue.

## À jouer sur le poste
ACAL1287 (MapTiler, Overpass, PVGIS), ACAL1351 passe 2 et contrôle « sans option », ACAL1202 et ACAL1216 à l'écran (devis agricole, lead sans facture).
## Amendements proposés
ACAL1216 : résolu par AGEN11/AGEN13 (PLAN_AUDIT_GENERATEUR.md l.247, decisions.yml ~l.5199) — à dater après lecture à l'écran.
## Corrections
Aucune (pas de gunicorn 8102 démarré).

# Lot 63 — preuves, lane 04 moteur-transverse

Base `a7135ffff9`. La branche `lot63/preuves-moteur-transverse` n'a aucun commit : aucun FAIL réel n'a été trouvé. Les données sont inventées : leads MT-Alpha 4, MT-Beta 7, MT-Gamma 8, MT-Delta 9, MT-Epsilon 17, MT-Zeta 25 et MT-Eta 26 ; devis 6, 7, 8, 12, 16, 25, 26 et 27 ; calepinages 22 et 23. Les captures sont dans `captures/moteur-transverse/`. Aucun réglage partagé de la société n'a été écrit (consigne orchestrateur respectée). Les niveaux 14 et 15 n'ont été posés que sur MES devis (25, 26 et 8), puis les devis 25 et 26 sont revenus au niveau 15.

## ACAL1221 — MOTEUR — CGV « barème national » aux nouveaux rendus
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Puce CGV « Tarifs de référence : barème national de référence » | PASS : devis 6, CGV p.4 | PASS : devis 7 | ACAL1221-1-p1.png, ACAL1221-1-p2.png |
| 2. Brouillon rendu deux fois : même rendu | PASS : devis 7, deux PDF identiques à l'octet | — | `test_quote_engine_documents.py::CgvTousFormatsHtmlTests::test_acal1221_brouillon_rendu_deux_fois_meme_rendu` |
| 3. Un devis envoyé garde l'ancien rendu | remplacée : le devis 8 (envoyé, non signé) montre la nouvelle puce, comme le veut D-ACAL-194 | — | voir Amendements. Cas signé : `test_regles_calcul_nouveaux_rendus.py::ReglesCalculTests::test_d_acal_194_un_devis_signe_garde_le_rendu_sous_lequel_il_a_ete_signe` |

## ACAL1218 — MOTEUR — une seule économie, facture avec = sans − économie
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. facture_avec = facture_sans − économie | PASS : devis 6, 18 001 − 12 672 = 5 329 | PASS : devis 7, 9 977 − 8 062 = 1 915 | ACAL1218-1-p1-page1.png, ACAL1218-1-p1-page4.png, ACAL1218-1-p2.png |
| 2. Brouillon rendu deux fois : même rendu | PASS : devis 7 identique | — | `test_qjr157_facture_actuelle.py::UneSeuleEconomieAvecBatterieTests::test_acal1218_brouillon_rendu_deux_fois_meme_rendu` |
| 3. Un devis envoyé garde l'ancien rendu | remplacée : le devis 8 envoyé suit le rendu du jour (14 400 − 11 159 = 3 241) | — | D-ACAL-194 |
| 4. Dry-run des écarts | non jouée : aucune commande trouvée | — | — |

## ACAL1033 — MOTEUR — une page sans ancrage : aucune économie inventée
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Une page au niveau 15 sans facture : pas de vignette « Économie annuelle » | PASS : devis 12, et devis 25 (7,1 kWc / 10 904 kWh/an / 10 437 MAD/kWc ; « conomi » apparaît 0 fois) | PASS : devis 16 | ACAL1033-1-p1.png, ACAL1033-1-p2.png |
| 2. Avec une facture : vignette présente | PASS : devis 6, 12 672 MAD/an | PASS : devis 8, 11 159 MAD/an | ACAL1033-2-p1.png, ACAL1033-2-p2.png |
| 3. Le PDF complet est inchangé | PASS : devis 12, texte identique aux niveaux 14 et 15 | PASS : devis 16, idem | `test_quote_engine_amot20_onepage_dernier_bloc.py::OnepageSansAncrageTests::test_niveau_15_pdf_complet_identique` |
| 4. Niveau 14 : vignette gardée | remplacée : les devis 12 et 16 l'omettent aussi au niveau 14 (D-AGNR-6 / ACAL1220) | — | `OnepageSansAncrageTests::test_niveau_14_brouillon_sans_consommation_aucune_economie` |
| 5. Douze factures réelles : HTML inchangé | test | — | `OnepageSansAncrageTests::test_acal1033_douze_factures_reelles_html_inchange` |

## ACAL973 — MOTEUR — le productible du calepinage enregistré, dans le PDF comme sur la page publique
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Base calepinage simulée : 98 576 kWh et annexe « calepinage enregistré » | à jouer sur le poste : aucun devis n'a de simulation (motif servi « aucune simulation du calepinage » ; PVGIS bloqué par le proxy) | — | `test_dimensionnement_exemples.py::ExemplesFondateurTest::test_acal973_annexe_nomme_le_calepinage_enregistre`, `::test_acal973_build_quote_data_niveau_15_imprime_la_pose_et_nomme_le_calepinage` |
| 2. Sans base : chemin ville, et l'annexe ne parle pas de calepinage | PASS : devis 25 Marrakech, 7,1 × 1651 × 0,9302 = 10 904 kWh imprimés ; annexe « ≈ 1 536 kWh par kWc et par an à Marrakech (donnée PVGIS) » | PASS : devis 16 Rabat, 4,26 × 1630 × 0,9302 = 6 459 kWh | d25b.all.txt, d16full.all.txt |
| 3. PDF = page publique à 1 kWh près | PASS : devis 26 Agadir, PDF 14 306 = bloc 14 305,99 = public 14 306 | PASS : devis 6 Casablanca, PDF 8 929 = bloc 8 929,22 = public « avec » 8 929 | `::test_acal973_pdf_egal_page_publique_a_un_kwh_pres` |
| 4. Niveaux 14 et 15 : même texte quand la base est absente | PASS : devis 26, texte identique | PASS : devis 25, texte identique | — |
| 5. Envoyé puis calepinage re-simulé : chiffre servi inchangé | à jouer sur le poste : il faut une simulation | — | `::test_acal973_envoye_puis_calepinage_resimule_toujours_98576_sur_le_chemin_servi` |
| 6. Rendu deux fois : même rendu | PASS : devis 26 identique | — | — |

## ACAL865 — TRANSVERSE — « Prêt à envoyer ? » en tête de l'étape Électrique (guidé)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Le panneau est en tête de l'étape Électrique (guidé) | PASS : calepinage 22, « Étape 3 sur 5 — Le raccordement », puis « Prêt à envoyer ? » | PASS : calepinage 23 | ACAL865-1-p1.png, ACAL865-1-p2.png |
| 2. n = nombre_bloquants + nombre_a_regler, un seul compte à l'écran | PASS : l'API `?etape=electrique` sert 0 + 4 ; l'écran dit « 4 points à régler » ; « à régler » n'apparaît qu'une fois | PASS : calepinage 23, idem (0 + 4 = 4) | — |
| 3. Lignes de 44 px minimum, avec libellé, valeur_texte, « ? » et « Régler » | PASS : 4 oranges, hauteurs 52, 68, 68 et 52 px ; les infos mesurent 56 à 73 px | PASS : idem | — |
| 4. « Régler » pousse `?onglet=<cible.onglet>` | PASS : `materiel_designe` mène à `?onglet=materiel-electrique` (champ vide, donc non poussé) | PASS : idem sur le calepinage 23 | — |
| 5. info = valeur sans pastille ni Régler | PASS : `orientation_mppt` « Aucun point relevé », « ? » sans Régler | PASS | — |
| 6. Les ok sont repliés ; « Prêt à envoyer » à zéro | non visible : aucun contrôle ok, aucun calepinage prêt | — | `frontend/src/features/calepinage/atelier/Rail.test.jsx`, cas « ACAL865 — tout ok ⇒ « Prêt à envoyer »… » et « ACAL865 — un orange électrique ⇒ UN seul « 1 point à régler »… » (assertions lues) |
| 7. Aucun prix affiché | PASS : aucun MAD dans le panneau (capture) | PASS | — |
| 8. Mode expert : onglet Verdict inchangé | non jouée | — | — |

## ACAL911 — TRANSVERSE — est-ouest : deux faces posées, jamais la pente du toit
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. orientation_du_pan lit la pose et non le toit | PASS : 12E+8W, 15°, az. 90 sur un toit 22°/180 ; faces E 90° et W 270°, 15°, parts 0,6/0,4, source « pose » | PASS : 6E+10W, 10°, az. 100 sur 30°/200 ; faces 100°/280°, parts 0,375/0,625 | shell |
| 2. Sans faces déclarées : ½/½ et hypothèse dite | PASS : hypothese true | — | `test_acal_est_ouest_deux_jambes.py::DeuxJambesTest::test_repli_moitie_avec_avertissement` (non lu) |
| 3. Devis créé du layout : deux pans et deux zones d'étude, jamais « 22° Sud » | PASS : devis 25, pans « face est » 15° 90° (6 modules) et « face ouest » 15° 270° (4) ; zones tilt 15, az. −90/90 | PASS : devis 26, 10° à 100°/280° ; zones az. −80/100 | shell |
| 4. Libellé d'annexe d'orientation | non visible : le /proposal résidentiel n'a pas d'annexe d'orientation | — | `test_acal_orientation_pose.py::OrientationPoseeTest::test_annexe_client_branche_zones_lit_la_pose` (assertion non lue) |
| 5. Étude bancable, dry-run `acal_dryrun_orientation` | non jouée | — | `OrientationPoseeTest::test_dry_run_compare_l_annexe_sans_pans_geometry` (non lu) |
| Constat | sans base simulée, la production imprimée ne dépend pas de l'orientation : devis 25 est-ouest 10 904 = devis 27 sud 22° 10 904 | — | — |

## ACAL901 — TRANSVERSE — compatibilité du matériel servie avec ses raisons
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Compatible | PASS : (31, 16) compatible | PASS : (31, 26, batterie 34) compatible/compatible | shell |
| 2. Incompatible avec sa raison | PASS : (32, 16, batterie 34) batterie_onduleur incompatible, « cet onduleur ne prend aucune batterie… » | PASS : paire 32/23 | shell |
| 3. Fiche vide : inconnu, en nommant les champs manquants | PASS : batterie 195, « tension nominale inconnue… complétez la fiche » | — | `test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_acal901_fiche_vide_nomme_chaque_champ_manquant` (lu) |
| 4. Id inconnu ou autre société : inconnu | PASS : onduleur 99999, « onduleur introuvable dans le catalogue de la société » | PASS : société 2, inconnu des deux côtés | — |
| 5. Réserve relayée telle quelle | aucun cas réel | — | `::test_reserve_relaye_tel_quel` (lu) |
| 6. Ligne orange à l'écran | à jouer sur le poste : la preuve passe par ACAL906 | — | — |

## ACAL2021 — TRANSVERSE — la pastille dit la puissance de la conception
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. API : kwc de la conception, jamais celui du devis | PASS : lead 9 sert kwc 9,23 et devis.kwc 6,39 | PASS : lead 4 sert 5,68 | `test_pv78_conception_lead.py::ConceptionPourLeadTest::test_kwc_de_la_conception_jamais_celui_du_devis` (lu) |
| 2. Sans conception : null, jamais supposé | PASS : lead 17, kwc null, pastille absente | — | ACAL2021-2-p2.png, `::test_sans_conception_kwc_nul_jamais_suppose` (lu) |
| 3. Société : une autre ne remonte pas | PASS : lead 4 vu d'une autre société donne None | — | shell |
| 4. La fiche lit la conception (21,6) | remplacée : l'écran dit « 6,39 kWc devisés » (lead 9) et « 5,68 kWc devisés » (lead 4), conformément au lot 51 | — | ACAL2021-1-p1.png, ACAL2021-1-p2.png, `::test_lot51_devis_brouillon_porte_sa_puissance_pas_celle_de_la_conception` (lu) |

## À jouer sur le poste
- ACAL973, clauses 1 et 5 : il faut une simulation du calepinage. PVGIS est bloqué par le proxy et il n'y a pas de Celery.
- ACAL901, clause 6 : la ligne orange à l'écran dépend d'ACAL906.
- ACAL911, clause 5 : étude bancable et dry-run non joués.
- ACAL865 : l'état « Prêt à envoyer », les ok repliés et le mode expert demandent un calepinage complet (norme électrique, matériel, simulation). La norme électrique vit dans les réglages partagés de la société, auxquels je ne touche pas (consigne).

## Amendements proposés (le plan n'est pas modifié)
- ACAL1221 et ACAL1218, clause « l'envoyé garde son rendu » : à remplacer par « seul un devis envoyé ET signé électroniquement avant RETRAIT_COUPURES_LE garde son rendu ». Source : D-ACAL-194 (05/12/2026).
- ACAL1033, clause « niveau 14 inchangé » : en une page résidentielle, l'omission vaut aussi avant le niveau 15. Source : D-AGNR-6 / ACAL1220 (15/12/2026). Autre point : le code n'a pas de vignette « panneaux », donc la clause ne doit citer que Puissance, Production annuelle et Prix par kWc.
- ACAL2021, clause « la fiche lit 21,6 » : si un devis non accepté existe, la pastille dit devis.kwc « devisés ». « conçus » s'emploie sans devis, « vendus » seulement pour un devis accepté. Source : lot 51, commit 39ea32a1c8 (20/12/2026).
- ACAL911, clause « libellé d'annexe » : sans objet en résidentiel, car l'annexe d'orientation n'existe qu'en C&I (`ci_h_base_pvgis`).

## Corrections
Aucune : pas de FAIL réel, donc ni commit ni push.

## Notes hors périmètre
- ACAL1220 / règle 5 : le devis 25 (niveau 15, sans facture, sans conso) rendu en premium avec `?include_etude=1` imprime « ÉCONOMIES ESTIMÉES / AN 11 449 MAD – 14 324 MAD » et « ÉCONOMIES MENSUELLES ESTIMÉES ». Ce sont des économies sans ancrage. Sans `include_etude`, aucun chiffre n'est imprimé.
- from-layout sans raccordement choisit un onduleur triphasé, avec l'avertissement « Imp 17,6 A > 13,5 A » (Canadian 710 W / Huawei 10 kW Tri).
- Un dialogue d'accueil (welcome-moment) couvre l'atelier du calepinage. Pour la capture, il a été retiré du DOM, sans clic ni préférence enregistrée.

# Lot 63 — preuves en direct, groupe chantiers-stock (lane 01)

Branche `lot63/preuves-chantiers-stock` (tête a7135ffff9, aucun commit : aucun FAIL réel). Données inventées, sociétés `l1-soc-a` / `l1-soc-b` (créées pour la lane, seules touchées). Aucun réglage partagé (ParametresCalepinage) écrit ; seul `recette_isolement_min_mohm` a été écrit, sur MES deux sociétés. Captures : `captures/chantiers-stock/`.

## ACAL1172 — PLAN_AUDIT_STOCK — kit de fixation toiture inclinée semé sans prix
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| seed_catalogue crée UN KIT-FIX-INCL, prix 0, stock 0, catégorie « Structures & fixation » | PASS (l1-soc-a, 2 exécutions, 1 produit) | PASS (l1-soc-b) | shell ORM |
| rejoué sans doublon, catégorie stable | PASS | PASS | idem |
| produit de même nom déjà présent (77/50/3) intact, pas de KIT-FIX-INCL | PASS (société c) | — | shell ORM |
| /stock affiche « prix à renseigner » | PASS demo_admin | PASS l1_admin_a | ACAL1172-catalogue-p1/p2.png |
| jamais chiffré automatiquement par le devis | PASS `_has_price`=False, `_kit_de_fixation`=None (3 sociétés) | idem | shell |
| clause « test nommé » (mutant : table CATEGORIE_IMPOSEE retirée) | non rejouée | | à nommer : `apps/stock/test_agr620_sku_pompage.py::SkuPompageTests::test_seed_deux_fois_quatre_sku_sans_doublon_ni_prix_touche` (assertion lue seulement en tête, pas en détail) |

## ACAL589 — PLAN_AUDIT_CHANTIERS — plan de pose lisible hors ligne par le technicien
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| GET chantiers/<id>/plan-pose/ : svg + empreinte, sans montant | PASS (chantier 2, calepinage 11) | PASS (chantier 3, cal. 12) | API |
| chantier sans calepinage : svg null + motif « aucun calepinage retenu… » | PASS | PASS (UI) | ACAL589-sans-calepinage-p2.png |
| autre société : 404 | PASS | | API |
| onglet Plan de « Ma journée » : plan affiché | PASS | PASS | ACAL589-plan-en-ligne-p1/p2.png |
| hors ligne : « Données hors-ligne, dernière synchro à 15:50 », plan toujours affiché | PASS | PASS | ACAL589-plan-hors-ligne-p1/p2.png |
| zoom au pincement | non vu | | à jouer sur le poste (écran tactile réel) |
| nombre de requêtes de ma-tournee inchangé | non vu en direct | | test à nommer `tests_aud324_n1_dispatch.py::test_ma_tournee_compte_fixe` (non lu) |

## ACAL597 — PLAN_AUDIT_CHANTIERS — points de pose du calepinage dans la checklist du chantier
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 8 étapes du modèle puis `cal_systeme_fixation` puis `cal_chaine_N`, non cochées | PASS (chantier 2 : 10 lignes ; chantier 6 : 12 lignes, 3 chaînes MPPT 1/1/2) | PASS (chantier 3 : 10 lignes) | API checklist |
| relecture sans doublon | PASS | PASS | API |
| sans calepinage : checklist d'aujourd'hui (8 lignes) | PASS (ch. 4) | PASS (ch. 5) | API |
| garde « checklist complète » exige aussi les points cal_ | PASS (8/12 = 67 %, garde nomme Système de fixation + 3 chaînes ; 12/12 = 100 %, garde None) | | API + `_gate_check_checklist` |
| calepinage modifié ensuite : checklist inchangée | PASS (systeme_fixation retiré ensuite, 12 lignes identiques) | | API |
| cochage visible côté chantier | PASS | PASS (2/10 = 20 %) | ACAL597-checklist-p1/p2.png (fil du chantier) |
| libellé tronqué à 120 car. | non vu (libellés de 69 à 117) | | `tests_acht78_propagation_checklist.py::...::test_items_cal_apres_les_etapes_du_modele` (assertion lue : `len(items[4][1]) == 120`) |
| chantier clôturé/réceptionné intact | non rejoué | | à jouer |

## ACAL670 — PLAN_AUDIT_CHANTIERS — isolement jugé contre le seuil société
Seuil société A = 1 MΩ, B = 5 MΩ (via /parametres/update/).
| clause | passe 1 (A) | passe 2 (B) | preuve |
|---|---|---|---|
| mesure < seuil, isolement_ok saisi vrai ⇒ faux, résultat non conforme | 0,5 ⇒ False / non_conforme ; 0,99 ⇒ False | 3,0 ⇒ False / non_conforme | API recettes-commissioning |
| mesure ≥ seuil (inclusif) ⇒ vrai, saisi faux ignoré | 1,0 ⇒ True ; 250 ⇒ True | 5 ⇒ True ; 800 (faux saisi) ⇒ True | idem |
| pas de mesure : la saisie reste | True gardé, en_cours | | idem |
| seuil absent : la saisie reste | | seuil remis à null, 0,1 + vrai ⇒ True | idem |

## ACAL903 — PLAN_AUDIT_CHANTIERS — bouton « Plan de pose (PDF) » sur la fiche chantier
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| bloc calepinage porte `plan_pose_pdf_url`, lien 3D inchangé | PASS | PASS | API |
| clic ⇒ PDF téléchargé (200, application/pdf) | PASS `calepinage-11-…pose.pdf` | PASS `calepinage-12-…pose.pdf` | ACAL903-bouton-pdf-p1/p2.png |
| PDF lu en image : plan A3, échelle, légende, chaînes, sans prix | PASS (p1 vu en PNG) | PDF produit, non relu | pdftoppm |
| bloc absent sans calepinage | PASS (null chantiers 4 et 5) | | API |
| autre société : 404 | PASS | | API |
| refus serveur affiché sous le bouton | non rejoué en direct | | `CalepinageRetenuCard.test.jsx` « un refus du serveur s'affiche sous le bouton » (lu : attend `acal903-erreur-pdf`) |

## ACAL663 — PLAN_AUDIT_STOCK — champs électriques de la fiche produit
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| module : 144 « Cellules en série » enregistré (144), champ voisin vide reste null | PASS (produit 214, fiche_technique.cellules_serie = 144, coeff Isc None) | PASS (produit 403) | ACAL663-fiche-module-p1/p2.png |
| vide jamais 0 | PASS (None en base) | PASS | ORM |
| MPPT indépendants Oui/Non/non renseigné ; liste SKU optimiseur ; onduleurs | non rejoué (le champ n'est pas un `<select>`, script non adapté) | | `FicheChampsElectriques.test.jsx` (assertions lues : `'oui'` ⇒ true, `'__none'` ⇒ null, SKU « ONDU-1, ONDU-2 » ⇒ tableau, vide ⇒ null) |

## À jouer sur le poste
- Zoom au pincement du plan de pose (ACAL589) ; clôture/réception d'un chantier avec checklist (ACAL597) ; widget MPPT/SKU de ACAL663 à la main ; mutant de ACAL1172.

## Amendements proposés
Aucun.

## Observations (hors périmètre, non modifiées)
- Le PDF de plan de pose dessine les points d'ancrage et les rangs (R1, R2) mais pas de rectangle « Module posé » pour mes calepinages générés ; le pied de page dit « depuis le date non enregistrée » quand la date de verrouillage manque. À vérifier sur un calepinage réel.
- Carte « Calepinage retenu » : kWc et modules affichés « — » pour mes devis de test.

## Corrections
Aucune (aucun FAIL réel, aucun commit).
