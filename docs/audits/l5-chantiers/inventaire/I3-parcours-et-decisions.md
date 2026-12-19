# I3 — Parcours qui touchent le module Chantiers, décisions déjà prises, travail ouvert (19/12/2026)

Lane d'inventaire, lecture seule. Aucun code touché, aucune commande git. Règle d'ancrage : chaque affirmation vient d'une lecture faite
pendant cette session (dossier d'audit, fichier mémoire, plan, ou `grep` du code). Quand je cite un constat d'audit sans avoir relu le code
moi-même, je le dis « (audit) ». Ce qui n'a pas été vérifié est marqué **non vérifié**.

Sources lues : `docs/audits/METHODE.md` (table PA/PF, l. 315-324), `docs/audits/unites.yml` (unité J2 l. 350, parcours PA2/PA4/PA5/PA6/PA7),
dossiers PA5 (07/11), PA6 (06/11), PA7 (08/11), PA4 (02/11), PA2 (08/11), `2026-11-10-chantier-sav-verifie.md`, `2026-10-08-chantiers.md`,
`2026-10-26-chantiers-revue.md`, `2026-11-10-chantiers-verifie.md`, `docs/plans/PLAN_AUDIT_CHANTIERS.md`, `docs/audits/decisions.yml` (724 décisions,
filtrées), les fichiers `docs/claude-memory/` listés dans la mission, `docs/CODEMAP.md` §4/§6.
Non lus en entier : les dossiers `2026-10-11`, `10-30`, `11-01`, `11-04-chantiers-verifie.md` (grep ergonomie seulement), le détail des 20 tâches
d'acceptation `docs/audits/acceptation/ACHT/`, et les parcours PF13 (passe-outre) et PF14 (actes) en dossier (je n'ai lu que leurs tâches au plan).

---

## 0. Ce qu'est le module aujourd'hui (repères pour tout le reste)

- Unité d'audit **J2 « Signature → chantier → interventions → réception »**, groupe **ACHT**, plan `docs/plans/PLAN_AUDIT_CHANTIERS.md`
  (`unites.yml` l. 350-380). Elle possède : `backend/django_core/apps/installations/**`, `apps/outillage/**`,
  `frontend/src/pages/installations/**`, `frontend/src/features/installations/**`, `frontend/src/pages/interventions/**`,
  `frontend/src/pages/outillage/**`, `frontend/src/api/installationsApi.js`, `outillageApi.js`.
- Statut registre : ACHT « vérifié » (contre-visite du 10/11, 122/122 tâches cochées, 0 écart S1-S2) ; ACSV (PA5) « vérifié pour sa part construite »
  le 10/11 (72/72 cochées) ; AAPV (PA6) et AMON (PA7) ont leurs propres groupes.
- Routes écran (`docs/CODEMAP.md` l. 509) : `/chantiers`, `/chantiers/demandes-achat`, `/chantiers/approvisionnement`, `/chantiers/import`,
  `/interventions`, `/planification`, `/planification/suivi-gps`, `/ma-journee`, `/parc`, `/atelier`, `/atelier/kits`, `/production` (+ `/parc`,
  `/analytique`, `/garanties`, `/co2`, `/nettoyages`, `/rapports`, `/portail-client`), `/outillage`.
- Périmètre « cœur + GPS » (`CODEMAP.md` l. 285, SOLMVP13) : sous-traitance, prix négociés (écran d'écriture), documents-projet, suivi-projet
  (jalons/modèles/réunions), consultations fournisseurs (RFQ), astreintes, indisponibilités et récurrences CRUD ont été **retirés des écrans ET des
  endpoints** ; modèles et tables gardés. Ne pas les ressusciter dans la maquette.
- Pages de la fiche : `frontend/src/pages/installations/InstallationDetail.jsx` (7 onglets au 08/10, `2026-10-08-chantiers.md` l. 66), `InstallationsPage.jsx`,
  `ChantierApprovisionnement.jsx`, `ChantierChecklist.jsx`, `ChantierPhotos.jsx`, `ChantierTimeline.jsx`, `ChantierGateTimeline.jsx`, `PlanificationPage.jsx`,
  `contrats/ContratsChantier.jsx`, `SupprimerChantierDirecteur.jsx`, `ParcInstallePage.jsx` ; terrain : `pages/interventions/MaJourneePage.jsx`,
  `InterventionsPage.jsx`, `features/installations/{InterventionFieldExecution,InterventionCapturePanels,PlanPoseTerrain,CalepinageRetenuCard,SignatureClientPanel,TourneeStops}.jsx`,
  pages publiques `InterventionRapportPublicPage.jsx`, `InterventionSuiviPublicPage.jsx`.
- Contrats JSON du module (couture avec le front, gardés par `check_api_shapes.py`) : `apps/installations/contract_samples/*.json` — 21 fichiers dont
  `chantier_approvisionnement`, `calepinage_retenu`, `calepinage_plan_pose`, `chantier_planifier_pose`, `chantier_avertissements_cloture`,
  `assistant_chantier_etat`, `assistant_chantiers`, `intervention_presence`, `intervention_serials_attendus`, `field_sync_ops`, `etapes_chantier`,
  `parcours_etapes_chantier`, `recette_ci`, `recette_pompage`, `recurrences_intervention` (listés par `ls`, session). **Règle PACT10 : changer la
  forme d'une réponse = changer d'abord le contrat, seul, sur `main`.**

---

## 1. Parcours qui entrent dans le module, le traversent, ou en sortent

Légende : « couture » = ce qui casse si l'écran ou le service chantier change ; ancre `fichier::symbole`.

### 1.1 Signature du devis → chantier créé  (PA3 / PA5.01, ENTRÉE)
1. La commerciale fait signer / accepte le devis (écran devis ou lien client). Le serveur émet l'événement `devis_accepted`
   (`core/events.py`, bus synchrone).
2. `apps/installations/receivers.py::_creer_chantier_on_devis_accepted` (l. 37-39) appelle
   `apps/installations/services.py::create_installation_from_devis` (l. 834) : un chantier par devis et par société (idempotent ; contrainte unique
   testée `tests_acht_chantier_unique.py`, audit PA5 §5). La nomenclature du devis est figée dans `Installation.bom` (JSON).
3. Le même événement ouvre le dossier réglementaire 82-21 pour le C&I (`receivers.py::_ouvrir_dossier_8221_ci`, l. 72), ouvre le suivi du lead
   (`crm/receivers.py`, lead → « Signé »), crée l'acompte et réserve le stock (CODEMAP l. 606 ; « accepter crée l'acompte, le chantier et réserve le stock »,
   D-ADNV-3).
