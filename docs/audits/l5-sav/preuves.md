# Ce que le lot ferme, et la preuve à citer (pour le poste)

Écrit le 02/01/2027 sur le commit `27397d0b37`. Les essais cités ont été joués verts ici ce jour sur ce commit (serveur : 1 491 ; écrans : 651).
« Geste n » = « Gestes à jouer à l'écran par le poste », `ETAT.md`. Un geste n'est une preuve qu'une fois joué par le poste.

## 1. Cases du plan : aucune à cocher

- `PLAN_AUDIT_SAV.md` : 252 cochées, 0 ouverte. Cette campagne n'a ouvert aucune case : elle suit ses propres numéros (D… et XS-…), plus bas.
- AGRM38 et AGRM41 (`PLAN.md`) restent ouvertes : Reda a répondu (D13 : pas de commission liée pour l'instant ; D14 : mesurer trois mois). Le propriétaire
  du plan peut noter ces réponses ; rien n'est construit.
- Dette d'acceptation (69 ASAV, 71 ACHT, 22 APDF) : aucun essai `etape(…)` ne cite un des 69 ASAV, ni ACHT45, ACHT46, APDF43. Le rejeu n'en retire donc aucun, sauf
  enregistrement écrit à la main par le poste pour un id dont il a joué la « Preuve en direct ».

## 2. Réponses de Reda (D1 à D22)

| N° | Essais serveur (`apps/sav/`) | Essais d'écran (`pages/sav/` sauf mention) | Geste |
|---|---|---|---|
| D1, XS-F1 | `tests_xsav4` MessagesClientD1D18Test | `TicketsPage.test` « D1 — le message prêt se lit » | 1 |
| D2, XS-F2 | `tests_fg86` SuiviClientD2Test | `TicketSuiviPage.test` « où en est la demande (D2) » | 11 |
| D3, XS-F9 | `tests_asav4_couverture_date_ouverture` TroisLignesTests ; `tests_asav2_decision_facturation` test_ligne_a_confirmer_bloque_facture_et_devis | `EquipementsPage.test` « Qui paie » | 4 |
| D4, XS-F10 | `tests_asav37_dates_rma` DossierFabricantTests | `WarrantyClaimsPage.test` « DossierFabricant » | 9 |
| D5, XS-F3 | `tests_xsav5` D5AttenteMotifTest | `TicketsPage.asav45.test` « D5 mettre en attente » | 3 |
| D6, XS-F19 | `tests_agr619_entretien_pompage` test_listes_mot_pour_mot_celles_approuvees ; `tests_zmfg6` PointsEntretienTest | `TicketWorksheetPanel.test` « points d'entretien » | listes : rejeu 4 |
| D7, XS-F20 | `tests_xsav16` SuiviEquipementParRoleTest | `EquipementFiabilitePanel.test` « D7 — le technicien saisit » | 10 |
| D8, XS-F21 | `tests_montants_reserves` ContratsEtRetoursParRoleTest | `ContratsMaintenance.test` et `WarrantyClaimsPage.test` « D8 » | 10 |
| D9, XS-F8 | `tests_fg280` TestResoudreALaMain | `SavAlarmesPage.test` « D9 » ; `components/sav/TicketClotureWizard.test` « D9 » | 8 |
| D10 | `tests_xsav3` MainOeuvreAChiffrerTest | | aucun |
| D11, XS-S7 | | `components/sav/TicketClotureWizard.test` « D11 / XS-S7 » | 7 |
| D12 | `tests_ntsrv12` D12PaliersParquesTest | | aucun |
| D15 | `tests_xfsm15` test_une_pose_ne_fait_pas_une_recidive | | aucun |
| D16, XS-F17 | `tests_xsav9` D16ToutesLesPortesTest | | aucun |
| D17, XS-F23 | `tests_asav44_garantie_effective` DeuxGarantiesTests | `EquipementsPage.test` « D17 » | aucun |
| D18, XS-F25 | `tests_xsav4` MessagesClientD1D18Test | `TicketCalendarView.test` « D18 » | 1 |
| D19, XS-F22 | `tests_pdf` D19GardeAppareilTest | `TicketDetailPiecesInstructions.test` « GardeAppareil — D19 » | 5 |
| D21, XS-F24 | `tests_yserv12` D21RegleADistanceTest | `TicketsPage.asav54.test` « D21 — » | 6 |
| D22 | `tests_asav25_portee_equipe` D22AppareilsDuChantierDuTicketTests | | 10 |
| D20 | migration `0078`, jouée ici sur deux bases neuves | | sur une vraie base : au poste |
| « Yes, require them » (cause et remède) | `tests_ydocf1` test_aucune_porte_ne_cloture_sans_cause_ni_remede, test_aucune_porte_ne_resout_sans_cause_ni_remede ; `tests_yserv2` ResolutionAutomatiqueCauseRemedeTest | « résolu sans cause ni remède » | rejeu 4, « résolu » automatique |

À ne pas déclarer finis : **D4** (délais vides tant que les papiers du distributeur manquent), **D6** (lecture par le technicien de Reda).

## 3. Défauts et améliorations sans décision

| N° | Preuve |
|---|---|
| ACSV53, XS-F12 | `tests_xsav3` test_devis_reprend_les_pieces_de_la_facture |
| ASAV4 (PDF), XS-F13 | `tests_xsav13` test_mention_pdf_jugee_a_l_ouverture_pas_au_jour_d_impression |
| Couverture cochée à la main (tri, H) | `tests_asav4_couverture_date_ouverture` test_sans_equipement_la_case_cochee_ne_suffit_pas |
| ACSV50 (tri, H) | comme D15 |
| XS-F4 | « XS-F4 chantier et équipement bornés au client » |
| XS-F5 | « XS-F5 date de tournée dans l'en-tête » ; geste 2 |
| XS-F7 | `tests_asav17_retard_sla_unique` test_ma_file_lien_retard_et_annules |
| XS-F11 | `tests_asav37_dates_rma` test_sortie_de_resolu_vide_date_resolution ; `tests_montants_reserves` test_cout_recupere_rma_reserve_aux_prix_d_achat |
| XS-F14 | `tests_xsav27` test_pret_en_retard_signale_une_seule_fois |
| XS-F15 | `tests_asav9_remplacement` HistoriqueAppareilTests |
| XS-F16 | `tests_asav25_portee_equipe` test_tickets_ouverts_du_client_et_de_l_equipement |
| XS-F18 | `tests_asav28_photo_publique` LienPublicVerifierTests ; `tests_asav24_signalement_idempotent` test_canal_ouverture_portail |
| XS-F26 | `tests_aprf30_equipements_liste` SupervisionFicheTests |
| XS-S1 | « XS-S1 fenêtre « Nouveau ticket » » |
| XS-S3 | `tests_asav17_retard_sla_unique` VuesDuMatinTests |
| XS-S4 | « XS-S4 en-tête de décision » ; geste 2 |
| XS-S5, XS-S12, XS-F6 | `components/sav/TicketClotureWizard.test` « tout tient sur un seul écran », « XS-S12 », « affiche le lien client » ; geste 7 |
| XS-S6 | « XS-S6 — les autres saisies partent » |
| XS-S8 | « XS-S8 filtres actifs » |
| XS-S10 | `SavCockpitPage.test` « XS-S10 » |
| XS-S11 | `tests_zsav10` test_date_tournee_en_lot |
| XS-B1, XS-B3 | « XS-B1/B3 lisibilité de la liste » |
| XS-B4 | « XS-B4 sections repliées » |
| XS-B5, XS-B6 | « mise en page publique (XS-S9, XS-B5) » ; `EquipementSignalerPage.test` « XS-B5 » |
| ACSV57 (fusion refusée, référence citée) | `tests_xsav12` test_doublon_facture_refuse |

## 4. Pas fermés par ce lot

XS-S2 (recherche par téléphone : CRM) · XS-B2 (bordures : système de design) · XS-B7 (PDF : rien de construit sous ce numéro) · ASAV46 (jours ouvrés) ·
ACSV57 × ACSV54 (brouillon supprimé) · ACHT125 (parc à l'écran). XS-S9 (44 px) : mesuré par captures, aucun essai automatique ne mesure tous les écrans.

## 5. Essais navigateur

| Essai | `27397d0b37` | `main` 2612be11bc |
|---|---|---|
| P121.1 (ASAV121, ASAV114) | rouge, **vert avec `LOT9`** | rouge au passage précédent (1fcefd311), non rejoué |
| P114.10 (ASAV113, ASAV114) | rouge (409), **vert avec `LOT9` et `LOT10`** | rouge au passage précédent, non rejoué |
| ACSV114 | rouge, `acsv.spec.js:92`, `page.reload: Timeout 30000ms` | même ligne, même erreur |
| ACSV115 | rouge, `acsv.spec.js:179`, `locator.click: Timeout 60000ms`, onglet « Fiche » | même ligne, même erreur |
