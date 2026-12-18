# Lot 31 — PDF, annexes et devis lié : un jugement par tâche

Branche `cloud/lot31-pdf-devis-lie`, partie d'`origin/main` (441afbae). 27 tâches du plan
`docs/plans/PLAN_AUDIT_CALEPINAGE.md`. Aucune coche posée, plan non modifié, aucun code produit modifié.

## Comptes

| Verdict | Nombre | Tâches |
|---|---|---|
| Prouvée par test nommé | 14 | ACAL590, 591, 834, 1003, 1713, 1656, 1719, 1744, 2066, 1417, 1709, 1957, 2055, 2078 |
| Prouvée par test ajouté | 10 | ACAL1008, 1322, 1721, 1928, 1935, 922, 1006, 1952, 1955, 1439 |
| Défaut réel, non corrigé | 1 | ACAL1755 |
| Texte périmé | 2 | ACAL1720, 1951 |

## Comment les tests ont été exécutés (à lire avant de se fier aux « vert »)

- Pas de CI de PR sur cette branche (consigne de l'orchestrateur : branche poussée seule, la CI de sa PR unique juge).
- Tests serveur : exécutés ici sur un Postgres 16 local, avec une base de test créée **depuis les modèles, sans
  rejouer les migrations** (ni RunSQL, ni RLS, ni déclencheurs). 27 modules cités dans ce rapport : 841 tests verts
  (`Ran 842`, la seule erreur étant un libellé de module mal tapé par moi, rejoué ensuite : `core.tests.test_electrique_schema`,
  82 tests verts). La CI reste la seule exécution avec migrations.
- Pas de MinIO ici : le magasin d'octets d'ACAL1322 est simulé ; aucun PDF réel n'a été rendu ni regardé.
- Tests d'écran : vitest sur les fichiers touchés (221 tests verts) et sur `ToitureDesign.calepinage.test.jsx` +
  `useAtelierBoot.test.js` (150 tests verts).
- Chaque test ajouté a été vu ROUGE sur un mutant du code visé, puis le code a été restauré (colonne « Mutant »).
- Chemins : `C/` = `backend/django_core/apps/calepinage/tests/`, `V/` = `backend/django_core/apps/ventes/tests/`,
  `F/` = `frontend/src/features/calepinage/`.

## PDF et annexes

| Tâche | Verdict | Test nommé | Remarque |
|---|---|---|---|
| ACAL590 | Prouvée par test nommé | `C/test_cal211_plan_pose.py::FeuilleDePanTest::test_deux_chaines_deux_teintes_six_numeros_deux_fleches` ; `::test_acal590_rendre_plan_pose_pdf_place_la_page_a4_apres_les_a3` ; `::test_acal590_feuilles_de_pans_pose_le_pied_a_empreinte` | À voir : lisibilité de la feuille imprimée. |
| ACAL591 | Prouvée par test nommé | `C/test_cal211_plan_pose.py::DistancesAuxRivesTest::test_quatre_cotes_egales_aux_marges_d_un_module_portrait` ; `::FeuilleCoteeTest::test_acal591_svgs_de_pans_transmet_les_zones_du_document` | — |
| ACAL834 | Prouvée par test nommé | `C/test_calx297_rapport_etude.py::PompageTest::test_acal834_hmt_saisie_imprimee_sous_son_libelle` ; `::EndpointRapportEnBaseTest::test_acal834_post_pompage_puis_pdf_imprime_la_section` | Texte à revoir : la mention « (nom, insuffisant) » est contredite par D-ACAL-246. PDF réel non rendu. |
| ACAL1003 | Prouvée par test nommé | `C/test_acal_parite_compte_modules.py::LivrablesCommeLeDevisTest::test_acal1003_planche_dxf_plan_cablage_meme_compte_pose_orientation` ; `::test_acal1003_azimut_absent_du_pan_pose_lu_comme_le_devis` ; `::EmpreintesPlancheTest::test_acal1003_document_a_azimut_au_bit_pres` ; `C/test_cal174_endpoints_planche.py::EndpointsPlancheTest::test_acal1003_planche_servie_imprime_le_vrai_nombre_sans_positions` | Le défaut d'orientation noté au lot 26 est corrigé. Reste à trancher : pente d'un toit plat sans inclinaison saisie (D-ACAL-149). |
| ACAL1008 | Prouvée par test ajouté | `V/test_acal_liste_blanche_3d_publique.py::ListeBlanche3DPublique::test_acal1008_vue_publique_brouillon_rapide_sans_parametres_site` (ajouté) ; existants `C/test_cal171_planche.py::ConceptionRapideTest::test_planche_refusee_puis_acceptee_une_fois_verifiee`, `::test_annexe_du_site_omise` | Mutant : statut comparé à une autre valeur ⇒ rouge. Texte périmé : l'annexe du site n'est omise que pour un devis BROUILLON. |
| ACAL1322 | Prouvée par test ajouté | `C/test_calx326_pack_etendu.py::RapportRemisEnBaseTest::test_acal1322_rapport_remis_a_l_empreinte_du_jour_puis_toit_modifie` (ajouté) | Mutant : pièce remise ignorée ⇒ rouge. Magasin d'octets simulé ; la route `POST pack-technique/` n'est pas jouée. À voir : moins de 60 s et fichier reçu à l'écran. |
| ACAL1713 | Prouvée par test nommé | `backend/django_core/core/tests/test_electrique_schema.py::LeBandeauTientDansLaPlanche::test_le_bandeau_est_replie_sur_trois_lignes_au_plus_et_se_lit_entier` ; `::LeTableauEstLaListeDesProtections::test_sans_norme_la_nomenclature_liste_panneaux_onduleur_et_coffret` ; `C/test_acal_sld_conception_reelle.py::ConceptionReelle::test_acal1713_sans_norme_la_nomenclature_servie_liste_ce_que_la_planche_dessine` | « Coffret DC » est listé sans quantité : « avec leur quantité » du texte est à trancher. |
| ACAL1656 | Prouvée par test nommé | `C/test_calx297_rapport_etude.py::ProvenanceDesPostesTest::test_acal1656_dispersion_porte_sa_source_lisible` ; `::test_poste_du_calepinage_dit_saisie_du_calepinage` ; `::AucunJargonDansLeRapportTest::test_acal1656_aucun_code_interne_sur_le_resultat_reel` | — |
| ACAL1719 | Prouvée par test nommé | `C/test_calx310_plan_cablage.py::SensDeNumerotationTest::test_la_fleche_n_a_pas_la_couleur_des_modules_plus_et_moins` ; `C/test_cal211_plan_pose.py::FeuilleDePanTest::test_la_fleche_du_plan_de_pose_est_foncee_et_la_legende_lisible` | À voir : les deux PDF de la tâche (une chaîne de 9, neuf chaînes). |
| ACAL1720 | Texte périmé | — | Voir « Textes périmés ». |
| ACAL1721 | Prouvée par test ajouté | `F/documents/PanneauDocuments.test.jsx` › « cartesGuide — la carte DXF ne promet pas une chaîne absente (ACAL1721) » › « écran guidé monté, câblage publié = … » (ajouté) ; serveur `C/test_calx314_provenance_exports.py::DxfPlanNumeroPanChaineTest` | Texte : le « Given » dit bloc `MODULE`, le code et D-ACAL-234 disent `MODULE_POSE`. |
| ACAL1744 | Prouvée par test nommé | `C/test_calx297_rapport_etude.py::HorsReseauTest::test_acal1744_tableau_mensuel_nomme_les_douze_mois` ; `::ConsommationEtSectionsOmisesTest::test_acal1744_mois_en_lettres_et_origine_traduite` ; `::test_acal1744_origine_facture_lead_rendue_profil_de_la_facture` | — |
| ACAL1928 | Prouvée par test ajouté | `C/test_calx297_rapport_etude.py::EndpointRapportEnBaseTest::test_acal1928_la_route_resultat_sert_les_pertes_manquantes_en_mots` (ajouté) ; existants `::PertesNonRenseigneesEnMotsTest` | Mutant : traduction retirée de la route ⇒ rouge (`['salissure', 'lid', 'ohmique_dc']`). Texte : le libellé réel est « Seuil bas du rapport DC/AC (onduleur sous-utilisé) », pas « Rapport panneaux / onduleur trop bas ». À voir : pages 3 et 12 du PDF. |
| ACAL1935 | Prouvée par test ajouté | `C/test_cal211_plan_pose.py::CotesDeRiveSansChevauchementTest::test_acal1935_zone_contre_la_rive_ouest_aucun_texte_hors_de_la_feuille` (ajouté) | Mutant : décalage de la cote mis à zéro ⇒ rouge (texte à −0,4 hors de la feuille). À voir : les deux PDF de la tâche. |
| ACAL2066 | Prouvée par test nommé | `C/test_calx315_presentation_compacte.py::MiseEnPagePage2Test::test_options_divergentes_kwh_de_l_option_retenue` | — |

## Devis lié et générateur

| Tâche | Verdict | Test nommé | Remarque |
|---|---|---|---|
| ACAL922 | Prouvée par test ajouté | `C/test_acal_generer_devis_portes.py::GenererDevisPortesTest::test_acal922_client_seul_sans_confirmation_question_sans_devis` (ajouté) ; existant `::test_acal922_sans_facture_ni_taille_question_puis_201` | Mutant : motif « sans lead » remplacé ⇒ rouge. Texte périmé (voir plus bas). Non fait : comparer le refus de l'assistant à son échantillon de contrat. À voir : les chiffres du rejeu. |
| ACAL1006 | Prouvée par test ajouté | `C/test_api_layout.py::ActionLayoutTest::test_acal1006_enregistrer_par_la_route_passe_rapide_a_complet` (ajouté) ; existants `C/test_services_creation.py::PorteDevisTest::test_acal1006_l_adoption_d_un_ouvert_jamais_dessine_le_marque_rapide`, `C/test_api_detail.py::DetailContratTest::test_acal1006_le_detail_sert_etat_conception_rapide_et_son_motif` | Mutant : état laissé à « rapide » ⇒ rouge. |
| ACAL1417 | Prouvée par test nommé | `C/test_acal_generer_devis_portes.py::KwcComposeDevisReelTest::test_acal1417_question_de_taille_lit_le_kwc_des_lignes_du_devis_reel` | La cause sur le lead de recette n'a jamais été rejouée par la route : à voir. |
| ACAL1709 | Prouvée par test nommé | `C/test_pret_a_envoyer.py::PretAEnvoyerRouteTest::test_acal2055_un_seul_chiffre_selon_la_creation_du_devis_par_la_route` ; `V/test_acal_resync_parite.py::ResyncParite::test_acal1709_brouillon_inchange_passe_au_niveau_courant` | La ligne verte APRÈS resynchronisation n'est pas enchaînée de bout en bout par la route dans un seul test. |
| ACAL1951 | Texte périmé | — | Voir « Textes périmés ». |
| ACAL1952 | Prouvée par test ajouté | `F/electrique/MaterielElectrique.test.jsx` › « ACAL1952 — le bloc dit le nombre d’onduleurs et la longueur de chaîne du devis, tels que servis » (ajouté) ; serveur `C/test_acal_materiel_electrique.py::MaterielRetenuParLeDevis` | Mutant : nombre d'onduleurs neutralisé ⇒ rouge. Texte périmé (voir plus bas). À voir à l'écran. |
| ACAL1955 | Prouvée par test ajouté | `C/test_acal_reviser_relie.py::SuitLeDevisEnvoyeTest::test_acal1955_deux_ouverts_dont_le_plus_recent_sur_un_brouillon_rien_ne_bouge` (ajouté) ; existants de la même classe | Mutant : garde « un seul calepinage ouvert » relâchée ⇒ rouge. |
| ACAL1957 | Prouvée par test nommé | `C/test_acal_design_context_devis.py::ApresGenererDevisTest::test_acal1957_apres_generer_devis_aucun_avertissement_sans_panneau` ; `F/atelier/useAtelierBoot.test.js` › « ACAL1957 — après generer-devis, le contexte relu porte la cible du devis » (2 tests, dont le clic réel) | À voir : le bandeau à l'écran. |
| ACAL1439 | Prouvée par test ajouté | `F/BoutonDevis.test.jsx` › « ACAL1439 (jumeau) — resynchronisation refusée par un 409 SERVI : dit dans l’encadré, aucun toast » (ajouté) ; existants « ACAL1439 — génération sans réponse… » | Mutant : garde de la réponse retirée ⇒ rouge. À trancher (réserve du lot 26) : le message réseau commun promet « Vos saisies… repartiront », faux pour une génération. |
| ACAL1755 | **Défaut réel, non corrigé** | — | Voir « Défaut réel ». |
| ACAL2055 | Prouvée par test nommé | `V/test_selector_calepinage.py::SelectorCalepinageTest::test_acal2055_le_bloc_dit_si_le_devis_est_cree_apres_le_niveau` ; `C/test_pret_a_envoyer.py::PretAEnvoyerRouteTest::test_acal2055_un_seul_chiffre_selon_la_creation_du_devis_par_la_route` | — |
| ACAL2078 | Prouvée par test nommé | `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx` › « ACAL2078 — hors Documents, le clic de la barre ouvre Documents puis lance UNE génération… » et « ACAL2078 — deux clics de la barre… » | À voir : capture de l'écran. |

## Défaut réel (non corrigé : il touche le contenu d'un document remis au client)

**ACAL1755 — le rapport d'étude dit « déjà remise au client » pour un devis jamais envoyé.**

- Entrée : un calepinage lié à un devis au statut **brouillon**, jamais envoyé ; production du devis 10 340 kWh/an,
  production simulée de la pose 15 606 kWh/an (écart +50,9 %) — la fixture de
  `C/test_acal_ecart_devis.py::EcartDevisTest` (devis créé `statut='brouillon'`).
- Attendu (D-ACAL-86 « un seul chiffre hors devis envoyé », D-ACAL-96) : pour un devis que le client n'a pas reçu,
  ni « déjà remise au client », ni « Le devis envoyé n'est pas modifié : une révision est proposée ».
- Vu, par exécution dans cette session : en ajoutant à `test_rapport_etude_imprime_ecart` l'assertion « le rapport de
  ce calepinage ne contient pas “remise au client” », le test ROUGIT — `AssertionError: 'remise au client'
  unexpectedly found in …`. Test rouge retiré, non commité.
- Où : `backend/django_core/apps/calepinage/services/ecart_devis.py::_ecart_devis_et_motif` (ne lit jamais le statut
  du devis ; `MENTION_ECART_DEVIS` est posée telle quelle) et le libellé
  `services/documents/libelles_document.py` (« Production retenue par le devis %s, déjà remise au client »), imprimé
  par `backend/django_core/apps/calepinage/services/rapport/production.py::_bloc_ecart_devis`.
- Le texte de la tâche est lui aussi périmé (options a/b/c remplacées par la décision « un seul chiffre »).

## Textes périmés — phrase corrigée proposée (plan non touché)

- **ACAL1720** — la tâche demande qu'un repavage complet renumérote 1…78. Elle a été construite puis retirée, et le
  code tient aujourd'hui la règle inverse, testée : un numéro engagé désigne une place pour toujours
  (`apps/web/src/scripts/roofPro11/numerotation.test.ts` › « Numérotation stable — … », « repavage : n conservé pour
  les modules gardés »). Proposition : « ACAL1720 — remplacée par la numérotation stable (suite ACAL1720, revue du
  lot 8) : seul un enregistrement engage des numéros, jamais réattribués ; un repavage garde les numéros des modules
  gardés. La remise à 1 après un repavage complet reste à décider avec le signalement de l'affectation manuelle
  obsolète. »
- **ACAL1951** — « ACAL1951 — remplacée par ACAL2012 et ACAL2025 (D-ACAL-255) : la cible de l'atelier est la
  conception courante du lead ; aucune preuve propre n'est due. »
- **ACAL922** (clause) — « ou sans lead » → « sans lead ET sans conception rangée » (D-ACAL-97).
- **ACAL1952** (clause) — « sans saisie, l'onduleur vient du devis » → « le matériel du devis lié est dit en
  information ; le calcul lit la conception (ACAL2013) ».
- **ACAL1008** (clause) — « l'annexe du site est omise » → « omise pour un devis brouillon à conception rapide ».
- **ACAL834**, **ACAL1721**, **ACAL1928**, **ACAL1713** : écarts de libellé notés dans les tableaux.

## Non traité, non vérifié

- Aucun PDF, aucun écran n'a été regardé : tout ce qui est marqué « à voir » reste dû à une preuve en direct.
- Tests serveur non exécutés avec les migrations (voir plus haut) ; la CI de la PR de l'orchestrateur jugera.
- Route `POST pack-technique/` (ACAL1322) non jouée ; refus de l'assistant (ACAL922) non comparé à son contrat.