4. À la création des quatre actes contractuels (voir 1.5), le chantier devient « dossier » complet.
5. Le technicien ou le responsable ouvre `/chantiers/:id` ; toast « Voir le chantier » après acceptation (ACHT105,
   `2026-10-26-chantiers-revue.md` l. 38).
- Retour arrière : le lead sort de « Signé » → `ventes.services.annuler_acceptation` + événement `devis_acceptation_annulee` →
  `receivers.py::_annuler_chantier_on_acceptation_annulee` (l. 57) annule le chantier (drapeau, jamais supprimé) ; 409 s'il existe une suite réelle
  (`selectors_annulation.py::blocage_annulation_acceptation`) — `docs/claude-memory/lead-sortie-signe-desaccepte.md`.
- V2 d'un devis déjà accepté : chantier rattaché (`services.py::_rattacher_chantier_de_revision`), nomenclature et réservations réalignées tant que le chantier
  n'est pas « Installé » (D-ASTK-173 = « Réaligner », 07/10/2026, construit par ASTK177).
- **Coutures** : l'écran change le nom/étapes de statut → `frontend/src/features/installations/statuses.js` + `contract_samples/etapes_chantier.json` ;
  `Installation.bom` est lue par stock (besoin), SAV (parc), documents (fiche de remise) ; la liste « à facturer » lit `services.py::chantiers_a_facturer` (l. 6701) ;
  le garde d'intégrité nocturne `reporting/integrity.py::devis_acceptes_sans_chantier` (l. 18) casse si le rattachement change.
- Défaut connu : désacceptation puis V2 → chantier rattaché mais resté annulé (C-ACSV-001, tâche ACSV1, cochée au 10/11).

### 1.2 Calepinage retenu → plan de pose → terrain  (PA2 → chantier, ENTRÉE)
1. Le bureau de conception retient une variante (`apps/calepinage/services/variantes.py::retenir_variante`) ; le calepinage retenu devient LA conception
   (D-ACAL-3/23 : le chantier lit l'instantané figé de la version ACCEPTÉE en vigueur, `calepinage-decisions-fondateur.md` l. 12).
2. Sur la fiche chantier : carte « Calepinage retenu » (`frontend/src/features/installations/CalepinageRetenuCard.jsx`) alimentée par
   `apps/installations/selectors.py::calepinage_retenu_du_chantier` (l. 36) et `calepinage_retenu.py::bloc_calepinage_retenu` ; elle affiche kWc et
   modules VENDUS (lignes du devis) et l'écart au dessin (ACAL274 coché, C-ACAL-118).
3. Route `GET chantiers/<id>/plan-pose/` (`views/installation.py::plan_pose`, l. 1158 → `calepinage_retenu.py::plan_pose_du_chantier`, l. 94) ; bouton
   « Plan de pose (PDF) » (ACAL903, BLOQUÉ : code livré 22/11, preuve en direct due à ACAL1031).
4. Terrain : `features/installations/PlanPoseTerrain.jsx` ; onglet « Plan » dans Ma journée y compris réseau coupé (ACAL589, BLOQUÉ idem) ; points de
   contrôle de pose ajoutés à la checklist du chantier à sa première matérialisation (`checklist_calepinage.py::items_de_pose`, l. 41 ; ACAL597, BLOQUÉ).
5. Isolement mesuré vs seuil société : ACAL670 (BLOQUÉ, même cause).
- **Décisions** : D-ACAL-58 le plan de pose d'un chantier est lisible par qui lit le chantier ; D-ACAL-231 chaînes classées par numéro sur les documents de
  chantier (en place) ; D-ACAL-234 bloc DXF `MODULE_POSE`.
- **Coutures** : contrats `calepinage_retenu.json`, `calepinage_plan_pose.json`, `chantier_planifier_pose.json` ; si la fiche chantier réorganise ses
  onglets, la carte et le bouton PDF doivent suivre ; la liste des chaînes d'un chantier se lit par numéro (restes du calepinage, 06/12, `restes-calepinage-reponses-0612.md`).

### 1.3 Visites techniques ↔ chantier  (PA1 → chantier)
1. Visite d'abord, signature après (D « visite d'abord », 12/12/2026) : le client demande sa visite gratuite depuis la page de devis (créneaux souhaités) ; la
   commerciale confirme ; « Visite faite » en un geste. La signature n'est ouverte qu'ensuite (`signature_ouverte`) ; l'agricole garde la signature au premier
   devis (à confirmer par Reda).
2. La visite (`VisiteTerrain`) est la SEULE source du rendez-vous (D-VIS-2, 05/12) ; le lead porte les champs dérivés.
3. Côté chantier : une visite C&I validée est exigée pour passer « En cours » sur un chantier MT (`installations/services.py` l. 5888, CIQ630) ; les relevés de la
   visite pré-remplissent les colonnes du lead que lit le chantier (l. 497, CIQ607). La fiche d'un chantier est lue côté visites par
   `visites/selectors.py` (liens : lead, client, chantier, devis, l. 487, AVIS2).
- **Coutures** : si l'onglet « Infos » du chantier change, le lien visite ↔ chantier (AVIS2) et la garde C&I (CIQ630) sont à préserver.

### 1.4 Bon de commande / approvisionnement → matériel du chantier  (PA6, TRAVERSE)
1. Onglet « Matériel » → page `ChantierApprovisionnement.jsx` ; serveur `GET chantiers/<id>/approvisionnement/` (`views/installation.py::approvisionnement`, l. 1146) :
   requis / déjà sorti / réservé / disponible / en commande / reçu / manque net + « Prêt à poser » avec raisons (ACHT104-110, revue 26/10). Calcul
   `apps/stock/services.py::compute_besoin_materiel` (l. 2492).
2. « Commander les manques » → `views/installation.py::commander_besoin` (l. 1169) → un BCF brouillon PAR fournisseur (surcharges, sans-fournisseur signalés) ;
   le chantier passe « Matériel commandé » à l'ENVOI du BCF (décision fondateur 26/10 : « matériel commandé = BCF envoyés », un brouillon ne sécurise rien).
3. Demande d'achat → approbations → `generer-bcf` ; il faut `achats_commander` (ACHT54) ; approbation `approuver_demande_achat`.
4. Réception fournisseur (`stock/`) : séries/lots par ligne ; l'événement `reception_fournisseur_confirmee` → `receivers.py` (GR/IR, séries entrepôt, réservation chantier,
   l. 94-125) ; annulation → contre-passation (l. 128-158). BCF → chantier d'origine cliquable.
5. Rattachement : `bon_commande_cree` → `_rattacher_chantier_on_bon_commande_cree` (l. 186).
6. Sortie au chantier : `consume_reservations` (`services.py` l. 1317) au passage « Installé » ; retours de matériel `views/retour_materiel.py` ; F11 (consommation) de
   l'intervention (`field_capture.py::validate_consommation`).
