# GEL K10 — module Stock (lane stock-gel)

Fichier : `backend/django_core/apps/stock/test_gel_l5_stock.py`. Une lane de correction ne le
modifie jamais ; un changement voulu est nommé au journal de `contrat-de-sortie.md` §4.

## Ce qui est figé

| Ce qui est figé | Test (classe du fichier) | Nouveau ou existant |
|---|---|---|
| a. Effet des mouvements (total, dépôt, camionnette, promis, quarantaine, coût moyen) | `EffetMouvementsTests` | nouveau |
| b. Refus : code HTTP et texte | `RefusTests` | nouveau |
| c. Écart = compté − stock à la saisie (session, comptage), double validation | `InventaireTests` | nouveau |
| d. Réserver, « Installé », F11, retour de matériel, idempotence | `ChantierTests` | nouveau |
| e. Codes par rôle livré, catalogue sans prix, annulation de chantier | `DroitsRolesLivresTests` | nouveau |
| f. Les 33 lignes (table `LIGNES`, présence et existence vérifiées) | `LignesNePasChangerTests`, `LignesSansTestTests` | nouveau |
| Comportements qui changeront au lot serveur (D3, D5, D8…) | `ChangeraAuLotServeurTests` | nouveau |

## Les 33 lignes (première preuve ; `(+n)` = autres preuves dans `LIGNES`)

| # | Ligne | Preuve | Origine |
|---|---|---|---|
| 1 | Le journal de stock n'est jamais contourné | `stock.test_astk_registre_append_only.RegistreAppendOnlyTests.test_patch_put_delete_refuses` (+2) | existant |
| 2 | quantite_stock en lecture seule, quantité initiale = mouvement | `stock.test_astk_quantite_stock_ro.QuantiteStockLectureSeuleTests.test_patch_ignore_quantite` (+1) | existant |
| 3 | Écart = compté − stock à la saisie | `stock.test_astk_ecart_inventaire_regle.EcartInventaireRegleTests.test_sortie_entre_generation_et_saisie` (+1) | existant |
| 4 | Clore un comptage d'entrepôt est un droit administrateur | `stock.test_gel_l5_stock.LignesSansTestTests.test_l04_cloture_comptage_admin_seul` | nouveau |
| 5 | Un produit à mouvements ne se supprime pas : il est archivé | `stock.test_gel_l5_stock.LignesSansTestTests.test_l05_produit_a_mouvements_archive` (+1) | nouveau + existant |
| 6 | Prix d'achat seulement avec prix_achat_voir | `stock.test_astk_garde_prix_achat.GardePrixAchat.test_aucune_route_ne_sert_de_prix` (+1) | existant |
| 7 | Jamais de prix d'achat ni de marge dans un document client | `ventes.tests.test_zsal8_bon_commande_pdf.TestBonCommandePdf.test_pdf_never_leaks_prix_achat` (+1) | existant |
| 8 | Droits séparés commander / réceptionner / payer / prix de vente | `stock.test_astk_perm_achats_commander.PermAchatsCommanderTests.test_roles_sans_code_403_sur_chaque_geste` (+3) | existant |
| 9 | Technicien et Technicien responsable sans prix de vente | `stock.test_astk_garde_prix_achat.GardePrixVente.test_technicien_sans_aucun_prix_de_vente` (+2) | existant |
| 10 | Exports stock sous stock_export partout | `stock.tests_bulk.TestBulkExportAndScope.test_exports_exigent_stock_export` (+2) | existant |
| 11 | Toute FK bornée à la société | `stock.test_astk_garde_fk_societe.GardeFkSocieteStock.test_tous_les_serializers_bornes` | existant |
| 12 | Correction de prix : brouillons recalés, envoyés figés, négocié jamais | `ventes.tests.test_pvsync_produit_modifie.BrouillonEtEnvoyeSuiventTests.test_brouillon_recale_au_prix_catalogue_et_note_le_chatter` (+2) | existant |
| 13 | Tout geste de prix émet produit_modifie | `stock.test_astk_garde_prix_evenement.GardePrixEvenement.test_tout_geste_de_prix_emet` | existant |
| 14 | seed_catalogue ne remplit que le vide | `stock.test_astk_seed_additif.SeedAdditifTests.test_saisie_fondateur_survit_au_seed` (+1) | existant |
| 15 | Aucune garantie inventée, aucun prix de service C&I semé | `stock.test_astk_seed_additif.GarantiesMarocTests.test_aucune_garantie_semee_n_affiche_d_incertitude` (+1) | existant |
| 16 | Un seul panneau par défaut, affiché dans le stock | `stock.test_stkcat21_role_devis.TestPanneauParDefautContrainte.test_deux_defauts_dans_une_societe_refuses` (+2) | existant |
| 17 | V2 acceptée : réservations réalignées tant que non « Installé » | `installations.tests_astk_resa3_v2.RevisionTests.test_v2_acceptee_realigne_les_reservations` (+1) | existant |
| 18 | La facture n'est jamais bloquée par le stock | `ventes.tests.test_facture_stock_reservation.U9StockReservationTests.test_insufficient_stock_never_blocks_invoice` (+1) | existant |
| 19 | Annuler une facture émise rend le stock | `ventes.tests.test_acompte_annulation.AnnulationRetourStockTests.test_annulation_rend_le_stock` | existant |
| 20 | Suppression de facture, avoir restocké, BC livré annulé | `stock.test_gel_l5_stock.LignesSansTestTests.test_l20_facture_supprimee_rend_le_stock` (+2) | nouveau + existant |
| 21 | Refus pour tous : matériel non revenu, pièces SAV sorties | `installations.tests_aud304_suppression_chantier.SuppressionChantierPasseOutreTests.test_materiel_sorti_non_revenu_refuse_sans_passe_outre` (+1) | existant |
| 22 | F11 ne libère que les réservations de ses produits | `installations.tests_field_capture.TestConsommation.test_f11_ne_libere_que_ses_produits` | existant |
| 23 | « Matériel commandé » exige un bon envoyé | `installations.tests_materiel_chantiers.MaterielChantiersTests.test_seul_un_bon_envoye_met_en_attente_de_livraison` | existant |
| 24 | Désaccepter refusé (409) si un BCF est envoyé | `installations.tests_acht_reactivation_v2.ReactivationV2Tests.test_bcf_envoye_bloque_la_sortie_de_signe` | existant |
| 25 | « Accepte » par l'assistant : confirmation obligatoire (ADNV38 ouvert) | `stock.test_gel_l5_stock.LignesSansTestTests.test_l25_accepter_par_l_assistant_a_confirmer` | nouveau |
| 26 | Frais d'approche après réception : flux tracé, coût recalculé | `installations.tests_fg316_landed_cost.TestDC38LandedCostVersCoutStock.test_appliquer_reporte_frais_annexes_et_cout_moyen` (+1) | existant |
| 27 | RAS-TVA étalée, le dernier règlement porte le solde | `stock.test_astk_ras_tva_acompte.RasTests.test_ras_ventilee_dernier_reglement_porte_le_solde` (+1) | existant |
| 28 | type_achat prérempli, politique et bascules visibles | `stock.test_gel_l5_stock.LignesSansTestTests.test_l28_type_achat_et_bascules_servis` | nouveau |
| 29 | Surfaces servies sans écran conservées | `stock.test_gel_l5_stock.LignesSansTestTests.test_l29_surfaces_sans_ecran_servies` | nouveau |
| 30 | L'assistant n'écrit jamais sans confirmation ni ne pose de niveau | `stock.test_agent_actions.StockAgentActionsCatalogueTest.test_mouvement_entree_sortie_seulement_et_a_confirmer` | existant |
| 31 | /stock sans débordement au téléphone | `stock.test_gel_l5_stock.LignesSansTestTests.test_l31_e2e_mobile_present` | nouveau |
| 32 | Compteur du catalogue = total réel | `stock.test_gel_l5_stock.LignesSansTestTests.test_l32_e2e_comptes_present` | nouveau |
| 33 | Captures de référence claires et sombres | `stock.test_gel_l5_stock.LignesSansTestTests.test_l33_e2e_visuel_present` | nouveau |

