# I1 — Inventaire du SERVEUR du module Chantiers (L5, tour 0, 19/12/2026)

Périmètre : `backend/django_core/apps/installations/` + ce que les autres apps lui apportent (`core/events/chantiers.py`, récepteurs).
Lecture seule. Chaque ligne porte son ancre `fichier::symbole` (chemins relatifs à `backend/django_core/apps/installations/` sauf mention).
Règle d'ancrage : tout ce qui suit a été lu dans cette session. Ce qui n'a PAS été vérifié est dit « non vérifié » (section 8).
Taille du module : 99 354 lignes Python dont `services.py` 8 209, `selectors.py` 3 718, `serializers.py` 3 076, `views/intervention.py` 2 715, `views/installation.py` 1 892 (mesuré par `wc -l`).

---

## 1. Les modèles

Le « chantier » = `Installation` (table historique, vocabulaire de l'écran : Chantier). Reçu à l'acceptation du devis.

### 1.1 Cœur chantier

| Modèle | Rôle | Champs qui comptent pour l'utilisateur | Ancre |
|---|---|---|---|
| Installation | Le chantier (dossier de réalisation, pivot de l'après-vente) | `reference` (`CHT-…`), `statut`, `etape`, `annule`+`motif_annulation`, `client`, `devis`, `bon_commande`, `lead`, adresse du site + GPS + `geofence_rayon_m`, contact/accès site (`contact_site_nom/telephone`, `acces_instructions`, `horaires_acces`), `puissance_installee_kwc`, `type_installation`, `raccordement`, `niveau_tension`, `puissance_souscrite_kva`, `technicien_responsable`, jalons datés (`date_signature` … `date_cloture`), pose multi-jours (`date_pose_fin_prevue`, `duree_pose_jours`), `labour_jours_estimes/reels`, dossier 82-21 (`regime_8221`, `dossier_statut`, `dossier_reference`, dates dépôt/approbation, `art33_regularisation`), `raccordement_reseau`, réception provisoire/définitive, garanties installateur/étanchéité (mois + périmètre), signature client du BL (`signature_client`, `signataire_*`, `cosignataire_*`), `bom` (JSON gelé), `parc_actif`, `cloture_verrouillee`, `custom_data` | `models_installation.py::Installation` |
| InstallationActivity | Journal (chatter) du chantier : création, modification, note | `kind`, corps, utilisateur | `models_intervention.py::InstallationActivity` ; écrit par `activity.py` |
| StageModele | Étape configurable du cycle de vie (CH1) d'une société | `cle`, `libelle`, `ordre`, `bloquant`, 8 exigences `exige_checklist/photos/series/tests/materiel/dossier/pack/hse`, `photos_min`, `checklist_pct_min`, `statut_legacy` | `models_chantier.py::StageModele` |
| ChecklistTemplate / ChecklistEtapeModele | Modèle de check-list d'exécution (par type d'installation / niveau de tension) et ses étapes | `nom`, `type_installation`, `niveau_tension` ; étape : `libelle`, `capture_serie`, `photo_obligatoire`, `actif` | `models_chantier.py::ChecklistTemplate`, `::ChecklistEtapeModele` |
| ChantierChecklistItem | Étape de check-list instanciée sur UN chantier | `libelle`, `fait`, `fait_par`, `fait_le`, `capture_serie`, `photo_obligatoire` | `models_chantier.py::ChantierChecklistItem` |
| JalonProjet | Jalon daté du chantier (phases `etude`, `appro`, `pose`, `mes`, `reception`) + tranche d'échéancier à facturer | `phase`, `libelle`, `date_cible`, `date_reelle`, `atteint`, `tranche_echeancier` (acompte/intermédiaire/solde), `rappel_facturation_envoye` | `models_projet.py::JalonProjet` |
| StockReservation | Réservation de stock d'un SKU de la nomenclature du chantier | `produit`, `quantite`, `active`, `consomme`, `origine_calepinage_id` | `models_chantier.py::StockReservation` |
| CommissioningRecord (+ CommissioningIVReading, ReverificationMesure) | Fiche de recette IEC 62446-1 (mise en service) : doc, visuel, continuité terre, isolement, polarité, performance, sécurité ; mesures I-V par chaîne ; re-vérification périodique | `resultat`, `isolement_mohm`, `continuite_terre_ohm`, `production_test_kw` vs `production_attendue_kw`, `promesse_figee` | `models_chantier.py::CommissioningRecord`, `::CommissioningIVReading`, `::ReverificationMesure` |
| RecettePompage | Recette d'un chantier de pompage (agricole) | niveaux statique/dynamique, `hmt_mesuree_m`, `debit_mesure_m3h`, courants/phase, `isolement_moteur_mohm`, sens de rotation, marche à sec, `resultat`, `promesse` | `models_chantier.py::RecettePompage` |
| HandoverPack | Pack de remise client (pièces assemblées depuis l'état réel) | `pieces` (JSON), `complet`, `monitoring_acces` | `models_chantier.py::HandoverPack` |
| Reserve | Réserve (défaut à lever) née d'une intervention, de la recette ou de la réception | `origine` (intervention/recette/réception), `bloquante`, `date_echeance`, `description`, `statut` (ouverte/résolue), `ticket`, `devis_repare_id` | `models_field.py::Reserve` |
| Equipe | Équipe terrain canonique | `nom`, `membres`, `chef`, `departement`, `actif` | `models_equipe.py::Equipe` |
| DocumentProjet / RevisionDocument / ModeleProjet / ReunionChantier | Documents du chantier (schéma unifilaire, etc.), modèles de projet, réunions | `type_doc`, révisions | `models_document.py::DocumentProjet`, `models_projet.py::ModeleProjet`, `::ReunionChantier` — aucun point d'entrée API propre trouvé dans `urls.py` (voir §6) |

### 1.2 Interventions et capture terrain

| Modèle | Rôle | Champs qui comptent | Ancre |
|---|---|---|---|
| TypeIntervention | Liste gérée des types (clé texte + libellé) | `cle`, `libelle`, `ordre`, `protege`, `archived` | `models_intervention.py::TypeIntervention` |
| Intervention | Sortie terrain rattachée à un chantier (et parfois à un ticket SAV) | `type_intervention`, `statut`, `priorite`, `date_prevue`, `date_realisee`, `technicien`, `equipe` (M2M), `equipe_ref`, `camionnette`, `compte_rendu`, trajet (`depart_depot_le`, `arrivee_site_le`, GPS arrivée/départ, `retour_depot_le`), signature client (`signature_client`, `signataire_nom`, `signe_le`), RDV (`rdv_confirme`, `rdv_reschedule_count`, `fenetre_debut/fin`, `arrivee_dans_fenetre`), `lien_client_token`, `lien_rapport_token`, `meteo_risque`, `annulee`+`motif_annulation`, `facture_id`, `devis_upsell_id` | `models_intervention.py::Intervention` |
| InterventionActivity | Chatter propre à l'intervention | `kind` | `models_intervention.py::InterventionActivity` |
| TypeInterventionPlan | Plan standard (suite de types) par type d'installation | `type_intervention_cle`, `ordre`, `libelle_contexte` | `models_intervention.py::TypeInterventionPlan` |
| RecurrenceIntervention | Règle de récurrence qui génère des interventions (Celery) | règle, `jour_ancrage` | `models_intervention.py::RecurrenceIntervention` |
| InterventionPreparation (+ PreparationMaterielLigne, PreparationOutilLigne) | Liste « Tout est chargé » avant départ | `tout_charge`, lignes matériel/outil cochées | `models_field.py::InterventionPreparation` |
| ComponentSerial | N° de série d'un composant relevé en intervention | `produit`, `numero_serie`, `capture_source` (scan/saisie/photo), `serie_ocr`, `plaque_attachment`, `pousse_parc` | `models_field.py::ComponentSerial` |
| PhotoAnnotation / PhotoChecklistMeta | Annotation d'une photo ; métadonnées (géoloc, horodatage) d'une photo d'étape de check-list | — | `models_field.py::PhotoAnnotation`, `::PhotoChecklistMeta` |
| MaterielConsommation / ConsommationLigne | Matériel consommé sur l'intervention (quantité utilisée, justification, écart), validé puis appliqué au stock | `quantite_utilisee`, `justification`, `stock_applique` | `models_field.py::MaterielConsommation`, `::ConsommationLigne` |
| VoiceMemo | Mémo vocal (cible intervention/réserve) avec transcription | `transcript` | `models_field.py::VoiceMemo` |
| ToolReturn | Retour d'outillage | cochage + confirmation | `models_field.py::ToolReturn` |
| SafetyChecklistSlot / SafetySignoff / SafetyCheckItem | Consignes de sécurité (modèle société) et sign-off signé par intervention | `coche`, `signe` | `models_field.py::SafetyChecklistSlot`, `::SafetySignoff` |
| FicheInterventionTemplate / Champ / Releve / Valeur | Fiche d'intervention paramétrable (relevé terrain), champs obligatoires avant « Terminée » | `TypeChamp`, `obligatoire` | `models_field.py::FicheInterventionTemplate` |
| ShotListSlot | Créneaux de photos attendus (avant / pendant / après), `obligatoire` | `phase`, `obligatoire` | `models_chantier.py::ShotListSlot` |
| FieldOp | Journal d'idempotence de la synchro hors-ligne | `client_op_id`, `op_type`, `result` | `models_field.py::FieldOp` |
| GpsConsentRecord / PositionTechnicien / GeofenceAlert | Consentement GPS, positions, alertes d'entrée/sortie/interruption | `type_franchissement` (entrée/sortie/interruption) | `models_gps_tracking.py` |
| Astreinte / IndisponibiliteRessource | Rotation après-heures ; congés/formation/arrêt d'un technicien ou véhicule | `Type` | `models_astreinte.py::Astreinte`, `models_indispo.py::IndisponibiliteRessource` |

### 1.3 Matériel, achats, logistique (même app, hors « chantier » au sens strict)

| Famille | Modèles | Ancre |
|---|---|---|
| Achat | DemandeAchat (brouillon/soumise/approuvée/refusée/commandée) + ligne, règles et paliers d'approbation, RFQ, commande-cadre + appels, contrats de prix fournisseur, GR/IR, landed cost, dossier d'import (statut douane commandé → livré), sous-traitance (ordres, attestations, évaluations) | `models_demande_achat.py`, `models_approbation_achat.py`, `models_approbation_bcf.py`, `models_rfq.py`, `models_commande_cadre.py`, `models_contrat_prix.py`, `models_gr_ir.py`, `models_landed_cost.py`, `models_dossier_import.py`, `models_ordre_soustraitance.py` |
| Entrepôt | BinLocation, PutAway, PickList, Colis, SerieEntrepot, SessionComptage, DemandeTransfert, RegleReappro, MaterielConsigne, LotPrelevement, règles de rangement | `models_bin_location.py`, `models_putaway.py`, `models_picklist.py`, `models_colisage.py`, `models_serie_entrepot.py`, `models_comptage.py`, `models_demande_transfert.py`, `models_reappro.py`, `models_consignation.py`, `models_lot_prelevement.py` |
| Atelier | Kit + composants + révisions, OrdreAssemblage (planifié/en cours/terminé/annulé), OrdreDemontage, contrôle qualité, étapes | `models_kitting.py` |
| Livraison | Livraison (planifiée → en transit → livrée / annulée), preuve de livraison (POD), Transporteur, RetourLivraison, RetourMateriel | `models_livraison.py::Livraison`, `models_pod.py`, `models_transporteur.py`, `models_retour_livraison.py`, `models_retour_materiel.py` |
| Programme (déprécié) | Projet (brouillon/actif/en pause/terminé/annulé), ProjetTache, liens chantier/devis/ticket, BudgetProjet, BudgetEngagement | `models_program.py` ; famille marquée dépréciée au profit de `apps/gestion_projet` : `views/program.py::DeprecatedProgrammeSurfaceMixin` |

---

## 2. Cycle de vie d'un chantier

### 2.1 Statuts (couche « réalisation physique », indépendante de STAGES.py et des statuts devis/facture)

Source des valeurs ET libellés : `models_installation.py::Installation.Statut`. Miroir front : `frontend/src/features/installations/statuses.js` (mêmes 7 + 5 statuts, mêmes libellés — lu).

Entonnoir canonique (ordre d'exécution, `Installation.STATUT_ORDER`) :

| # | Valeur | Libellé | Date posée au passage (`services.py::_STATUT_DATE_FIELD`) |
|---|---|---|---|
| 1 | `signe` | Signé | `date_signature` (date d'acceptation du devis à la création) |
| 2 | `materiel_commande` | Matériel commandé | `date_materiel_commande` |
| 3 | `planifie` | Planifié | `date_pose_prevue` (seulement si vide) |
| 4 | `en_cours` | En cours | aucune |
| 5 | `installe` | Installé | `date_pose_reelle` |
| 6 | `receptionne` | Réceptionné | `date_reception` (réception provisoire) |
| 7 | `cloture` | Clôturé | `date_cloture` |

Statuts hérités (conservés valides, rabattus à l'affichage par `Installation.LEGACY_STATUT_MAP`) : `a_planifier` « À planifier » → Signé ; `pose_en_cours` « Pose en cours » → En cours ; `pose` « Posé » → Installé ; `raccordement_onee` « Raccordement ONEE » → En cours ; `mise_en_service` « Mise en service » → Réceptionné.

« Annulé » n'est PAS un statut : drapeau `annule` + `motif_annulation` (`models_installation.py::Installation.annule`). Un chantier annulé par dés-acceptation porte le motif-marqueur `services.py::MOTIF_ANNULATION_DESACCEPTATION`.

Deuxième couche, configurable : les ÉTAPES (`StageModele`). Cycle par défaut amorcé par le seul bouton Directeur `POST etapes-chantier/amorcer/` (`views/stage_config.py::StageModeleViewSet.amorcer`, `services.py::seed_stages`), 10 étapes (`services.py::DEFAULT_LIFECYCLE_GATES`) :
1. `etude_site` « Visite technique (étude de site) » (→ signe, consultative)
2. `conception` « Conception & ingénierie » (→ signe, consultative)
3. `autorisations` « Autorisations & dossier 82-21 » (→ signe, BLOQUANTE, exige dossier)
4. `approvisionnement` « Approvisionnement matériel » (→ materiel_commande, BLOQUANTE, exige matériel)
5. `montage_mecanique` « Montage mécanique (structure & panneaux) » (→ en_cours, consultative, exige HSE)
6. `installation_electrique` « Installation électrique » (→ en_cours, consultative)
7. `mise_en_service` « Mise en service & essais (IEC 62446-1) » (→ installe, BLOQUANTE, exige tests)
8. `inspection_raccordement` « Inspection & raccordement réseau (PTO) » (→ installe, consultative)
9. `remise_client` « Remise au client (handover) » (→ receptionne, BLOQUANTE, exige check-list + séries + pack)
10. `exploitation_maintenance` « Exploitation & maintenance (O&M) » (→ cloture, consultative)
Interrupteur : une société SANS étape active garde le comportement historique, aucun gate (`services.py::stages_configures`, `::stages_actifs` — lecture pure depuis AUD313).

### 2.2 Transitions permises

Point d'écriture UNIQUE du statut : `services.py::changer_statut_chantier` (AUD316). Trois adaptateurs l'appellent : PATCH générique (`views/installation.py::InstallationViewSet.perform_update`), `POST mise-en-service/` (`::mise_en_service`, cible forcée « Réceptionné »), `POST avancer-etape/` (`::avancer_etape`). Un test de garde échoue si un 4e chemin apparaît (`tests_parite_cascade.py`, cité par le commentaire de `services.py`).

Chaîne de gardes (`services.py::_raisons_transition`), dans cet ordre ; toutes les raisons sont renvoyées ensemble en français, refus = **409** (`ConflitEtat`) sur PATCH, 409 `{detail, raisons}` sur `avancer-etape` et `mise-en-service` :
1. Machine d'états (ACHT2, `::raison_machine_etats`) : chantier annulé = aucun changement de statut (« réactivez-le ») ; **un seul rang canonique à la fois**, en avant comme en arrière ; seule exception : la réouverture d'un Clôturé (cible libre). L'entonnoir effectif = les seuls statuts portés par les étapes actives si la société a configuré ses étapes (`::_ordre_statuts_effectif`) — le cycle par défaut saute « Planifié » (Matériel commandé → En cours = un pas).
2. Gates d'étape CH2 (`::verifier_transition_statut`, `::_GATE_CHECKS`) : seulement vers l'AVANT, étapes BLOQUANTES traversées, destination comprise. Exigences : check-list complète (ou `checklist_pct_min`), photos (`photos_min`), séries relevées, essais de recette, matériel couvert, dossier 82-21 approuvé, pack de remise complet, documents HSE. Étape « sans objet » (ex. PTO d'un chantier hors réseau) satisfaite d'office (`::etape_sans_objet`).
3. Gardes chantier pro (C&I) (`::_gardes_ci`) — pour tout chantier `industriel`, même sans étapes : « Réceptionné » exige recette passée et aucune réserve bloquante ouverte ; « En cours » et au-delà exigent, si raccordé au réseau, convention/autorisation 82-21 + documents HSE, et, si niveau de tension MT, une visite C&I validée. Avertissements consultatifs (BT sans visite validée) : `::avertissements_ci`.
4. Verrou de clôture AUD326 (`::verifier_reouverture_cloture`) : sortir de « Clôturé » exige un motif (`motif_reouverture`) ET le rôle Directeur (`::est_directeur`) ; sinon 403 (autorité) ou 400 (motif manquant) — répartition faite dans `perform_update`.
5. Gate d'acompte YSERV1 (`::verifier_gate_acompte_planification`), sur TOUTE arrivée à « Planifié » : si le réglage société `exiger_acompte_avant_planification` est actif et qu'aucun acompte du devis n'est payé → refus, levable par `motif_override_acompte` (journalisé au chatter). Sans devis lié : jamais bloqué.

Pose assistée sans changer le statut : `POST chantiers/{id}/planifier-pose/` (`planification_pose.py::planifier_pose`) pose date + technicien + intervention de pose ; le statut n'est jamais touché, la garde d'acompte y est appliquée SANS passe-outre.

### 2.3 Ce que chaque transition déclenche

Chaîne d'effets inconditionnelle, `services.py::changer_statut_chantier` (d) :
- **Dates** : jalon horodaté si vide (`::_stamp_statut_dates`).
- **Documents/suivi client** : à l'arrivée à Matériel commandé / Installé, jalon de phase `appro` / `pose` atteint et publié au suivi client (`::_publier_jalon_statut` → `::synchroniser_jalon_portail`) ; un retour arrière défait les jalons quittés (`defaire_jalons_quittes`, `jalon_reception.py`).
- **Chatter** : `activity.log_changes` + notes (dérogation Directeur, « Planifié sans acompte — motif », réouverture).
- **Stock** : à « Installé », consomme les réservations (une sortie de stock par SKU, idempotent) ; à « Clôturé », libère les réservations restantes (`::_apply_stock_statut_effects`).
- **Parc SAV / garanties** : à « Réceptionné », balaie la nomenclature gelée et crée un équipement de parc par ligne (`apps.sav.services.sweep_bom_to_parc`), puis assemble le pack de remise (`::_apply_reception_handover`, `::generer_handover_pack`).
- **Événement** : à « Réceptionné », émet `chantier_receptionne` (`core/events/chantiers.py`). Abonnés lus : monitoring sème la production attendue (`apps/monitoring/receivers.py::_semer_attendu_a_reception`) ; SAV crée une activité « Proposer le contrat d'entretien » à J+14 si le client n'a aucun contrat actif (`apps/sav/receivers.py::_proposer_contrat_maintenance_on_chantier_receptionne`) ; tâches suggère « Demander un avis au client » (`apps/taches/receivers.py::suggerer_sur_chantier_receptionne`). Le commentaire de `services.py` cite aussi l'enquête NPS de compta : **non vérifié** (récepteur compta non ouvert).
- **Facturation** : à « Réceptionné », rappel de la tranche SOLDE à facturer, idempotent, jamais de facture créée (`::notifier_reception_solde_a_facturer`, notification `TRANCHE_A_FACTURER`). À l'atteinte d'un jalon à tranche : `::notifier_jalon_a_facturer`.
- **Verrou** : à « Clôturé », `cloture_verrouillee=True` posé serveur (jamais lu du corps).
- **Sync étape** : le pointeur `etape` est réaligné (`::sync_etape_from_statut`).
- **Avertissements de clôture** (consultatifs, jamais bloquants) servis dans la fiche : solde non facturé, solde non encaissé, réception définitive non prononcée (site pro), séries manquantes au parc, pack de remise incomplet (`::avertissements_cloture`, champ `avertissements_cloture` de `serializers.py::InstallationSerializer`).

Autres événements du cycle :
- **Création** : à `devis_accepted`, `receivers.py::_creer_chantier_on_devis_accepted` → `services.py::create_installation_from_devis` (idempotent : un chantier par devis, par affaire/révision ; V2 rattachée au chantier existant ; réactive un chantier annulé par dés-acceptation). Elle : gèle la nomenclature (`::_freeze_bom`), suggère régime 82-21 (`regime.py`, kWc DC et kW AC onduleurs) et hors-réseau pour l'agricole, réserve le stock (sauf réglage société « manuelle », `::methode_reservation_stock`), sème le pointeur de schéma unifilaire (`::_seed_schema_unifilaire_document`), notifie le technicien assigné (`::_notifier_chantier_assigne`), écrit la ligne « Chantier créé… » au chatter ; un chantier `industriel` ouvre aussi son dossier 82-21 (`receivers.py::_ouvrir_dossier_8221_ci`). Installateur par défaut = réglage Paramètres, sinon l'utilisateur (`::default_installer_for`). Le dossier contractuel (4 actes) est préparé par `apps/documents/receivers.py::_preparer_dossier_on_devis_accepted` ; SAV crée un contrat (`apps/sav/receivers.py` ligne 109, `devis_accepted`) ; tâches suggère sur `devis_accepted`.
- **Bon de commande** : à `bon_commande_cree`, le chantier du même devis est rattaché (`receivers.py::_rattacher_chantier_on_bon_commande_cree`, idempotent).
- **Dés-acceptation** (`devis_acceptation_annulee`) : chantier annulé (drapeau + marqueur), réservations libérées (`receivers.py::_annuler_chantier_on_acceptation_annulee`, `services.py::annuler_chantiers_desaccepte`) ; les actes non signés du dossier sont annulés (`apps/documents/receivers.py`).
- **Annulation manuelle** `POST annuler/` (`views/installation.py::annuler`) : drapeau + motif, libère les réservations, aligne le partage portail, solde les interventions ouvertes (`services.py::annuler_interventions_ouvertes`, drapeau `annulee`, techniciens notifiés), émet `chantier_annule`. Abonnés lus : ventes pose une note sur le devis « vérifier avoir/retenue » sans changer aucun statut (`apps/ventes/receivers.py::_alert_devis_on_chantier_annule`) ; SAV éteint les contrats de maintenance (`apps/sav/receivers.py::_desactiver_contrats_on_chantier_annule`) ; documents annule le dossier d'actes (`apps/documents/receivers.py::_annuler_dossier_on_chantier_annule`) ; tâches suggère « Comprendre l'annulation » (`apps/taches/receivers.py`). Sur un chantier clôturé : motif + Directeur exigés (`services.py::verifier_annulation_cloture`).
- **Réactivation** `POST reactiver/` : refusée en 409 si le devis n'est plus accepté ; réarme les réservations, réaligne la nomenclature, relève les interventions annulées par cette annulation, rallume les contrats SAV (`views/installation.py::reactiver`).
- **Réception définitive** `POST reception-definitive/` (site pro) : refusée tant qu'une réserve est ouverte, dérogation Directeur possible (`services.py::prononcer_reception_definitive`, `::raison_refus_reception_definitive`).

### 2.4 Gels et « passer outre » du Directeur

Règle générale (`docs/claude-memory/directeur-peut-tout.md`, source serveur `core/passe_outre.py`) : un gel par statut reste la règle de l'équipe ; le Directeur le franchit en rejouant avec l'en-tête `X-Taqinor-Passe-Outre: directeur` ; le refus lui revient marqué `passe_outre: "directeur"` et une ligne est écrite au journal. Pour les chantiers :

| Gel | Règle | Ancre |
|---|---|---|
| Chantier clôturé = état gelé | recul de statut : motif + Directeur ; annulation : motif + Directeur | `services.py::verifier_reouverture_cloture`, `::verifier_annulation_cloture` |
| Champs gelés d'un chantier clôturé | `bom`, `puissance_installee_kwc`, `devis`, `client` non modifiables ; le Directeur les modifie par passe-outre, tracé au journal | `serializers_gel_cloture.py::GELES`, `::verifier_gel_cloture` ; trace dans `perform_update` |
| Suppression d'un chantier | par défaut pas au-delà de « Planifié » (AUD304, 409) ; le Directeur passe outre | `suppression_chantier.py::supprimer_chantier`, `views/installation.py::raison_blocage_suppression_chantier` |
| Jamais franchi, même par le Directeur | matériel sorti du stock pour le chantier et non revenu ; équipements de parc rattachés ; actes du dossier contractuel émis ou signés (409 sans marque) | `suppression_chantier.py::materiel_sorti_non_retourne` |
| Dérogations Directeur avec motif (autre mécanisme, champs du corps) | travaux sans convention 82-21 / HSE / visite MT / recette (`motif_derogation_8221`) ; réception définitive (`motif_derogation`) ; planification sans acompte (`motif_override_acompte`, tout rôle chantier) ; re-signature du BL (`motif_override_signature`) | `services.py::_gardes_ci`, `::prononcer_reception_definitive`, `views/installation.py::signer_client` |
| Fiche de recette sous PV signé | modifiable par passe-outre Directeur | `views/commissioning.py::CommissioningRecordViewSet` (cité par docs/CODEMAP.md, section Passe-outre du directeur) |
| Actes contractuels | acte émis modifié puis réémis ; acte signé rouvert (version signée gardée) | `apps/documents/contrats/services.py` (hors périmètre, cité par CODEMAP) |

---

## 3. Les interventions

### 3.1 Types (`models_intervention.py::Intervention.Type`) et plan standard

`pose` « Pose » ; `raccordement` « Raccordement » ; `mise_en_service` « Mise en service » ; `controle` « Contrôle » ; `depannage` « Dépannage » ; `reverification_62446` « Re-vérification IEC 62446-2 ». La liste gérée en Paramètres est `TypeIntervention` (clé texte). Plan standard par type d'installation : `POST chantiers/{id}/creer-interventions-standard/` (`views/installation.py::creer_interventions_standard`, idempotent, agricole = pose + mise en service + contrôle, jamais raccordement : `services.py::ensure_plan_interventions_agricole`). Priorité : `urgente` / `haute` / `normale` (héritée du ticket SAV lié). Récurrences : tâche Celery `installations.generer_interventions_recurrentes` (05:35, `erp_agentique/celery.py`).

### 3.2 Statuts (machine propre, indépendante du chantier — `Intervention.Statut`)

`a_preparer` « À préparer » → `prete` « Prête » → `en_route` « En route » → `sur_site` « Sur site » → `terminee` « Terminée » → `validee` « Validée ». Point d'écriture unique : `services.py::changer_statut_intervention` (AUD317) ; la création ne prend pas de statut directement (créé « À préparer » puis transition demandée passée au service, `views/intervention.py::perform_create`) ; la synchro hors-ligne l'écrit aussi (op `intervention.terminer`).

Gardes (`field_services.py::transition_block_reason`) :
- quitter « À préparer » exige « Tout est chargé » confirmé (F5) ;
- atteindre « Terminée » exige : une photo par créneau obligatoire (F8, `::missing_required_shots`) ; chaque champ obligatoire de la fiche d'intervention (ZFSM1) ; la signature du client SI le réglage société `signature_client_obligatoire` est actif (EZ7, défaut off) ;
- consignes de sécurité signées avant « Sur site » / « Terminée » / « Validée » SI le réglage `securite_obligatoire_avant_demarrage` est actif (`services.py::verifier_securite_avant_demarrage`) ;
- intervention annulée = plus de changement de statut (ACHT34) ;
- avertissement consultatif (jamais bloquant) : séries manquantes avant « Terminée » (`field_services.py::avertissements_terminee`).
- Refus = 409. Un recul depuis Terminée/Validée vide `date_realisee` et masque le rapport public.

Effets : date réalisée posée si vide ; chatter intervention + trace au chatter du chantier ; première clôture → événement `intervention_completed` (SAV avance le ticket lié ; accroche de la facturation d'intervention ZFSM4), une seule fois (UPDATE conditionnel sur `cloturee_notifiee_le`) ; poussée des numéros de série vers le parc SAV (`field_capture.py::push_serials_to_parc`, non bloquant) ; passage à « Validée » = jeton du lien public de compte-rendu (`models_intervention.py::Intervention.ensure_lien_rapport_token`).

Le statut chantier n'est JAMAIS modifié par une intervention (décision explicite, `services.py` commentaire AUD317, ré-affirmée par `tests_parite_cascade.py`).

### 3.3 Ce que le technicien saisit

| Saisie | Point d'entrée | Détails | Ancre |
|---|---|---|---|
| Préparation du chargement | `preparation/`, `choisir-kit/`, `cocher-materiel/`, `cocher-outil/`, `confirmer-charge/`, `commander-manques/` | liste matériel (BOM ou kit) + outils, outil indisponible refusé, commande des manques (crée un BCF, droit `achats_commander`) | `views/intervention.py::preparation` … `::commander_manques`, `field_services.py::ensure_preparation` |
| Trajet / présence | `depart-depot/`, `checkin/`, `retour/` ; `interventions/{id}/presence/` | horodatage + GPS ; refus sans accord de géolocalisation pour l'utilisateur terrain ; distance au site ; temps passé sur site calculé serveur | `field_services.py::enregistrer_depart_depot`, `::enregistrer_arrivee`, `::refus_sans_accord_geoloc` ; `views/gps_tracking.py::InterventionPresenceView` |
| Présence = arrivée dans la fenêtre promise | calculée au check-in | `arrivee_dans_fenetre` | `models_intervention.py::Intervention.arrivee_dans_fenetre` |
| Photos | `photos/`, `ajouter-photo/`, `supprimer-photo/`, `annoter-photo/` | par créneau de shot-list (avant/pendant/après), géoloc+horodatage optionnels, annotation | `views/intervention.py::ajouter_photo`, `field_services.py::enregistrer_meta_photo_intervention` |
| Check-list d'étapes du chantier | `chantiers/{id}/cocher-checklist/`, `checklist-photo/` | une étape `photo_obligatoire` ne se coche pas sans photo liée à CETTE étape ; décocher toujours permis ; `capture_serie` marque les étapes de série | `services.py::raison_refus_cocher_etape`, `views/installation.py::cocher_checklist` |
| N° de série | `serials/`, `serials-attendus/`, `ajouter-serial/`, `modifier-serial/`, `supprimer-serial/` ; chantier : `series-lot/` (collage en lot, motif si non relevées) | scan / saisie / lu sur photo de plaque (OCR proposé) ; séries attendues déduites de la nomenclature | `views/intervention.py::ajouter_serial`, `selectors.py::serials_attendus_intervention`, `services.py::enregistrer_series_lot` |
| Matériel consommé | `consommation/`, `ajouter/modifier/supprimer-ligne-consommation/`, `valider-consommation/` | quantité utilisée, justification d'écart, validation → sortie de stock | `views/intervention.py::valider_consommation`, `models_field.py::ConsommationLigne` |
| Mémos vocaux | `memos/`, `ajouter-memo/`, `modifier-memo/`, `supprimer-memo/` | audio + transcription | `models_field.py::VoiceMemo` |
| Réserves | `ajouter-reserve/`, `modifier-reserve/`, `resoudre-reserve/`, `generer-devis-reserve/` | réserve bloquante ou non, échéance, photo, mémo, devis de réparation | `models_field.py::Reserve`, `views/intervention.py::generer_devis_reserve` |
| Fiche d'intervention | `fiche/`, `renseigner-fiche/` | champs du gabarit (types de champ), obligatoires avant « Terminée » | `field_services.py::missing_required_fiche_champs` |
| Retour outillage | `tool-return/`, `cocher-tool-return/`, `confirmer-tool-return/` | — | `views/intervention.py::tool_return` |
| Sécurité | `safety/`, `cocher-safety/`, `signer-safety/` | points cochés + signature du sign-off | `field_capture.py::ensure_safety_signoff` |
| Signature client | `signer-client/` (intervention) ; `chantiers/{id}/signer-client/` (BL) | tracé PNG + nom ; re-signature BL : 409 sauf motif | `views/intervention.py::signer_client`, `views/installation.py::signer_client` |
| Re-vérification IEC 62446-2 | `enregistrer-reverification/`, `reverifications/` | isolement/continuité/Voc comparés à la recette de référence, réserve auto si dépassement | `services.py::enregistrer_reverification` |
| RDV | `confirmer-rdv/` | confirmation client, compte des reports | `views/intervention.py::confirmer_rdv` |

Hors-ligne : `POST installations/sync/` rejoue par lot les opérations idempotentes (`client_op_id`) : `intervention.depart_depot`, `.checkin`, `.retour`, `.cocher_materiel`, `.cocher_outil`, `.serial`, `.consommation_ligne`, `.reserve`, `.cocher_safety`, `.signer_client`, `.terminer`, et `chantier.cocher_checklist` (12 op_types, `field_sync.py::FIELD_OP_HANDLERS`). Statuts de retour : `applied`, `replayed`, `conflit`, `error`. Le binaire (photos) ne transite pas par la synchro (`frontend/.../fieldOutbox.js`, commentaire).

### 3.4 Rapport / lien public

- Compte-rendu authentifié : `GET interventions/{id}/compte-rendu/` (PDF, `intervention_pdf.py`).
- Lien public de rapport : `GET interventions/{id}/lien-rapport/` (responsable) génère le jeton ; coupure `couper-lien-rapport` (`views/intervention_liens.py::CouperLienRapportMixin`). Page publique sans compte `GET public/installations/intervention-rapport/<token>/` (+ `pdf/`, `photo/<att_id>/`, `photos/<att_id>/`) : statut, type, référence chantier, ville, date, équipe (nom d'usage, jamais l'identifiant de connexion), photos tokenisées, séries, consommation SANS prix ni marge, réserves, signataire, lien PDF (`selectors.py::intervention_rapport_public_payload`, `public_views.py::InterventionRapportPublicView`). Servi seulement en « Terminée »/« Validée » et au plus 90 jours après la clôture ; sinon 404 neutre (`public_views.py::_rapport_publiable`). Limitation de débit par jeton (`PublicTokenThrottle`).
- Suivi « technicien en route » : `GET public/installations/intervention/<token>/` (jeton créé par `lien-client/`) : statut, nom + avatar du technicien, fenêtre promise, distance et ETA à vitesse moyenne fixe, ville ; jamais de position live ni de coût (`selectors.py::intervention_public_payload`). Lien expiré/annulée = 404.
- Rappel RDV client J-1 : tâche `installations.rappel_rdv_j1` à 07:45 (e-mail ou brouillon WhatsApp remis au responsable) ; alerte météo J-3 : `installations.meteo_planning_j3` à 06:30 (`tasks.py`).

---

## 4. Points d'entrée de l'API (préfixe `/api/django/installations/`)

Routeur : `urls.py` ; permissions décrites en §5. « LM » = `LectureDuModule`, « RA » = `IsResponsableOrAdmin`, « AR » = `IsAnyRole`.

### 4.1 Liste et fiche chantier — `views/installation.py::InstallationViewSet`
| Route | Sert à |
|---|---|
| `GET chantiers/` (+ `?statut=&technicien=&type_installation=&mine=&annule=only|sans&regime=&dossier_statut=&art33=&parc=&search=&ordering=`) | liste paginée ; recherche réf./client/ville/devis/installateur ; tri ref/création/pose/statut ; export xlsx droit `installation_export` |
| `GET chantiers/{id}/` | fiche : champs + `statut_canonique`, `statut_ordre`, `checklist_completion`, `nb_interventions`, `est_parc`, `parc_garantie_etat`, `regime_suggere`, `dossier_8221_resume`, `calepinage`, `divergence_devis` (détail seul), `avertissements_cloture` |
| `POST chantiers/`, `PATCH/PUT chantiers/{id}/`, `DELETE` | création manuelle (référence serveur), modification (statut via service), suppression gardée |
| `POST chantiers/creer-depuis-devis/` | crée (ou renvoie) le chantier d'un devis |
| `GET chantiers/{id}/historique/`, `POST noter/` | chatter |
| `POST annuler/`, `POST reactiver/` | drapeau d'annulation |
| `GET chantiers/{id}/etat-assistant/`, `GET chantiers/assistant/` | fiche et liste compactes pour l'assistant IA (`views/assistant.py`) |

### 4.2 Planning
| Route | Sert à |
|---|---|
| `GET interventions/calendrier/` | calendrier dispatch (plage de dates) — `views/intervention.py::calendrier` |
| `GET interventions/ma-tournee/` | tournée du jour du technicien |
| `GET interventions/plan-de-charge/` | capacité vs affecté par technicien, drapeau sur-réservation — `selectors.py::plan_de_charge_equipes` |
| `GET interventions/conflits-affectation/` | doubles affectations — `selectors.py::conflits_affectation` |
| `GET interventions/nivellement-charge/` | rééquilibrage de charge — `selectors.py::nivellement_charge` |
| `GET interventions/planning-camionnettes/` | capacité véhicules — `selectors.py::planning_camionnettes` |
| `POST interventions/suggerer-creneau/` | meilleur créneau/technicien (lecture pure) — `selectors.py::suggerer_creneau` |
| `POST interventions/replanifier-en-masse/` | replanifier une journée (aperçu + application) — `services.py::previsualiser_replanification_masse` |
| `GET interventions/taux-ponctualite/` | % d'arrivées dans la fenêtre — `selectors.py::taux_ponctualite` |
| `GET interventions/suggestions-creation/` | durée et pièces suggérées par l'historique |
| `GET chantiers/gantt/` | un ligne par chantier actif avec jalons datés (`views/installation.py::gantt`) |
| `GET chantiers/{id}/plan-pose/` | plan de pose du calepinage retenu pour le terrain |
| `POST chantiers/{id}/planifier-pose/` | date + technicien + intervention de pose en un geste |
| `GET meteo/` | météo terrain du jour (Open-Meteo, cache 1 h) |
| `recurrences-intervention/` (CRUD + action) | règles de récurrence |
| Astreintes, indisponibilités | modèles présents (`models_astreinte.py`, `models_indispo.py`) ; routes : non trouvées dans `urls.py` (voir §6) |

### 4.3 Terrain (techniciens) — voir §3.3 pour le détail des actions de `interventions/{id}/…`, plus
`POST sync/` (synchro hors-ligne), `GET interventions/{id}/code/` (code/QR), `GET interventions/{id}/photo-qa/`, `GET interventions/{id}/crew-time/`, `GET interventions/overage-review/`.

### 4.4 Matériel / achats
| Route | Sert à |
|---|---|
| `GET chantiers/{id}/besoin-materiel/` | manque matériel (besoin − stock) |
| `GET chantiers/{id}/approvisionnement/` | UNE réponse : requis / réservé / commandé / reçu / manque, BCF, DA, réservations, verdict « prêt à poser » (`selectors.py::approvisionnement_chantier`) ; aucun prix |
| `POST chantiers/{id}/commander-besoin/` | crée un BCF brouillon (droit `achats_commander`) ; passe le chantier à « Matériel commandé » quand les BCF sont envoyés (`services.py::avancer_materiel_commande_si_couvert`) |
| `POST chantiers/{id}/reserver-stock/` | réservation explicite (mode « manuelle ») |
| `GET chantiers/{id}/readiness/` | contrôle consultatif avant pose (matériel, dossier 82-21, date) |
| `demandes-achat/` (+ `soumettre`, `approuver`, `refuser`, `marquer-commandee`, `generer-bcf`, `importer-lignes-csv`, `etapes-approbation`, `approuver-etape`, `rejeter-etape`) | demande d'achat et circuit d'approbation par paliers |
| `regles-approbation-achat/`, `seuils-approbation-bcf/`, `approbations-bcf/`, `controle-budgetaire/` | règles, seuils, approbation des BCF, contrôle de budget consultatif |
| `commandes-cadre/`, `appels-commande/`, `contrats-prix-fournisseur/`, `receptions-non-facturees/` | commande-cadre, prix négociés, GR/IR |
| `dossiers-import/` (+ `avancer`, `landed-cost`, `appliquer-cout-stock`), `frais-import/`, `landed-cost-lignes/` | suivi d'import de marchandises et coût de revient |
| `kits/`, `kit-composants/`, `ordres-assemblage/` (+ `demarrer`, `terminer`, `annuler`, `declarer-rebut`, `controle-qualite`, `etapes`, `bon-pdf`, `rapport-rebuts`), `ordres-demontage/`, `etapes-assemblage/`, `controle-qualite-modeles/` | atelier de kits |
| `livraisons/` (+ `expedier`, `livrer`, `annuler`, `generer-retour`, `bon-livraison`, `portail`), `preuves-livraison/`, `transporteurs/`, `tournee-livraison/`, `retours-livraison/`, `retours-materiel/` (+ `valider`) | livraison au chantier, preuve, retours |
| `bin-locations/`, `bin-affectations/`, `putaways/`, `pick-lists/`, `colis/`, `series-entrepot/`, `sessions-comptage/`, `demandes-transfert/`, `regles-reappro/` (+ `propositions`), `materiels-consignes/`, `lots-prelevement/`, `categories-stockage/`, `regles-rangement/` | entrepôt (casiers, rangement, prélèvement, colisage, inventaire, transferts, réappro) |
| `sous-traitants/` | annuaire façade sur les fournisseurs de type service |

### 4.5 Documents / contrats / recette / remise
| Route | Sert à |
|---|---|
| `GET/POST chantiers/{id}/recette/` ; `recettes-commissioning/{id}/` (+ `ajouter-iv`, `valeurs-attendues`) | fiche de recette IEC 62446-1, mesures I-V, valeurs attendues du calepinage |
| `GET/POST chantiers/{id}/recette-pompage/` ; `recettes-pompage/{id}/` | recette de pompage |
| `GET/POST chantiers/{id}/reserves/`, `POST …/reserves/{rid}/lever/` | réserves du chantier |
| `POST chantiers/{id}/reception-definitive/` | réception définitive (site pro) |
| `GET/POST chantiers/{id}/pack-remise/` | pack de remise client |
| `GET chantiers/{id}/remise-garantie/` | fiche de remise de garantie (parc) |
| `GET chantiers/{id}/rapport-energie/` | PDF de rapport énergie (production estimée, `energie_report.py`) |
| `POST chantiers/{id}/signer-client/` | signature du bon de livraison |
| `POST chantiers/{id}/mise-en-service/` | enregistre la mise en service et passe à « Réceptionné » |
| `GET releves/`, `POST ajouter-releve/`, `supprimer-releve/` | relevés de toiture / drone |
| `GET chantiers/{id}/etapes/`, `POST avancer-etape/` | parcours d'étapes + état des gates |
| `GET chantiers/{id}/checklist/`, `POST cocher-checklist/`, `checklist-photo/`, `series-lot/` | check-list d'exécution |
| `GET chantiers/{id}/cout/` | coût / marge (admin seulement) |
| `GET chantiers/a-facturer/` | tranches d'échéancier dues non facturées |
| `GET chantiers/regime-suggestion/?kwc=` | régime 82-21 suggéré pour une puissance |
| Contrats du chantier (4 actes) | hors app : `apps/documents` (`documents/chantiers/{id}/contrats/`), onglet « Contrats » de la fiche chantier |
| Configuration | `etapes-chantier/` (+ `amorcer`), `checklist-templates/` (+ `dupliquer`), `checklist-etapes/`, `shotlist-slots/`, `consignes-securite/`, `types-intervention/`, `fiche-intervention-templates/`, `fiche-intervention-champs/`, `equipes/` |

### 4.6 GPS — `views/gps_tracking.py`
`gps-consentements/` (liste, pose, `revoquer`), `gps-consentements/mon-consentement/` et `…/accepter/` (technicien lit la notice et accepte) ; `positions-techniciens/ping/`, `ping-lot/` (technicien), `mes-positions/` (droit d'accès, ses seules positions), `carte-live/` (dernière position par technicien de moins de 15 min par défaut, responsable) ; `geofence-alertes/` (+ `acquitter`). Rétention 30 jours (tâche `purger_positions_gps` 03:35) ; alerte « suivi interrompu » (> 15 min sans position en route/sur site) toutes les 10 min (`signaler_interruptions_gps`).

### 4.7 Pompage (agricole)
`chantiers/{id}/recette-pompage/` (mesures de hauteur, débit, courants, comparaison à la promesse du devis `services.py::comparer_recette_pompage`), plan d'interventions agricole, template de check-list agricole (`services.py::ensure_template_agricole`), recette en pompage rendue au portail (`selectors.py::recette_pompage_portail`). Gate de recette pompage et hors-réseau : tests `tests_agr610_gate_recette_pompage.py`, `tests_agr625_gate_hors_reseau.py` (présence constatée, contenu non relu).

### 4.8 Import
Il n'y a PAS d'import de données de chantiers (CSV/Excel) dans ce module. Le mot « import » désigne : `dossiers-import/` (importation de marchandises : douane, landed cost) et `demandes-achat/importer-lignes-csv`. La route front `/chantiers/import` (CODEMAP) = `SuiviImport.jsx`, qui lit `dossiers-import`.

### 4.9 Public (sans compte) — `public_urls.py`, montées sous `/api/django/public/installations/`
`intervention/<token>/` (suivi en route), `intervention-rapport/<token>/` (+ `pdf/`, `photo/<id>/`, `photos/<id>/`). Aucune page publique de chantier. Le client voit son chantier par le portail (`apps/portail`, via `selectors.py::chantiers_du_client_portail`, `::prochain_jalon_client_portail`, `::photos_chantier_client_portail`), et les actes par `public/documents/acte/<token>/`.

### 4.10 Tâches planifiées (Celery, `tasks.py`, calendrier `erp_agentique/celery.py`)
`rappel_rdv_j1` 07:45 ; `meteo_planning_j3` 06:30 ; `generer_interventions_recurrentes` 05:35 ; `relancer_rfq_en_attente` 07:15 ; `purger_demandes_achat_brouillon` mensuel (1er, 03:55, archivage jamais suppression dure) ; `purger_positions_gps` 03:35 ; `signaler_interruptions_gps` toutes les 10 min.

---

## 5. Les droits

### 5.1 Mécanisme
- `IsResponsableOrAdmin` (`authentication/permissions.py`) : pour un rôle fin non administrateur, exige en plus un code d'ÉCRITURE du module « installations » (écritures) ou au moins un code du module (lectures). Comptes sans rôle fin / admin / superuser inchangés.
- `LectureDuModule` : tout compte interne avec au moins un code du module OU un octroi de lecture croisé. `IsAnyRole` : tout compte interne (les comptes portail externes sont toujours refusés).
- Codes du module (`apps/roles/permissions_registre.py` lignes 106-110, 714-718) : `installation_voir`, `installation_gerer`, `installation_export`, `intervention_gerer`, `technicien_assign` (+ `approuver_demande_achat`, ligne 760).
- Écritures du chantier : `IsResponsableOrAdmin` + `installation_gerer` ; écritures d'intervention : + `intervention_gerer` ; affecter/réaffecter un technicien : + `technicien_assign` ; export xlsx de la liste : `installation_export` ; BCF : + `achats_commander` ; devis/facture depuis une intervention : + `ventes_creer` (`views/installation.py::get_permissions`, `views/intervention.py::get_permissions`).
- `chantiers/{id}/cout/` : `IsAdminRole` (palier administrateur) ; suppression d'un chantier : `IsAdminRole` + garde de statut (le Directeur passe outre).
- Portée de visibilité : `selectors.py::scoper_chantiers` / `::scoper_interventions` (`core/scoping.py`) ; un technicien en portée restreinte voit le chantier d'une de ses interventions en lecture d'une fiche, mais pas dans les listes, calendrier, Gantt ni en écriture.

### 5.2 Rôles par défaut (listes lues dans `permissions_registre.py`)
| Rôle | Ce que le serveur lui ouvre côté Chantiers |
|---|---|
| Directeur | tous les codes (`DIRECTEUR_PERMISSIONS` = tous sauf marqueurs de portée) ; seul à franchir les gels par passe-outre, rouvrir/annuler un clôturé, configurer les étapes (`stage_config.py::IsDirecteur`, signal `journal_activite_voir`) |
| Administrateur (« Admin ») | comme le Directeur sans Journal d'activité ni `stock_creer` ; palier admin legacy = Directeur pour les contrôles `est_directeur` sur compte hérité sans rôle fin |
| Responsable (« Commercial » du palier responsable) | `installation_voir/gerer`, `intervention_gerer`, `technicien_assign`, `installation_export` (lignes 872-874, 970-975 : « la Commerciale gère le flux chantier ») |
| Technicien responsable | `installation_voir/gerer/export`, `intervention_gerer`, `technicien_assign` ; voit son sous-arbre ; pas de prix d'achat (ligne 1175-1177) |
| Technicien | `installation_voir/gerer`, `intervention_gerer` ; voit son équipe ; `client_pii_voir` (ligne 1245-1255) ; ne voit aucune position de collègue (`PositionTechnicienViewSet`), peut accepter son consentement GPS et envoyer ses positions |
| Commercial / Commercial responsable | AUCUN code installations dans leurs listes (lecture de lignes 1041-1165 : pas d'occurrence) ; lisent les chantiers de LEURS ventes par l'octroi croisé `('installations','InstallationViewSet'): {'ventes_voir'}` (`OCTROIS_LECTURE`, ligne 803) ; créent un chantier depuis un devis et lisent « à facturer » par `ventes_creer` ; écritures chantier refusées |
| Viewer | `installation_voir` seul (lecture) |
| Commercial terrain | pas de code installations (liste 1166-1170 : visites) |
| Comptes portail | refusés sur toutes les routes internes |

Points de droits particuliers : positions des techniciens (liste/détail/carte) réservées aux responsables ; `presence/` d'une intervention complète pour un responsable, sinon réservée aux membres de l'intervention et sans `derniere_position` ; prix d'achat jamais servis dans le rapport public ni l'approvisionnement (D-ASTK-2).

---

## 6. Ce que le serveur fait et qu'AUCUN écran ne montre / ce que l'écran demande sans réponse

Méthode : (a) extraction des 298 méthodes de `frontend/src/api/installationsApi.js` ; (b) pour chacune, recherche de son nom (mot entier) dans `frontend/src` hors le fichier d'API et hors tests ; (c) recherche des fragments d'URL dans toutes les pages pour les routes sans méthode d'API ; (d) lecture des pages concernées. Limite : un appel dynamique (`installationsApi[nom]`) ou construit autrement n'est pas détecté — chaque cas ci-dessous est donc « aucun lecteur trouvé », pas « inutilisable ».

### 6.1 Routes chantier sans lecteur côté `frontend/src`
- Méthodes d'API avec **0 appelant** (liste directe) :
  - chantier : `createInstallation` (POST libre ; l'écran crée par `creer-depuis-devis`), `besoinMateriel` (remplacé par `getApprovisionnement`), `getGanttChantiers` (la page de planification n'appelle pas `chantiers/gantt/` ; le Gantt éventuel est calculé côté client — non vérifié en détail), `getRecetteRecord` ;
  - intervention : `deleteIntervention`, `annoterPhoto`, `modifierSerial`, `modifierReserve`, `supprimerLigneConsommation`, `choisirKit`, `getCrewTime`, `getPhotoQa`, `overageReview`, `getShotlistSlots`, `getConsignesSecurite` (les sections Paramètres appellent directement les mêmes URL via `api.get`, vérifié) ;
  - logistique : toute la famille entrepôt/livraison/atelier de l'API (casiers, rangement, prélèvement, colis, comptage, transferts, livraisons, preuves de livraison, transporteurs, tournée, ordres d'assemblage / démontage, kits côté écriture, sous-traitants, dossiers d'import en mise à jour) n'a aucun appelant sauf : lecture des casiers par `features/stock/api/*.js` (`bin-locations/`), lecture de `dossiers-import` par `features/installations/SuiviImport.jsx`, `sous-traitants` par `pages/tiers/TiersPage.jsx`, `kits/` par `stockApi.js`, `outillageApi.js` et `kitsApi.js`, livraisons par le portail (`api/portailApi.js`).
- Routes serveur **sans méthode d'API ni appel trouvé** (recherche du fragment d'URL, 0 occurrence hors tests) : `chantiers/{id}/readiness/`, `chantiers/{id}/reserver-stock/`, `chantiers/{id}/remise-garantie/`, `chantiers/{id}/releves/` + `ajouter-releve/` + `supprimer-releve/` (le fragment `releves/` n'apparaît que côté portail pompage, autre route), `chantiers/{id}/series-lot/`, `chantiers/{id}/planifier-pose/` (seul le commentaire d'un composant d'agenda le cite), `chantiers/{id}/etat-assistant/`, `chantiers/assistant/` (réservées à l'assistant IA par conception, `views/assistant.py`), `interventions/suggerer-creneau/`, `interventions/replanifier-en-masse/`, `interventions/taux-ponctualite/`, `interventions/suggestions-creation/`, `interventions/{id}/confirmer-rdv/`, `interventions/{id}/generer-facture/`, `interventions/{id}/generer-devis-reserve/`, `interventions/{id}/enregistrer-reverification/` et `reverifications/`, `lots-prelevement/`, `regles-reappro/`, `materiels-consignes/`, `retours-materiel/`, `retours-livraison/`, `series-entrepot/`, `categories-stockage/`, `regles-rangement/`, `controle-budgetaire/`.
  Cas particulier `generer-devis` : un appelant existe ailleurs (5 fichiers contiennent le fragment) ; non détaillé.
- Modèles **sans point d'entrée API** dans `urls.py` : `JalonProjet` (jalons : servis seulement via `gantt`, les portails et les effets de statut), `DocumentProjet`/`RevisionDocument`/`ModeleProjet`/`ReunionChantier`, `Astreinte`, `IndisponibiliteRessource` (les sélecteurs `technicien_astreinte`, `ressource_indisponible` les lisent pour la planification, pas d'écran direct trouvé dans le routeur).
- Famille `programmes*` / `programme-*` : routes actives mais **dépréciées** (en-têtes `Deprecation`/`Link` successeur `apps/gestion_projet`, `views/program.py`) ; aucun appel front trouvé (le fragment `programme-` n'apparaît que dans l'API).
- Chiffres que le serveur sait calculer et qu'aucun écran lu n'affiche : `taux_ponctualite`, `plan_de_charge`/`nivellement`/`conflits` (la page de planification appelle `getPlanDeCharge`, mais pas `conflits`/`nivellement` — 0 lecteur sur les deux méthodes correspondantes ; `getPlanDeCharge` et le calendrier ont un lecteur), coût de revient (`getChantierCout` lu par `PlanificationPage.jsx`, droit admin).

### 6.2 Ce que l'écran calcule seul parce que le serveur ne le sert pas
- **Synthèse de la liste des chantiers** (compte par statut, nombre « pose(s) en retard », poses à venir ≤ 7 jours, charge par installateur sur 14 jours) : calculée à la lecture dans `InstallationsPage.jsx` (`funnelSummary`, `upcomingPoses`, `installerLoad`) sur les éléments chargés ; le commentaire du fichier dit « aucun appel serveur en plus ». Le serveur sert un équivalent « retards » dans `reporting/reports_chantier.py::chantiers_en_retard` (page Pilotage chantiers), avec une règle qui peut différer (statut avant « Installé » ET `date_pose_prevue` dépassée, `annule=False`). Divergence possible entre les deux nombres : **non vérifiée**, à tester.
- **Avancement en pourcentage** : le serveur ne sert AUCUN « avancement global du chantier ». Il sert uniquement `checklist_completion` (0-100 ou null) sur le chantier, `preparation_completion` sur l'intervention, `statut_ordre` (rang 0-6). Toute barre « % d'avancement » d'un écran serait donc calculée côté client (non cherchée au-delà de la page liste).
- Libellés de statuts : l'écran recharge des libellés réglables (commentaire APAR54 dans `InstallationsPage.jsx`, variable `statutsVersion`) ; le serveur de ce module renvoie les libellés de l'enum (`get_statut_display`). Source du réglage : non lue.

### 6.3 Ce que l'écran demande et que le serveur ne sert pas
Les 9 appels directs de pages (`api.get('/installations/...')`), les 298 méthodes d'API et les URL de `PlanificationPage`/`InstallationDetail` lues pointent toutes vers une route qui existe dans `urls.py` ou dans les `@action` lues. Contrôle fait sur échantillon (chantiers, interventions, recette, pompage, GPS, étapes, check-list, kits, DA) et non exhaustif : **aucun écart route introuvable détecté**. Non vérifié : les champs lus par les pages dans les réponses (un champ lu mais non servi donnerait `undefined` sans erreur d'URL).

---

## 7. Les nombres servis à l'utilisateur et où ils sont calculés

| Nombre | Où il est calculé | Ancre |
|---|---|---|
| Avancement de la check-list du chantier (%) | `round(100 × faites / total)` à la sérialisation, `null` si aucune étape | `serializers.py::InstallationSerializer.get_checklist_completion` |
| Avancement de la préparation d'une intervention (%) | à la sérialisation de l'intervention | `serializers.py` (`get_preparation_completion`) → `field_services.py::preparation_completion` |
| Rang de statut (0-6) | index dans `STATUT_ORDER` | `serializers.py::get_statut_ordre` |
| Marge et coût du chantier | HT du devis − coût matériel (consommation réelle validée sinon nomenclature prévue × `prix_achat`) − jours réels × `tarif_jour` ; taux = marge / HT ; main-d'œuvre seulement si `tarif_jour` fourni en paramètre ; INTERNE, admin | `services.py::compute_chantier_cout` via `views/installation.py::cout` |
| Marge/ P&L d'un programme (déprécié) | budget vs engagements vs factures de revenu | `selectors.py::budget_projet_synthese`, `::projet_pnl` |
| Prêt à poser, manques, raisons | nomenclature plafonnée − déjà sorti − disponible − BCF envoyé ; raisons : nomenclature vide, manque, date de pose, technicien, dossier 82-21 | `selectors.py::approvisionnement_chantier`, `::_raisons_pret_a_poser`, `services.py::compute_chantier_readiness` |
| Retards de pose (nombre, jours de retard) | `date_pose_prevue` < aujourd'hui, statut avant « Installé », non annulé | `apps/reporting/reports_chantier.py::chantiers_en_retard` (page Pilotage) ; liste chantiers : calcul client (§6.2) |
| Durées par étape, taux de reprise après mise en service (30 j) | délais entre premières atteintes de statut ; part des chantiers avec une intervention après MES | `apps/reporting/reports_chantier.py::cycle_time_chantiers`, `::taux_reprise_post_mes` |
| Chantiers à facturer | jalons atteints à tranche non facturée, bornés à la portée de l'utilisateur | `services.py::chantiers_a_facturer` |
| Plan de charge (capacité, affecté, % de charge, sur-réservation) | jours ouvrés × heures/jour ; interventions distinctes × heures/jour | `selectors.py::plan_de_charge_equipes` |
| Taux de ponctualité | arrivées dans la fenêtre / arrivées avec fenêtre promise, `null` si aucune | `selectors.py::taux_ponctualite` |
| Distance au site, ETA | haversine arrivée↔GPS chantier ; ETA = distance / vitesse moyenne fixe (public) | `field_services.py::distance_to_site`, `selectors.py::intervention_public_payload` |
| Temps passé sur site | première entrée, dernière sortie, durée en minutes depuis les positions GPS | `gps_tracking_service.py::presence_intervention` |
| Série manquantes | séries attendues (nomenclature) − relevées | `selectors.py::serials_attendus_intervention`, `services.py::series_manquantes_ci`, `::_series_manquantes_au_parc` |
| État de garantie agrégé du parc du chantier | pire état parmi les équipements en service ; « expire bientôt » ≤ 90 jours | `serializers.py::get_parc_garantie_etat` |
| Avertissements de clôture | solde non facturé / non encaissé (état de la vente de `ventes.selectors.etat_vente`, seuil 0,01), réception définitive, séries, pack | `services.py::avertissements_cloture` |
| Compteurs de DA par statut | agrégat par statut | `selectors.py::comptes_demandes_achat_par_statut` |
| Écart devis ↔ chantier | comparaison nomenclature gelée / devis courant, servie en détail seulement | `services.py::divergence_devis_chantier`, `serializers.py::get_divergence_devis` |
| Production attendue vs mesurée, ratio de performance, écart Pmax par chaîne | recette IEC | `services.py::pr_mesure_recette`, `::compute_iv_ecart`, `::comparaison_recette_ci` |

---

## 8. Ce qui n'a pas été vérifié (à reprendre par une lane suivante)
- Récepteur compta de l'enquête NPS à la réception (cité par un commentaire de `services.py`, jamais ouvert).
- Détail des routes de `apps/documents` (actes, PV, BL, pack PDF) : seulement la ligne CODEMAP lue.
- Contenu réel de `views/commissioning.py::get_permissions`, `views/livraison.py`, `views/kitting.py` au-delà des noms d'actions (extraits par recherche de motifs, pas lus ligne à ligne) ; l'entrée « Fiche de recette sous PV signé » vient du CODEMAP.
- Libellés réglables des statuts (source Paramètres APAR54) : seul le fait qu'ils existent côté écran a été lu.
- Calcul client des synthèses de liste : seules les fonctions citées ont été repérées par leur commentaire ; leur règle de « retard » n'a pas été lue.
- Aucun test n'a été exécuté, aucune base ni conteneur lancés (consigne de la lane).