- **Coutures** : `chantier_approvisionnement.json` ; tout nouveau bandeau « Prêt à poser » doit lire le contrat ; D-AAPV-3 (une F11 ne libère que les produits de la F11) ;
  D-ADVS-5 (désacceptation refusée si BCF envoyé ou DA commandée) ; constats PA6 = groupe AAPV, voir §3.3.

### 1.5 Contrats et actes du chantier : contrat, livraison, réception, quitus  (documents, SORT du chantier)
1. À la création du chantier, quatre actes (`apps/documents/models.py::ActeContractuel`, `ModeleActe` ; code `apps/documents/contrats/`) : (1) contrat de démarrage
   (paiements du devis final + garanties), (2) livraison du matériel (deux versions : reste à régler / 90 % payé), (3) réception des travaux (signée client),
   (4) quitus + garanties à solde complet. `documents/contrats/services.py::emettre` (l. 516) ; rendu FR + AR dans `contrats/rendu/`.
2. Onglet « Contrats » de la fiche : `pages/installations/contrats/ContratsChantier.jsx` (+ `SignatureActeDialog.jsx`, éditeur d'acte). Gestes : émettre, régénérer,
   rouvrir, signer sur place, « signé sur papier », envoyer par WhatsApp.
3. Lien public `/acte/<jeton>` (`documents/public_urls.py` : `acte/<token>/`, `etat/`, `signer/`) : le client lit et signe au doigt (contrat, livraison, réception ;
   jamais le quitus) ; lien 30 jours, mort si l'acte est rouvert ou si le chantier est annulé. Ligne posée au chantier à la signature, sans notification (non construit).
4. Livraison du matériel : `SignatureLivraisonDialog.jsx`, `livraison_pdf.py`, `livraison_client_notify.py::notify_livraison_transition`.
5. PV de réception / bon de livraison / dossier de remise / attestation : `apps/documents/builders.py` (`generate_pv_reception`, `_servir_signe`) ; refus 409 sur chantier annulé ou
   non installé.
- **Coutures** : texte des actes = `docs/contrats/conception.md` ; logo = `apps.ventes.selectors.logo_entete_html` (jamais un autre logo) ; l'onglet change ⇒
  `ContratsChantier.test.jsx` et `InstallationDetail.acht57.test.jsx` (cas Directeur) ; le quitus exige la vente soldée dans l'ERP ; `contract_samples/acte_public.json`.

### 1.6 Factures et paiements liés aux étapes  (PA4, SORT et ENTRÉE)
1. Gate « acompte avant planification » : `planification_pose.py::_garde_acompte` (l. 106) ; « payée » doit être l'ENCAISSÉ réel
   (`ventes/selectors_facturation.py::acompte_paye_pour_devis`, C-AARG-003, AARG3).
2. Jalons à facturer : passage « Installé/Réceptionné » → `services.py::notifier_jalon_a_facturer` (l. 6546) ; liste « À facturer » = `chantiers_a_facturer` (l. 6701).
3. Facture d'un ticket SAV : `ventes/domain/facturation_ops.py::generer_facture_ticket_sav` (voir 1.7).
4. Annulation de facture → `facture_annulee` → `receivers.py::_rouvrir_reservation_on_facture_annulee` (l. 209).
- Recul RÉCEPTIONNÉ → INSTALLÉ : jalon de réception remis à faux (C-AARG-049, AARG46, `services.py::changer_statut_chantier`, l. 6070).
- **Coutures** : « Planifier la pose » (`chantier_planifier_pose.json`) refuse sans acompte encaissé ; la liste « À facturer » lit ces fonctions (tuile de tableau de bord : non vérifié).

### 1.7 Interventions → réception → parc installé → SAV / garanties / monitoring  (PA5, SORT)
Étape par étape (dossier PA5, 8 étapes) :
1. **Planning** : `PlanificationPage.jsx` (glisser-déposer, `confirmerDrop`), création d'interventions (une pose, des « standard » : `views/installation.py::creer_interventions_standard`,
   l. 1446) ; technicien et équipe ; replanification en masse (`services.py::previsualiser_replanification_masse`). Agenda : `reporting/calendar.py` lit chantiers et interventions
   par `scoper_chantiers` / `scoper_interventions`.