## Surprises figées telles quelles

- Exports produits et mouvements : Responsable 403, Technicien responsable 200.
- Session d'inventaire réservée à l'administration (201/403), mais le comptage cyclique se crée
  jusqu'au Technicien (201).
- Sortie manuelle : 201 jusqu'au Technicien ; elle ne solde pas la réservation (« Installé »
  sort une seconde fois).
- Prévisionnel : un BCF brouillon compte dans le solde projeté (20 + 10 − 12 = 18).
- Transfert vers le même lieu : 409 (et non 400).
- Un Technicien non affecté au chantier reçoit 404 (constaté à la mise au point, non figé).

## Non figé, et pourquoi

- Lignes 31 à 33 : seule l'existence du spec e2e (et un marqueur) est vérifiée ; sans dossier
  `frontend/`, le test rend la main sans rien vérifier (aucun skip à signer).
- Ligne 25 : seul le niveau de risque de l'action assistant est lu (ADNV38 reste ouvert).

## Exécution réelle

Schéma construit depuis les modèles, sans migrations (`/root/outils/rapide.sh`, base `gel`) :

- `rapide.sh gel apps.stock.test_gel_l5_stock` : Ran 42 tests, OK.
- Modules `apps.stock` cités et classes citées des autres apps : Ran 335 tests, OK (traces
  MinIO « connexion refusée » au journal, sans échec).

Non joué : la suite sur une base migrée (la CI le fera).
