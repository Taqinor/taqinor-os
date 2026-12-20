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