2. **Ma journée / terrain** : `MaJourneePage.jsx` (ce que fait le technicien, hors-ligne) → `field_sync.py::_apply_one` (lot d'ops rejouables, société posée serveur) ; checklist, consignes
   de sécurité (`signer_safety`), photos obligatoires, séries scannées (jauge N/M), signature client, retour dépôt ; statut dérivé par `services.py::changer_statut_intervention`.
   GPS : notice acceptée une fois (loi 09-08), suivi automatique en route/sur site, purge 30 j.
3. **Avancement / jalons** : `ChantierTimeline.jsx`, `ChantierGateTimeline.jsx`, `jalon_reception.py` ; jalons publiés au portail client (`portail/selectors.py::jalons_du_chantier`, l. 97).
4. **Mise en service** : `views/installation.py::mise_en_service` (l. 586) + fiche IEC `views/commissioning.py` ; réceptionne le chantier d'office (C-ACSV-025/046).
5. **Réception** : PV (provisoire), réserves (`lever_reserve_chantier`, `services.py` l. 2847), réception définitive (`raison_refus_reception_definitive`, l. 2921 ; D-ACSV-1 :
   plancher sur la date prévue, dérogation tracée), pack de remise (`pack_remise`, l. 1768), signature client (`signer_client`, l. 1016).
6. **Parc** : `sav/services.py::sweep_bom_to_parc` (l. 135, appelé `installations/services.py` l. 5801-5813 APRÈS le changement de statut) et `assurer_equipement_chantier` (l. 244) :
   un équipement par unité (ACHT94 : « les biens à garantie sont suivis à l'unité »).
7. **SAV** : ticket (`sav/`) lié équipement/chantier ; garantie remplacement (D-ASAV-1) ; « garantie à confirmer », jamais facturé d'office (D-ASAV-2) ; réserve → ticket
   (`ajouter_reserve` avec « créer un ticket »).
8. **Monitoring** (PA7) : abonnement lié au chantier réceptionné (`monitoring/services.py::creer_abonnement_monitoring`, C-AMON-011) ; `chantier_annule` doit résilier l'abonné (APOD15 ouverte).
- **Coutures** : événement `chantier_receptionne` (`core/events`, émis `services.py` l. 6149) ; `reporting/integrity.py::chantiers_receptionnes_sans_parc` (l. 33) et
  `interventions_non_terminees_chantier_clos` (l. 69) ; table `installations/parcours/PA5.json` (garde `check_parcours.py`, déclarée à resynchroniser par ACSV41 — fait) ; si
  « Mise en service » est renommée ou fusionnée avec « Réception » à l'écran, le statut canonique écrit (C-ACSV-025) et la date de garantie (C-ACSV-046/136) sont à garder.

### 1.8 Portail client et liens publics  (SORT)
- Portail : jalons du chantier (`portail/selectors.py::jalons_du_chantier`, `_prochain_jalon_pour_chantier` de `views_client.py` l. 112), PV/BL signés partagés
  (`ged/services.py::partager_document_avec_client_portail`, C-ACSV-043 → APOD21 ouverte pour le changement de client).
- Liens publics du module (`installations/public_urls.py`) : `intervention/<token>/` (suivi), `intervention-rapport/<token>/` (+ `pdf/`, `photo(s)/<att_id>/`) ; D-APUB-4 :
  lien du compte rendu d'intervention expire à 90 jours et se révoque (11/11). Actes : `documents/public_urls.py`.
- Pages : `InterventionRapportPublicPage.jsx`, `InterventionSuiviPublicPage.jsx`, page publique d'acte (`pages/installations/contrats/`), `InterventionLiensPublicsPanel.jsx`.
- **Coutures** : tout changement de PV/jalon change ce que le client voit ; réserve ajoutée sur un PV signé ne doit pas regénérer le PDF servi (C-ACSV-040, ACSV30 ok).

### 1.9 Assistant IA (actions chantiers)  (TRAVERSE)
- `apps/installations/agent_actions.py` : `installations.intervention.planifier_visite` (l. 55), `installations.chantier.commander_besoin` (l. 125),
  `installations.chantier.etat` (l. 188), `installations.chantiers.liste` (l. 227), `installations.planning.suggerer` (l. 274), `installations.chantier.planifier` (l. 324) ;
  routes `views/assistant.py`, `selectors_assistant.py`, `planification_pose.py` ; contrats `assistant_chantier_etat.json`, `assistant_chantiers.json`. Carte dédiée côté front
  `features/ia/cartes/modules/Cartes<Module>.jsx`, chemin d'écran servi par `contract_samples/assistant_ecrans.json` (CODEMAP l. 437-438).
- Règle : l'assistant exécute « presque rien » sans confirmation (D-COP-5, liste blanche `ACTIONS_DIRECTES`) ; D-ADNV-3 (05/12) : « accepter le devis » depuis l'assistant sans carte
  créerait chantier + acompte + réservation (décision `carte_accepter`).
- **Coutures** : renommer un écran ou une route chantier sans mettre à jour `assistant_ecrans.json` casse « ouvrir ce chantier » ; les clés des contrats `assistant_*` sont figées.

### 1.10 Tâches et agenda  (TRAVERSE)
- « Ma journée » côté `taches` : `apps/taches/selectors/journee.py` (l. 620) lit les interventions du jour de l'utilisateur par `installations.selectors.affectations_pour`.
- Agenda société : `reporting/calendar.py` (l. 220-394 : lecture bornée par `scoper_*`, replanification par glisser, `services.replanifier`) — D-ACHT-VER4-1 : le technicien voit
  seulement ce que voit sa portée ; ACHT137 corrigé.
- Tâche d'un chantier assignée : `installations/livraison_client_notify.py::assigne_tache_chantier` (l. 39).
- **Coutures** : changer le sélecteur d'affectation change « Ma journée » et la tournée ; le calendrier dépend du champ `date_prevue` et du drapeau `annulee`.

### 1.11 Pilotage / reporting  (SORT)
- Intégrité nocturne : `reporting/integrity.py` (trois contrôles chantier cités plus haut). KPI achats : `reporting/p2p_kpi.py` (`comptes_demandes_achat_par_statut`).
  Rapports planifiés : `reporting/scheduled_reports.py`. Production : `/production/*` (`energy_report.py`, monitoring PA7). Jeux de données BI : `installations/bi_datasets.py`.
- Alertes : jalon à facturer, BCF en retard (`stock/services.py::notify_bcf_en_retard`, porteurs du droit `achats_commander` — AAPV51).
- **Coutures** : renommer un statut ou changer « réceptionné » (statut canonique) fait varier le taux d'attache (C-ACSV-025) et le contrôle « réceptionné sans parc ».

### 1.12 Annulation, suppression, passe-outre du Directeur  (TRAVERSE)
- Annulation `views/installation.py::annuler` (l. 650), réactivation `reactiver` (l. 712). Suppression (au-delà de « Planifié ») uniquement par passe-outre du Directeur
  (`SupprimerChantierDirecteur.jsx`, `core/passe_outre.py`) ; chantier clôturé : puissance installée et client modifiables en passe-outre.

---

## 2. LISTE « NE PAS CHANGER » (comportements figés)

Une ligne chacun : comportement — décision/audit — date. Toute maquette qui les contredit doit être signalée à Reda, jamais décidée seule.

**Création, annulation, V2**
1. Un chantier par devis ; double acceptation ne duplique pas — audit ACHT (`tests_acht_chantier_unique.py`), 08/10.
2. Chantier annulé = drapeau, jamais supprimé — `lead-sortie-signe-desaccepte.md`, 08/10/2026.
3. Sortie de « Signé » refusée (409 nommant la cause) s'il y a facture non annulée, BC non annulé, dossier 82-21 déposé, chantier avancé (étape, pose planifiée, intervention, stock
   sorti), contrat SAV engagé — idem, 08/10. Preuve de signature jamais supprimée.
4. V2 acceptée réaligne nomenclature + réservations non consommées tant que le chantier n'est pas « Installé » — D-ASTK-173 (a), 07/10/2026.
5. Désacceptation refusée (409) si un BCF envoyé ou une DA commandée existe — D-ADVS-5 `refuser_409`, 03/11/2026.
6. Le chantier lit l'instantané figé de la version ACCEPTÉE — D-ACAL-23, 04/10/2026.
7. Chantier d'essai avancé : on passe par retour de matériel validé puis `annuler_chantiers_desaccepte` — `essais-prod-neutralises-2111.md`, 21/11/2026.

**Machine d'états et terrain**
8. Statuts du chantier : un pas à la fois, annulé figé, réouverture d'un clôturé = Directeur + motif — audit PA5 §5 (`raison_machine_etats`), 07/11.
9. « Matériel commandé » = BCF ENVOYÉS, pas brouillons — décision fondateur, revue 26/10/2026.
10. Checklist figée à la création — ACHT95 (a), 08/10/2026.
11. Synchro terrain : on étend `/installations/sync/` (`client_ts` + `base_updated_at`), détection de conflit `offlinesync/conflicts.py` — D-ACHT-91 (a), 08/10/2026.
12. Montants estimés d'une demande d'achat masqués (règle du prix d'achat) — D-ACHT-90, 08/10/2026 ; prix d'achat jamais visible hors droit (D-ASTK-2).
13. Technicien : AUCUN prix de vente visible dans l'ERP (lignes du devis de son chantier, SAV, explorateur de données, assistant SQL) — D-ACAL-165, 26/11/2026.
14. GPS : pas de suivi « à l'insu » ; notice acceptée une fois, bandeau visible, purge 30 j, jamais hors temps de travail, n° de récépissé CNDP saisi dans Suivi GPS —
    revue 26/10/2026 (loi 09-08 ; la docstring `models_gps_tracking.py` porte déjà « pas d'interrupteur »).
15. Parc SAV à la réception : biens à garantie suivis à l'unité — D-ACHT-94 (a), 08/10/2026 ; placeholder-par-unité (P24) NON construit, question laissée.
16. Garantie d'un équipement posé en remplacement : repart à la date du remplacement, durée du neuf, au moins la fin restante de l'ancien — D-ASAV-1 (a), 08/10/2026 ;
    planchers respectés (ACSV55).
17. Garantie de pose / légale d'un chantier réceptionné : « garantie à confirmer », jamais facturée d'office — D-ASAV-2 (a), 08/10/2026.
18. Réception définitive : plancher sur la date prévue + dérogation tracée — D-ACSV-1, 06/11/2026 ; signature client refusée sur chantier annulé SEULEMENT — D-ACSV-4, 07/11/2026.
19. Parc visible par qui voit le chantier — D-ACSV-2, 06/11/2026 ; ticket SAV : droits ventes et stock exigés, `sav_gerer` ne suffit pas — D-ACSV-3, 06/11/2026.
20. Une F11 ne libère que les produits de la F11 (autres réservations gardées pour la pose suivante) — D-AAPV-3, 06/11/2026.
21. Module Chantiers désinstallé : accepter un devis ne crée rien — D-ASOC-2 `rien_creer`, 08/11/2026.
22. Lecture des vues de liste/détail chantier exige le droit du module — D-APFS-4, 08/11/2026 ; recette de mise en service rangée avec les droits chantiers — D-ADRG-3, 11/11/2026.
23. Lien public du compte rendu d'intervention : 90 jours, révocable — D-APUB-4, 11/11/2026.
24. Plan de pose lisible par qui lit le chantier — D-ACAL-58, 22/11/2026 ; chaînes d'un chantier classées par numéro — D-ACAL-231, 06/12/2026.
25. Coupure de ce que le client voit sur le PV : aucun `prix_achat` dans les listes blanches lues (audit PA5 §5).

**Actes contractuels (24/11 → 04/12/2026, `contrats-chantier-decisions.md`)**
26. Quatre actes à la création du chantier ; pas de droit de rétractation « à domicile » ; date limite d'exécution 30 jours par défaut ; pas de pénalité chiffrée au retard de paiement.
27. Signataire = nom et qualité saisis dans le modèle de société ; devis reste sans nom de gérant (D-APDF-1).
28. FR + AR dans la même vague ; l'arabe doit être relu par un arabophone avant usage réel.
29. UN logo partout = celui du devis, via `logo_entete_html` / `_logo.html` ; jamais fond blanc sur les icônes de l'app ; l'emblème seul pour Google. Aucun logo propre à un module.
30. Textes retirés du contrat (ne pas remettre) : « si deux lignes se contredisent… », démarches réseau, « garde du chantier », tout engagement de s'occuper de la garantie.
31. Bouton « Régénérer » : acte émis non signé, tout ou rien, jamais un acte signé.
32. Durée de garantie réglable depuis le certificat tant que le contrat est brouillon (25/11) ; un champ repris d'un autre acte ne s'affiche jamais modifiable.
33. Client société : « le Client » = raison sociale, ICE sur les 4 actes, la personne nommée seulement au cadre de signature.
34. Remise par WhatsApp (lien 30 jours, mort si acte rouvert ou chantier annulé), signature à distance = nom tapé + tracé + case « j'ai lu », sans SMS ; jamais le quitus (04/12).
35. Un acte émis ou signé n'a besoin de rien : cadre société rempli seul, aucun cachet ajouté (aucune image disponible), « chaque partie en conservant un exemplaire » (04/12).
36. Le quitus est refusé tant que la vente n'est pas réglée dans l'ERP ; aucun montant ne se modifie dans un acte, l'échéancier se corrige sur la vente.

**Le Directeur peut tout (`directeur-peut-tout.md`, 03/12/2026)**
37. Un gel par statut est une règle d'équipe, jamais une impasse pour le Directeur : 409 marqué `passe_outre: "directeur"`, dialogue commun « Passer outre », en-tête
    `X-Taqinor-Passe-Outre`, ligne au journal. Ne jamais réécrire ce dialogue dans un écran ; masquer/désactiver le geste gelé est interdit au Directeur (`useEstDirecteur()`).
38. Qui est Directeur : droit dédié `passe_outre_directeur` (D-APOD-1 `marque_dediee`, 04/12) — l'Administrateur n'est pas Directeur.
39. Chantiers : suppression au-delà de « Planifié » avec ce qui lui appartient ; refus pour TOUS : matériel sorti non revenu, équipements du parc rattachés, actes émis ou signés ;
    chantier clôturé : puissance et client modifiables en passe-outre.
40. Ne se passe jamais outre : cloisonnement société, droits de lecture, vérité d'un document, unicité d'un numéro légal, journal de stock.

**Argent et stock au contact du chantier**
41. Facture jamais bloquée par la quarantaine — D-ASTK-VER-1, 16/11/2026 ; la sortie est posée et une note nomme les unités.
42. Écart d'inventaire = stock à la saisie ; RAS-TVA sur toute la TVA de la facture — `astk-decisions-fondateur.md`, 06/10/2026.
43. Les 60 % se paient AVANT la pose (règle ferme) — `strategie-v2-2311.md`, 23/11/2026 ; l'ERP ne voit pas la trésorerie réelle : ne jamais la lire dans l'ERP sans le lui demander.
44. Réponse à un cahier des charges : tout PDF client passe par `/proposal` (règle CLAUDE.md n°4) ; `Produit.prix_achat` jamais dans un PDF.

**Interface (décisions de forme qui valent pour toute maquette)**
45. Règle des refus (D-ACAL-228, 06/12) : l'écran dit en clair ce qui ne va pas et dans quel champ, jamais un numéro d'erreur.
46. Rampe bleu → or, direction maquette v2 « fait foi partout » (D-ACAL-182 à 194, 05/12 ; 18/12 : D-ACAL-281 « le plan est réécrit », la maquette v2 fait foi).
47. Maquettes : « construit » = capture à la taille de la maquette à côté d'elle, relecteur neuf, verdict FIDÈLE/PROCHE/ÉLOIGNÉ/ABSENT (`maquettes-comparer-avant-de-dire-construit.md`, 22/11/2026).
48. Rien déployé par la lane : la session L5 du calepinage fait exception (06/12) ; toute autre session s'arrête à la fusion (CLAUDE.md).

---

## 3. Tâches encore ouvertes qui touchent le module

### 3.1 `docs/plans/PLAN_AUDIT_CHANTIERS.md` — `[ ]` et `[BLOCKED]` (relevé par `grep`, l. 242-631)
**Ouvertes `[ ]` (passe-outre du Directeur, groupe APOD, M2/M3)**
- APOD10 — déléguer à `core.passe_outre.est_directeur` les deux copies chantier de la règle « qui est Directeur ».
- APOD11 — offrir au Directeur le changement de client d'un chantier clôturé sur la fiche.
- APOD12 — taire le refus après « Annuler » du dialogue de passe-outre (fiche chantier, dossier contractuel).
- APOD13 — contrat partagé pour les étapes supprimables du bouton « Supprimer le chantier » (UI = serveur).
- APOD14 — nommer, dans l'effet relu, les documents déjà remis à l'ancien client quand le client d'un chantier clôturé change.
- APOD15 — résilier l'abonnement de supervision d'un chantier supprimé et l'annoncer.
- APOD16 — réouverture et annulation d'un chantier clôturé par le passe-outre commun.
- APOD17 — tests chantiers du Directeur sur le droit dédié `passe_outre_directeur` (`useEstDirecteur`).
**Ouvertes `[ ]` (dossier contractuel, groupe ACTR, M2/M3)**
- ACTR45 — borner la date « Signé sur papier » (émission → aujourd'hui) · ACTR46 — dialogue WhatsApp : numéro et durée servis par le serveur · ACTR47 — avertir
  qu'un client « ne plus contacter » avant « Ouvrir WhatsApp » · ACTR48 — formulaire de signature public seulement après « Télécharger le PDF » si l'aperçu échoue ·
  ACTR49 — vraie cause d'un échec de la page publique (429 « trop de tentatives », FR+AR) · ACTR70 — nom du signataire d'une société = la personne, jamais la raison sociale ·
  ACTR71 — afficher `avertissements_geste` (plus un toast vert) · ACTR72 — bandeau « chantier annulé » sur le 409 `chantier_annule` · ACTR73 — recharger le dossier après un refus d'état ·
  ACTR74 — remettre l'onglet Contrats à zéro quand le chantier change · ACTR75 — dire « sauf par le Directeur » dans les dialogues de signature · ACTR76 — désactiver
  « Aperçu (PDF) » tant que non enregistré · ACTR77 — intituler l'aperçu avec l'état rechargé de l'acte.
**`[BLOCKED]` (code livré, preuve en direct due)**
- ACAL589 plan de pose dans Ma journée y compris hors-ligne · ACAL597 points de contrôle de pose à la checklist · ACAL670 isolement jugé sur seuil société · ACAL903 bouton
  « Plan de pose (PDF) » — tous : preuve due à **ACAL1031** (acceptation de la vague 2).
- APRF39 / APRF40 / APRF41 (listes précalculées : ordres d'assemblage, pièces jointes d'interventions, replanification en masse) — acceptation live à jouer, démo trop petite ;
  ne pas reconstruire.
- DONE LOG l. 728 : **ACHT123 acceptation jouée NON cochée** (30/10) : 4 étapes FAIL — `window.confirm` natif à l'enregistrement de mise en service sans production/tension
  (`InstallationDetail.jsx` l. 626-631) ; GET `crm/assignable-users/` 403 + console.error pour un Technicien sur /chantiers (`Installa…`, ligne coupée, **non vérifié si corrigé depuis**).

### 3.2 Tâches ouvertes touchant le chantier mais rangées dans d'autres plans (relevé partiel par grep)
- `PLAN_AUDIT_DOCUMENTS.md` : APOD20 (copie « Directeur » du dossier contractuel), APOD21 (le nouveau client reçoit TOUS les documents du chantier au portail), APOD22 (dire au Directeur
  que le client perd l'accès au portail en rouvrant un acte signé), ACTR2 (V2 acceptée → actes émis non signés repassent en brouillon), ACTR3 (signaler un acte signé périmé / avenant),
  ACTR4, ACTR6 (avertir qu'un PV ne correspond plus aux paiements), ACTR7 (quitus repasse brouillon si la vente n'est plus soldée), ACTR8 (écrire la durée de pose sur le chantier à
  l'émission du contrat), ACTR30-32 (`version` du corps de signature ; `duree_jours`, `client_oppose` servis) ; ADOC170 (acceptation live ADOC, BLOQUÉ : attend ADOC71/73/126 chantiers…).
- `PLAN_AUDIT_FACTURATION.md` : APOD72 (retours de matériel validés du chantier déduits de ce que l'annulation de facture rend au stock), APOD71.
- `PLAN_AUDIT_SAV.md` : AMON104, AMON105 (garantie de production : réel/écart non mesuré, borne au dernier relevé) ; ALEC17 (masquer `cout` du ticket SAV) ; AMSG90 (lien client du ticket).
- `PLAN_AUDIT_STOCK.md` : ASTK239 (acceptation live ASTK), ASTK248 (sorties libres ne prélèvent pas la quarantaine ; la facture reste ASTK250, GATED).
- `PLAN_AUDIT_TRANSVERSE.md` : ADRG77 (cacher l'export CSV navigateur chantiers si case décochée), ACTR30.
- `PLAN_AUDIT_CALEPINAGE.md` : ACAL1031 / ACAL1254 (acceptations live vague 2 et recette), ACAL590 (feuille A4 par pan dans le plan de pose, BLOQUÉ), ACAL2029.
- **Non vérifié** : le décompte exact par plan ; je n'ai pas relu chaque ligne `[ ]` des plans hors CHANTIERS (grep filtré sur « chantier / ACSV / AAPV / AMON / installation »).

### 3.3 Défauts connus non corrigés (relevés comme « optionnel » ou « limites » des dossiers)
Parcours PA5 §7-8 (07/11, suites de la contre-visite 10/11) :
- `resoudre_reserve` peut rouvrir une réserve après la définitive ; deux GET simultanés du PV après une levée → deux versions GED (lus, non rejoués).
- Le recul « Installé » → « En cours » ne rend pas le stock consommé (`_apply_stock_statut_effects` sans branche de recul) — à instruire avec la F11.
- « Facturer » un ticket sans pièce ni main-d'œuvre crée un brouillon à 0 ligne ; un ticket sous 30 j d'une pose devient « récidive » (voulu ou non ?).
- Le PV/BL signés d'un chantier annulé doivent-ils quitter « Mes documents » ? (à décider plus tard).
- Technicien sur un ticket sans équipement daté : peut cocher « sous garantie » à la main → « Facturer » = facture à zéro ; aucune décision fondateur trouvée (10/11, règle à confirmer).
- Non couvert par PA5 : écrans en navigateur (le chemin d'écran n'a été déduit que par `grep`), Django admin, aval financier de la définitive (retenue de garantie : `reception_chantier` sans lecteur),
  quotas ASAV122, SLA, cycle des RMA, PDF du rapport d'intervention, photos hors-ligne, documents HSE C&I, gabarits arabes, enquête NPS.
- Preuves en direct jamais jouées : ACSV21, 23, 24, 70, 100, 101 (tâches « API seulement ») ; ACHT130, 131, 133, 134, 136, 137 n'ont que leurs tests (pas de rejeu).
- Contre-visite ACHT du 10/11 : ACHT130 jusqu'à 168 h de main-d'œuvre possibles sur un brouillon ; ACHT132 saisie fusionnée après un premier envoi expiré sort en conflit (visible, rejouable) ;
  les activités de l'agenda non bornées par la portée en lecture ni en écriture (ACHT136, 137).
- Revue 26/10 §5 : l'avertissement « séries manquantes » à « Terminée » n'est pas encore affiché dans Ma journée ; `GET chantiers/<id>/` répondait 404 au technicien responsable (onglet
  « Infos client » vide) ; `seed_demo` refuse si la société démo n'a pas `est_demo=True`. **Non vérifié** si corrigé depuis (les dossiers du 04/11 et 10/11 n'en parlent pas ; D-ADOC-VER4-1 et ERR-CHT-TECH-CHANTIER-404 traitent le sujet des documents).
- ACHT61 / ACHT105 : le toast « Voir le chantier » et l'appel auto « Départ dépôt » n'ont pas de test ; `SigneDialog.jsx::confirmer` n'a pas de toast (verifie 01/11).
- ACHT110 : la Pose de démo garde la date du premier `seed_demo` (« Ma journée » vide les jours suivants, nightly QA).
- Parcours PA6 : constats rangés en tâches AAPV (nombre exact non recompté) ; à lire avant de toucher l'onglet Matériel : double sortie de F11, facture OCR, GR/IR, RAS-TVA — ne sont pas des écrans chantier.
  Ceux qui touchent l'écran chantier : C-AAPV-060 (disponible plafonné au stock), C-AAPV-061 (tarif en vigueur sur « Commander le besoin »), C-AAPV-064 (deux « Générer le BC » entrelacés),
  C-AAPV-086 (F11 multi-interventions), C-AAPV-082 (déjà sorti = sorties de la vente) — tâches AAPV15/16/28/31/18, toutes cochées selon le plan (non relu une à une).

---

## 4. Décisions encore ouvertes ou « à confirmer par Reda » qui concernent le chantier

`decisions.yml` (724 entrées, `date_maj` 2026-12-05) : seulement 2 `reponse: ouverte` — D-ACAL-61 (réglages société du calepinage pour un Commercial) et D-AGR-15 (texte CLAUDE.md agricole). Aucune
n'est chantier. Mais plusieurs « réponses » sont des choix pris par un agent ou une session, marqués à confirmer :

1. **Pose du devis agricole** : « l'agricole garde la signature au premier devis, à confirmer par Reda » (`visite-dabord-1212.md`, 12/12).
2. **Textes des actes** (`contrats-chantier-decisions.md`) : les paraphes retirés et formulations « sans signature manuscrite ni cachet » = interprétation de l'orchestrateur, à confirmer ; liste juriste
   `docs/contrats/juridique.md` § 4 point 17 ; textes par défaut PAS un avis juridique ; arabe à relire ; plafond du poids de page 4 255 Ko choisi seul (04/12).
3. **Directeur, décisions par document prises en construisant, à confirmer** (`directeur-peut-tout.md`, 03/12) : acte émis réémis dans le même geste ; acte signé rouvert à refaire signer ; suppression de
   paiement dont la quittance est émise (l'autre voie = refuser à tous) ; onduleur et batterie non appliqués sur un devis figé ; ce qui reste fermé à tous (devis signé électroniquement, sortie de
   « Signé » avec suite réelle, fiche produit à mouvements, avoir remis en stock).
4. **D-ACTR-1 à D-ACTR-14** (05/12) sont répondues dans `decisions.yml` (ex. 1 `brouillon_auto`, 3 `avertir`, 7 `ecrire_a_l_emission`, 12 `permis_affiche`) mais leurs tâches (ACTR2-8, 30-32, 45-49, 70-77)
   sont encore `[ ]` : les décisions sont prises, le travail ne l'est pas. Je n'ai **pas** relu le détail des 14 options.
5. **P24** (placeholder de parc par unité) : conflit avec ACHT46, « question fondateur, non construit » (revue 26/10) — ensuite tranché par D-ACHT-94 (a) « suivis à l'unité » (08/10), mais la revue du 26/10
   la garde ouverte : **non vérifié** si elle est refermée.
6. **GPS** : n° de récépissé CNDP à saisir par Reda (« non encore déclaré » en démo) ; la revue du 26/10 liste « décisions à confirmer par le fondateur » (GPS automatique après notice, matériel commandé = BCF envoyés).
7. **Questions de règle laissées dans les contre-visites** : technicien qui coche « sous garantie » (10/11) ; récidive comptée sur la pose (ACSV50) ; PV signé d'un chantier annulé dans « Mes documents » ;
   pénalité de disponibilité (D-AMON-2 `affichage_interne`, répondue).
8. **Stratégie 23/11** : l'ERP ne voit pas les paiements ni le stock réel (aucun paiement saisi depuis le 12/10 ; quantités de stock = valeurs de départ) ; environ 50 090 DH à encaisser sur des chantiers posés ;
   « geste de Reda » : saisir les encaissements. Tant que ce n'est pas fait, tout indicateur « payé / à facturer » ou « stock disponible » du module montre une réalité fausse ; ne pas bâtir une maquette qui
   suppose le contraire sans le dire. **Non vérifié** si Reda a saisi depuis.
9. **Calepinage ↔ chantier à confirmer** : D-ACAL-48 à 60 (22/11) prises par l'orchestrateur en l'absence du fondateur, « À CONFIRMER » (dont D-ACAL-53 suivi de production = production imprimée, D-ACAL-58 plan de pose) ;
   D-ACAL-74, 78 idem ; D-ACAL-75 à 96 depuis répondues (23/11). Le MEMORY dit que les 18 choix du 26/11 sont confirmés. Statut de 48-60 : **non vérifié ligne par ligne**.
10. **Lecture/droits** : D-ADRG-10 (référentiels de logistique logés dans chantiers : quel droit ?) répondu `stock_modifier` ; D-ADRG-11 (comptage clôturé depuis chantiers) `admin_comme_stock` — fixes, rien d'ouvert.

---

## 5. Ce que les audits ont dit de la simplicité et de la beauté du module

Constat de départ : **les audits ont presque tout mesuré sur la justesse (argent, stock, droits, documents), très peu sur l'ergonomie**. Il n'existe pas de dossier d'audit de design du module Chantiers ; ce qui suit
est ce qui est ressorti en passant.

**Écrans lourds ou opaques**
- Fiche chantier : 7 onglets en octobre (`2026-10-08-chantiers.md` l. 66) ; depuis : Matériel/Approvisionnement, Contrats, Plan, Interventions, Photos, Équipements, Timeline, Récurrences,
  Recette — `InstallationDetail.jsx` est un fichier-mur (`InstallationDetail.*.test.jsx` : 9 fichiers de tests différents).
- Un champ obligatoire de fiche d'intervention ne se remplit à AUCUN écran (API seule) : « Terminée » passe quand même (C-ACSV-020, ACSV15/91 corrigées) ; « Date prévue » n'était éditable nulle part (ACSV5) ;
  aucune annulation d'une intervention à l'écran (ACSV4/90) ; PV définitif sans route ni bouton (ACSV32/95) ; plan qualité (contrôle réception) sans écran (AAPV24) ; « Annuler la réception » absent d'un écran (AAPV13).
- **Ce que l'écran n'a pas dit** : « Mise en service » réceptionne sans avertir (C-ACSV-046), `window.confirm` natif sur l'enregistrement de mise en service (ACHT123, FAIL du 30/10), erreurs 409 qui renvoient « Suppression
  impossible. » sans raison (C-ACHT-VER-008, corrigé ACHT117), raison de refus de statut perdue dans « Ma journée » (C-ACHT-058, ACHT61), message de refus pointant vers un brouillon impossible (C-AAPV-131).
- Refus en clair : règle posée le 06/12 (D-ACAL-228). Bannières déjà posées : « Prêt à poser ? », « Matériel couvert : planifier la pose », « Pas encore prêt » + raisons (revue 26/10).
- Vide / démo : « Ma journée » est vide les jours suivants le seed (ACHT110) ; « Comparer : 2 paires par sujet + 2 « Après » sans « Avant » » (revue 26/10 §4) ; démo sans intervention en octobre.
- Terrain (soleil, gants, hors-ligne) : le seul constat explicite est « Scanner non disponible sur ce navigateur » (BarcodeDetector) ; photos hors-ligne et mémos vocaux **non lus** par PA5. Aucun audit n'a
  mesuré la taille des cibles tactiles, le contraste au soleil ni WebKit sur ce module.
- Flux client (WhatsApp, signature) : retour de Reda (04/12) « je dois l'imprimer, la remplir, la signer et la lui ramener à El Jadida ??? » → tout acte part par WhatsApp, signé au doigt ; ligne de principe :
  « un document qui n'a besoin de rien ».
- Accessibilité / mobile des écrans chantier : **non vérifié** (aucune ligne dédiée dans les dossiers lus ; le grep `ergonom|accessib|mobile|gants|soleil` ne ramène que la revue 26/10).

**Ce qui est déjà beau ou simple (à garder)**
- Carte « Prêt à poser ? » (Matériel couvert / manques / raisons), table requis-sorti-réservé-dispo-en-commande-reçu-manque ; boutons dans la fiche au lieu de la page Planification ; photos par sujet (Comparer) ;
  jauge N/M des séries avec Scanner ; toast « Voir le chantier » ; bandeau « Position partagée… » après acceptation de la notice (revue 26/10 §3-4).
- Dossier contractuel : actes en une carte par acte, bouton « Faire signer par WhatsApp », mention « Signé à distance le … par … », bandeau « chantier annulé » (ACTR72 à finir) ; page publique `/acte/<jeton>` sans compte.
- Direction visuelle déjà arrêtée côté calepinage (maquette v2 qui « fait foi partout », rampe bleu → or, légende de chaînes en carte blanche avec pastilles, cartes empilées, plafond tablette) et côté questionnaire
  (« Cinéma », sombre et or, une question par écran) : la maquette Chantiers doit s'y ranger (voir §2 points 29, 46, 47).
- Principe de simplicité répété par Reda (« plus de fonctions, plus simple, plus beau », 20/11) ; leçon des maquettes (22/11) : 13 maquettes découpées en ~130 tâches, 0 écran fidèle → coque d'abord, preuve par capture
  côte à côte, relecteur neuf.

**Limite de cet inventaire** : je n'ai ouvert AUCUN écran (pas de pile locale, lecture seule). Les « défauts d'écran » ci-dessus sont ceux écrits par les audits (greps de `frontend/src` ou rejeux Playwright
des 27/10 et 30/10) ; ils ne remplacent pas une revue visuelle.

---

## 6. Points d'attention pour la maquette (synthèse, sans conseil de conception)

- Chaque écran remplace un geste qui porte des gardes serveur : planifier (acompte), commander (droit `achats_commander`), mettre en service (parc + garantie), réceptionner (réserves), signer (état du chantier),
  annuler/supprimer (Directeur). Une maquette qui fusionne ou renomme ces gestes doit nommer, pour chacun, la route existante et son refus.
- Contrats JSON à ne pas casser : `chantier_approvisionnement.json`, `calepinage_retenu.json`, `chantier_planifier_pose.json`, `etapes_chantier.json`, `assistant_chantier*.json`, `acte_public.json`.
- La démo locale n'a aucune intervention en octobre (audit 08/10) : tester aussi les écrans VIDES et avec manque de stock.
- Deux gestes sont « API seule » aujourd'hui (aucun écran) : intervention datée à l'édition (ACSV5 fait), annulation d'une intervention (ACSV4 fait), réserve bloquante après définitive ; relire le plan avant de les
  promettre dans la maquette.
- Rien de ce document ne remplace la lecture de `docs/audits/2026-11-07-parcours-PA5.md` (58 constats) avant de toucher une étape de 1.7.
