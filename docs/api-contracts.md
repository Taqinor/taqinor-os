# Contrat des reponses agregees — GENERE, ne pas editer a la main.
#
# Regenerer : `python scripts/check_api_shapes.py --write`
#
# Chaque ligne est la forme REELLE du dictionnaire renvoye par le serveur,
# lue dans le code (vue -> selecteur -> dictionnaire), pour un endpoint que le
# frontend appelle. C'est le document qui manquait le 03/08/2026 : la moitie
# frontend et la moitie backend d'une meme fonctionnalite n'avaient pas la
# meme forme sous les yeux, et le test de l'ecran mockait l'INVERSE EXACT de
# ce que le serveur renvoyait — les deux suites vertes, l'ecran mort.
#
# Un changement de forme cote serveur DOIT apparaitre ici, dans le diff de la
# PR. `scripts/check_api_shapes.py` echoue si un mock de test contredit cette
# liste (champ inexistant, ou nature incompatible).


- frontend/src/api/accessReviewApi.js :: lire -> /api/django/accessreview/constats
    revu_le:inconnu, revu_par:inconnu
- frontend/src/api/accessReviewApi.js :: marquerRevus -> /api/django/accessreview/constats
    revu_le:inconnu, revu_par:inconnu
- frontend/src/api/accessReviewApi.js :: seedStandard -> /api/django/accessreview/sod-rules/seed_standard
    created:inconnu
- frontend/src/api/accessReviewApi.js :: violations -> /api/django/accessreview/sod-rules/violations
    results:inconnu
- frontend/src/api/actePublicApi.js :: etatActePublic -> /api/django/public/documents/acte/<>/etat
    client:texte, detail:inconnu, empreinte:inconnu, langue:inconnu, mode_signature:texte, reference:inconnu, signable:inconnu, signataire_nom:texte, signe_le:inconnu, societe:texte, statut:inconnu, titre:inconnu, type:inconnu, version:inconnu
- frontend/src/api/actePublicApi.js :: signerActePublic -> /api/django/public/documents/acte/<>/signer
    client:texte, code:inconnu, detail:inconnu, empreinte:inconnu, langue:inconnu, mode_signature:texte, reference:inconnu, signable:inconnu, signataire_nom:texte, signe_le:inconnu, societe:texte, statut:inconnu, titre:inconnu, type:inconnu, version:inconnu
- frontend/src/api/adminopsApi.js :: ciblesImpersonation -> /api/django/adminops/impersonation/cibles
    societes:liste, utilisateurs:liste
- frontend/src/api/adminopsApi.js :: demarrerImpersonation -> /api/django/adminops/impersonation/<>/demarrer
    access:inconnu, detail:texte, session:inconnu
- frontend/src/api/adminopsApi.js :: listAnnonces -> /api/django/adminops/annonces
    non_lues:nombre, results:inconnu
- frontend/src/api/adminopsApi.js :: listFacturationLicences -> /api/django/adminops/facturation-licences
    results:inconnu, total_du_ttc:inconnu
- frontend/src/api/adminopsApi.js :: sessionImpersonationActive -> /api/django/adminops/impersonation/session-active
    active:booleen, expire_le:inconnu, id:inconnu, message:texte, motif:inconnu, support_nom:inconnu
- frontend/src/api/auditApi.js :: getMeta -> /api/django/audit/meta
    actions:liste, modules:liste, users:liste
- frontend/src/api/auditApi.js :: getObjectAsOf -> /api/django/audit/objets/<>/<>/as-of
    as_of:inconnu, content_type:inconnu, covered_changes:inconnu, detail:texte, fields:inconnu, object_id:texte
- frontend/src/api/auditApi.js :: getObjectHistory -> /api/django/audit/objets/<>/<>/history
    count:nombre, detail:texte, results:inconnu
- frontend/src/api/auditApi.js :: getSecurityEvents -> /api/django/audit/security
    count:nombre, results:inconnu
- frontend/src/api/auditApi.js :: getStats -> /api/django/audit/stats
    buckets:inconnu, date:texte, granularity:inconnu, period:inconnu, total:inconnu
- frontend/src/api/automationApi.js :: proposeDraft -> /api/django/agent/actions/automation-draft
    action_type:inconnu, detail:texte, enabled:inconnu, id:inconnu, nom:inconnu, trigger_type:inconnu
- frontend/src/api/automationApi.js :: simuler -> /api/django/automation/rules/<>/simuler
    detail:texte, effets:inconnu, simulation:booleen
- frontend/src/api/calepinageApi.js :: enregistrerFacteurCo2 -> /api/django/calepinage/parametres/facteur-co2
    complet:booleen, date:inconnu, source:inconnu, valeur_kg_kwh:inconnu
- frontend/src/api/calepinageApi.js :: facteurCo2 -> /api/django/calepinage/parametres/facteur-co2
    complet:booleen, date:inconnu, source:inconnu, valeur_kg_kwh:inconnu
- frontend/src/api/calepinageApi.js :: pose -> /api/django/calepinage/moteur/pose
    anti_ombrage:inconnu, engageable:inconnu, hash_entree:inconnu, kwc:inconnu, marges:inconnu, motifs_non_engageable:inconnu, plans:inconnu, preuve:inconnu, repere:inconnu, schema_version:inconnu, total_modules:inconnu, verdict:inconnu, version_moteur:inconnu
- frontend/src/api/calepinageApi.js :: profilsTypes -> /api/django/calepinage/parametres/profils-types
    profils:inconnu
- frontend/src/api/calepinageApi.js :: recalculerSimulations -> /api/django/calepinage/parametres/recalculer-simulations
    deja_en_file:nombre, hors_portee:nombre, jobs:inconnu, reste:inconnu, soumis:nombre, suivant:inconnu
- frontend/src/api/calepinageApi.js :: resultat -> /api/django/calepinage/moteur/resultat/<>
    detail:texte, elements:liste, job_id:inconnu, kind:inconnu, message_erreur:texte, progress_pct:inconnu, resultat:inconnu, statut:inconnu, termine_le:inconnu, variante:inconnu
- frontend/src/api/calepinageApi.js :: suggestionPenteDisponible -> /api/django/calepinage/parametres/suggestion-pente
    detail:texte, disponible:inconnu, pays_couvert:inconnu, source:inconnu, source_url:inconnu, suggestions:liste
- frontend/src/api/coreApi.js :: activer -> /api/django/core/modules/<>/activer
    actives:inconnu, detail:texte
- frontend/src/api/coreApi.js :: appliquer -> /api/django/core/bulk-edit/appliquer
    detail:texte, modifies:inconnu
- frontend/src/api/coreApi.js :: delier -> /api/django/core/dossiers/<>/delier
    detache:booleen, detail:inconnu
- frontend/src/api/coreApi.js :: desactiver -> /api/django/core/modules/<>/desactiver
    dependants:inconnu, desactives:inconnu, detail:texte
- frontend/src/api/coreApi.js :: donnees -> /api/django/core/dashboards/<>/donnees
    detail:texte, filtres_globaux:inconnu, widgets:inconnu
- frontend/src/api/coreApi.js :: getPublic -> /api/django/core/dashboards-partages/public/<>
    description:inconnu, detail:texte, layout:inconnu, titre:inconnu
- frontend/src/api/coreApi.js :: installer -> /api/django/core/workflow-templates/installer
    code:inconnu, created:inconnu, definition_id:inconnu, detail:texte, nb_etapes:nombre, nom:inconnu
- frontend/src/api/coreApi.js :: listPending -> /api/django/reporting/approbations-en-attente
    a_decider:inconnu, items:inconnu, sla_jours:inconnu, total:nombre, voit_tout:inconnu, vue:inconnu
- frontend/src/api/coreApi.js :: run -> /api/django/core/jobs/run
    detail:texte, status:texte, task:inconnu, task_id:inconnu
- frontend/src/api/crmApi.js :: arreterCadence -> /api/django/crm/leads/<>/relance/arreter
    arretees:inconnu, cadences:texte, motif:texte
- frontend/src/api/crmApi.js :: attribuerLead -> /api/django/crm/dispatch/<>/attribuer
    id:inconnu, owner:inconnu, owner_nom:inconnu
- frontend/src/api/crmApi.js :: bulkLeads -> /api/django/crm/leads/bulk
    count:nombre, detail:texte, erreurs:inconnu, ok:booleen, op:texte, queue:inconnu, skipped:inconnu, total:nombre, unchanged:inconnu, updated:inconnu
- frontend/src/api/crmApi.js :: checkDevisAuto -> /api/django/crm/leads/<>/devis-auto
    detail:inconnu, ok:booleen
- frontend/src/api/crmApi.js :: clientDataExport -> /api/django/crm/clients/<>/data-export
    documents:inconnu, identite:inconnu
- frontend/src/api/crmApi.js :: confirmerAppointmentWhatsapp -> /api/django/crm/appointments/<>/confirmer-whatsapp
    ics_url:inconnu, message:inconnu, wa_url:inconnu
- frontend/src/api/crmApi.js :: convertirLeadEnClient -> /api/django/crm/leads/<>/convertir-client
    client:inconnu, detail:texte, mode:inconnu
- frontend/src/api/crmApi.js :: getAssignableUsers -> /api/django/crm/assignable-users
    [liste] avatar_url:inconnu, first_name:texte, id:inconnu, last_name:texte, nom:inconnu, poste:inconnu, username:inconnu
- frontend/src/api/crmApi.js :: getAttributionLeads -> /api/django/crm/rapports/attribution
    par_commercial:inconnu, par_source:inconnu
- frontend/src/api/crmApi.js :: getCadencesEchues -> /api/django/crm/relance-etapes/cadences-echues
    count:nombre, jours:inconnu, results:inconnu
- frontend/src/api/crmApi.js :: getChaineCommerciale -> /api/django/crm/relance-etapes/chaine-commerciale
    devis_a_preparer:objet, joints_sans_devis:objet, limite:inconnu, visites_a_venir:objet
- frontend/src/api/crmApi.js :: getClientConsolidation -> /api/django/crm/clients/<>/consolidation
    ca_devis_total:texte, ca_factures_total:texte, filiales:liste, nb_devis_total:inconnu, nb_factures_total:inconnu
- frontend/src/api/crmApi.js :: getComptesDormants -> /api/django/crm/clients/dormants
    count:nombre, results:inconnu, seuil:inconnu
- frontend/src/api/crmApi.js :: getControleSuivi -> /api/django/crm/relance-etapes/controle
    cohorte_hebdo:inconnu, commerciaux:inconnu, definition_joint:inconnu, exceptions:inconnu, jours:inconnu, jours_ouvres:inconnu, liste:inconnu, owner:inconnu, par_commercial:inconnu, par_type:inconnu, periode_jours:inconnu, periode_precedente:inconnu, portee:inconnu, premier_contact:inconnu, raison:inconnu, resultats:inconnu, sans_responsable:inconnu, segment:inconnu, seuils:objet, verdict:objet
- frontend/src/api/crmApi.js :: getDispatch -> /api/django/crm/dispatch
    en_attente:inconnu, equipe:inconnu, equipes_reglables:inconnu, leads:inconnu, membres:inconnu
- frontend/src/api/crmApi.js :: getEquipesStatistiques -> /api/django/crm/equipes/statistiques
    equipes:inconnu
- frontend/src/api/crmApi.js :: getLeadJalonsDevis -> /api/django/crm/leads/<>/jalons-devis
    results:inconnu
- frontend/src/api/crmApi.js :: getLeadLocataire -> /api/django/crm/leads/<>/locataire
    locataire:inconnu, motif_perte:inconnu, propose:liste
- frontend/src/api/crmApi.js :: getLeadPhotoToit -> /api/django/crm/leads/<>/photo-toit
    texture_calage:inconnu, url:inconnu, visite_id:inconnu
- frontend/src/api/crmApi.js :: getLeadPointsContact -> /api/django/crm/leads/<>/points-contact
    count:inconnu, cout_total:inconnu, first_touch:inconnu, last_touch:inconnu, lead_id:inconnu, timeline:inconnu
- frontend/src/api/crmApi.js :: getLeadReferencesProches -> /api/django/crm/leads/<>/references-proches
    references:inconnu, segment:texte
- frontend/src/api/crmApi.js :: getLeadVisites -> /api/django/crm/leads/<>/visites
    avertissement_sans_devis:inconnu, rappel_juridique:inconnu, visites:inconnu
- frontend/src/api/crmApi.js :: getLeads -> /api/django/crm/leads
    count:inconnu, next:inconnu, previous:inconnu, results:inconnu
- frontend/src/api/crmApi.js :: getMonPortefeuille -> /api/django/crm/clients/mon-portefeuille
    count:nombre, results:inconnu
- frontend/src/api/crmApi.js :: getPermanences -> /api/django/crm/dispatch/permanences/<>
    equipe:inconnu, permanences:liste
- frontend/src/api/crmApi.js :: getRelanceEtapeMessage -> /api/django/crm/relance-etapes/<>/message
    crochets:inconnu, langue:inconnu, langue_manquante:texte, mailto_url:inconnu, message:inconnu, objet:inconnu, phone:inconnu, placeholders_manquants:inconnu, preuve_manquante:inconnu, repli_langue:inconnu, vocal:booleen, wa_url:inconnu
- frontend/src/api/crmApi.js :: getRelanceEtapeMessageLangue -> /api/django/crm/relance-etapes/<>/message
    crochets:inconnu, langue:inconnu, langue_manquante:texte, mailto_url:inconnu, message:inconnu, objet:inconnu, phone:inconnu, placeholders_manquants:inconnu, preuve_manquante:inconnu, repli_langue:inconnu, vocal:booleen, wa_url:inconnu
- frontend/src/api/crmApi.js :: getRelanceEtapesDues -> /api/django/crm/relance-etapes
    count:nombre, file:objet, results:inconnu
- frontend/src/api/crmApi.js :: getRelanceEtapesLead -> /api/django/crm/relance-etapes
    count:nombre, file:objet, results:inconnu
- frontend/src/api/crmApi.js :: getRelances -> /api/django/crm/leads/relances
    count:nombre, results:inconnu
- frontend/src/api/crmApi.js :: getSlaBreach -> /api/django/crm/leads/sla-breach
    count:nombre, ids:inconnu, results:inconnu, sla_hours:inconnu
- frontend/src/api/crmApi.js :: journaliserMessageVisiteOuvert -> /api/django/crm/leads/<>/message-visite/ouvert
    cle:inconnu, etape:inconnu, journalise:booleen, langue:inconnu
- frontend/src/api/crmApi.js :: leadCompteurs -> /api/django/crm/leads/compteurs
    archives:inconnu, aujourdhui:inconnu, en_retard:inconnu, fiches_masquees:inconnu, opposes:inconnu, par_etape:inconnu, perdus:inconnu, perdus_ou_opposes:inconnu, sans_responsable:inconnu, total:inconnu
- frontend/src/api/crmApi.js :: mintQuestionnaireLien -> /api/django/crm/leads/<>/questionnaire-lien
    detail:texte, expires_at:texte, manquantes:inconnu, questions:inconnu, token:inconnu, url:inconnu, url_interne:inconnu
- frontend/src/api/crmApi.js :: parrainageStats -> /api/django/crm/parrainages/stats
    par_statut:inconnu, recompenses_total:texte, recompenses_versees:texte, total:inconnu
- frontend/src/api/crmApi.js :: recontacterLead -> /api/django/crm/leads/<>/recontact
    etape:inconnu, stage:inconnu
- frontend/src/api/crmApi.js :: renderMessageTemplate -> /api/django/crm/message-templates/<>/render
    texte:inconnu
- frontend/src/api/crmApi.js :: replayWebsiteLeadPayload -> /api/django/crm/website-lead-payloads/<>/replay
    detail:inconnu, payload:inconnu
- frontend/src/api/crmApi.js :: resoudreGps -> /api/django/crm/leads/resoudre-gps
    detail:texte, gps_lat:texte, gps_lng:texte, precision:inconnu
- frontend/src/api/crmApi.js :: restaurerCorbeille -> /api/django/core/corbeille/<>/restaurer
    record:inconnu, restored:booleen
- frontend/src/api/crmApi.js :: resumeAssocie -> /api/django/crm/leads/<>/resume-associe
    accord_client:liste, contact_secondaire_telephone:liste, detail:texte, devis_id:liste, message:inconnu, phone:inconnu, wa_url:inconnu
- frontend/src/api/crmApi.js :: savePermanences -> /api/django/crm/dispatch/permanences/<>
    equipe:inconnu, permanences:liste
- frontend/src/api/crmApi.js :: saveReglagesDispatch -> /api/django/crm/dispatch/reglages/<>
    commercial_par_defaut:inconnu, confirmation_responsable:inconnu, delai_minutes:inconnu, id:inconnu, nom:inconnu
- frontend/src/api/crmApi.js :: scanCarteVisite -> /api/django/crm/leads/scan-carte
    detail:inconnu, doublons:inconnu, email:inconnu, nom:inconnu, prenom:inconnu, societe:inconnu, telephone:inconnu
- frontend/src/api/crmApi.js :: searchClients -> /api/django/crm/clients/search
    results:inconnu
- frontend/src/api/crmApi.js :: synchroniserClient -> /api/django/crm/leads/<>/synchroniser-client
    champs_mis_a_jour:inconnu, client_ecart:inconnu, detail:texte
- frontend/src/api/crmApi.js :: villeStatut -> /api/django/crm/leads/ville-statut
    candidats:inconnu, gps_hors_zone:inconnu, position:inconnu, preselection:inconnu, proches:inconnu, raison:inconnu, statut:inconnu, ville_canonique:inconnu
- frontend/src/api/crmApi.js :: whatsappRelanceEtape -> /api/django/crm/relance-etapes/<>/whatsapp
    crochets:inconnu, etape:inconnu, langue:inconnu, langue_manquante:texte, mailto_url:inconnu, message:inconnu, objet:inconnu, phone:inconnu, placeholders_manquants:inconnu, preuve_manquante:inconnu, repli_langue:inconnu, vocal:booleen, wa_url:inconnu
- frontend/src/api/crmApi.js :: whatsappRelanceEtapeLangue -> /api/django/crm/relance-etapes/<>/whatsapp
    crochets:inconnu, etape:inconnu, langue:inconnu, langue_manquante:texte, mailto_url:inconnu, message:inconnu, objet:inconnu, phone:inconnu, placeholders_manquants:inconnu, preuve_manquante:inconnu, repli_langue:inconnu, vocal:booleen, wa_url:inconnu
- frontend/src/api/customFieldsApi.js :: reorder -> /api/django/custom-fields/definitions/reorder
    count:nombre, ok:booleen
- frontend/src/api/demoApi.js :: resetDemo -> /api/django/companies/<>/reset-demo
    detail:texte, slug:inconnu
- frontend/src/api/documentsApi.js :: dossierContrats -> /api/django/documents/chantiers/<>/contrats
    actes:liste, chantier:objet, client:inconnu, prix_ttc:inconnu, prochaine_action:inconnu, regle_ttc:inconnu, reste_ttc:inconnu
- frontend/src/api/documentsApi.js :: enregistrerModeleActe -> /api/django/documents/actes/<>/modele
    detail:inconnu
- frontend/src/api/documentsApi.js :: whatsappActe -> /api/django/documents/actes/<>/whatsapp
    client_oppose:inconnu, code:inconnu, detail:inconnu, duree_jours:inconnu, message:inconnu, phone:inconnu, signable:inconnu, url:inconnu, wa_url:inconnu
- frontend/src/api/gedApi.js :: comparerVersions -> /api/django/ged/documents/<>/comparer
    detail:texte, diff_texte:liste, message:texte, metadonnees:inconnu, texte_disponible:booleen
- frontend/src/api/gedApi.js :: deposerLotScansSepare -> /api/django/ged/documents/deposer-lot-scans-separe
    barcode_lib_disponible:inconnu, detail:texte, documents:inconnu, files:texte
- frontend/src/api/gedApi.js :: docqa -> /api/django/ged/documents/docqa
    enabled:inconnu, results:inconnu
- frontend/src/api/gedApi.js :: dossierPreuveArchivage -> /api/django/ged/archivages-legaux/<>/dossier-preuve
    archive_le:inconnu, controles:liste, document:inconnu, hash_integrite_au_depot:inconnu, motif:inconnu
- frontend/src/api/gedApi.js :: genererModele -> /api/django/ged/modeles-document/<>/generer
    created:inconnu, detail:texte, document:inconnu, document_nom:inconnu
- frontend/src/api/gedApi.js :: getChecklist -> /api/django/ged/demandes-document/checklist
    [liste] demande:inconnu, exigence:inconnu, folder:texte, statut:inconnu
- frontend/src/api/gedApi.js :: getDocumentDejaLa -> /api/django/ged/pieces/deja-la
    document:inconnu
- frontend/src/api/gedApi.js :: getDocumentsAClasser -> /api/django/ged/pieces/a-classer
    documents:inconnu, total:inconnu
- frontend/src/api/gedApi.js :: getDocumentsEchus -> /api/django/ged/politiques-retention/echus
    [liste] action_echeance:inconnu, document:inconnu, document_nom:inconnu, duree_conservation_jours:inconnu, jours_depasses:inconnu, politique:inconnu, politique_nom:inconnu
- frontend/src/api/gedApi.js :: getMesFavoris -> /api/django/ged/mes-favoris
    documents:inconnu, dossiers:inconnu
- frontend/src/api/gedApi.js :: getMesRecents -> /api/django/ged/mes-recents
    consultes:inconnu, deposes:inconnu
- frontend/src/api/gedApi.js :: getQuotaEtat -> /api/django/ged/quotas-stockage/etat
    depasse:inconnu, illimite:booleen, quota_octets:inconnu, restant_octets:inconnu, usage_octets:inconnu
- frontend/src/api/gedApi.js :: getVersionPages -> /api/django/ged/versions/<>/pages
    detail:inconnu, pages:inconnu
- frontend/src/api/gedApi.js :: importerEnMasse -> /api/django/ged/documents/import-masse
    crees:inconnu, csv:texte, detail:texte, documents:inconnu, erreurs:inconnu
- frontend/src/api/gedApi.js :: leverLegalHold -> /api/django/ged/legal-holds/<>/lever
    detail:texte, leves:inconnu
- frontend/src/api/gedApi.js :: ocrPiece -> /api/django/ged/documents/<>/ocr-piece
    detail:inconnu, document:inconnu, en_validation:inconnu, metadonnees:inconnu, ocr_enabled:inconnu
- frontend/src/api/gedApi.js :: officeOuvrir -> /api/django/ged/documents/<>/office-ouvrir
    detail:texte, document_id:inconnu, editor_url:inconnu
- frontend/src/api/gedApi.js :: purgerDocument -> /api/django/ged/documents/<>/purger
    detail:texte
- frontend/src/api/gedApi.js :: rechercherPieces -> /api/django/ged/pieces/recherche
    pieces:inconnu, total:inconnu
- frontend/src/api/gedApi.js :: scanLot -> /api/django/ged/documents/scan-lot
    detail:texte, documents:inconnu, erreurs:inconnu, files:texte
- frontend/src/api/gedApi.js :: semanticSearch -> /api/django/ged/documents/semantique
    mode:texte, results:inconnu
- frontend/src/api/gedApi.js :: toggleFavoriDocument -> /api/django/ged/documents/<>/favori
    favori:booleen
- frontend/src/api/gedApi.js :: verifierIntegriteArchives -> /api/django/ged/archivages-legaux/verifier-integrite
    altere:nombre, indisponible:nombre, ok:nombre, total:nombre
- frontend/src/api/iaApi.js :: getAgentActionLogs -> /api/django/agent/logs
    count:nombre, results:inconnu
- frontend/src/api/iaApi.js :: getAgentActions -> /api/django/agent/actions
    actions:inconnu, count:nombre
- frontend/src/api/iaApi.js :: getFileTouchesAssistant -> /api/django/crm/assistant/a-relancer
    lignes:inconnu, limite:inconnu, portee:inconnu, total:inconnu
- frontend/src/api/iaApi.js :: getToucheAssistant -> /api/django/crm/assistant/touches/<>
    appel:objet, hors_fenetre:inconnu, lead:objet, message:inconnu, proposition:inconnu, proposition_refus:inconnu, refus:inconnu, touche:inconnu
- frontend/src/api/iaApi.js :: noterEvenement -> /api/django/agent/evenements/<>/note
    commentaire:inconnu, detail:texte, id:inconnu, note:inconnu
- frontend/src/api/iaApi.js :: statsAssistant -> /api/django/agent/evenements/stats
    commerciaux_actifs:inconnu, cout_estime_usd:nombre, manques_recents:liste, par_intention:inconnu, part_repli:nombre, questions:inconnu, questions_par_commercial_semaine:nombre, taux_non_supporte:nombre
- frontend/src/api/iaApi.js :: undoAgentAction -> /api/django/agent/logs/<>/annuler
    action_key:inconnu, confirmed_at:inconnu, detail:texte, executed_at:inconnu, id:inconnu, is_undoable:inconnu, object_repr:inconnu, origine:inconnu, risk_level:inconnu, undone_at:inconnu, user:inconnu
- frontend/src/api/identityApi.js :: acknowledge -> /api/django/identity/login-banner
    acknowledged:booleen
- frontend/src/api/identityApi.js :: arreter -> /api/django/identity/break-glass/<>/arreter
    id:inconnu, revoque_le:inconnu
- frontend/src/api/identityApi.js :: get -> /api/django/identity/login-banner
    login_banner_text:texte
- frontend/src/api/identityApi.js :: grant -> /api/django/identity/break-glass
    active_jusqu_a:inconnu, id:inconnu
- frontend/src/api/identityApi.js :: posture -> /api/django/identity/posture
    active_sessions:inconnu, dormant_accounts:inconnu, expired_secrets:inconnu, ip_allowlist_active:inconnu, items_faibles:inconnu, mfa_pct:inconnu, overdue_review_campaigns:inconnu, score:inconnu, soc2_iso27001_ready:booleen, sod_open_violations:inconnu, sso_configured:inconnu
- frontend/src/api/importApi.js :: getExportObjects -> /api/django/imports/export-objects
    default_format:inconnu, formats:liste, objects:liste
- frontend/src/api/importApi.js :: getSavedMappings -> /api/django/imports/mappings
    [liste] id:inconnu, mapping:inconnu, nom:inconnu, target:inconnu
- frontend/src/api/installationsApi.js :: accepterConsentementGps -> /api/django/installations/gps-consentements/mon-consentement/accepter
    accepte_le:inconnu, actif:booleen, existe:booleen, notice:inconnu, statut:inconnu
- frontend/src/api/installationsApi.js :: ajouterPhoto -> /api/django/installations/interventions/<>/ajouter-photo
    accuracy_m:inconnu, client_ts:inconnu, detail:inconnu, filename:inconnu, horodatage_serveur:inconnu, id:inconnu, lat:inconnu, lng:inconnu, peut_supprimer:booleen, phase:inconnu, slot:inconnu, url:texte
- frontend/src/api/installationsApi.js :: ajouterPhotoMuet -> /api/django/installations/interventions/<>/ajouter-photo
    accuracy_m:inconnu, client_ts:inconnu, detail:inconnu, filename:inconnu, horodatage_serveur:inconnu, id:inconnu, lat:inconnu, lng:inconnu, peut_supprimer:booleen, phase:inconnu, slot:inconnu, url:texte
- frontend/src/api/installationsApi.js :: ajouterReserveChantier -> /api/django/installations/chantiers/<>/reserves
    bloquante:inconnu, date_echeance:inconnu, description:texte, id:inconnu, levee_le:inconnu, origine:inconnu, responsable:texte, retrait:inconnu, statut:inconnu
- frontend/src/api/installationsApi.js :: appliquerCoutStockDossier -> /api/django/installations/dossiers-import/<>/appliquer-cout-stock
    bon_commande_id:inconnu, detail:texte, lignes:inconnu, lignes_maj:inconnu
- frontend/src/api/installationsApi.js :: besoinMateriel -> /api/django/installations/chantiers/<>/besoin-materiel
    installation:inconnu, items:inconnu, nb_manques:nombre, reference:inconnu
- frontend/src/api/installationsApi.js :: choisirPhotosClient -> /api/django/installations/interventions/<>/photos-client
    intervention:inconnu, max:inconnu, peut_choisir:booleen, photos:liste
- frontend/src/api/installationsApi.js :: cocherChecklist -> /api/django/installations/chantiers/<>/cocher-checklist
    cle:inconnu, completion:inconnu, detail:inconnu, equipements_crees:inconnu, items:inconnu, resultats_series:inconnu
- frontend/src/api/installationsApi.js :: cocherChecklistMuet -> /api/django/installations/chantiers/<>/cocher-checklist
    cle:inconnu, completion:inconnu, detail:inconnu, equipements_crees:inconnu, items:inconnu, resultats_series:inconnu
- frontend/src/api/installationsApi.js :: commanderBesoin -> /api/django/installations/chantiers/<>/commander-besoin
    bons_commande:inconnu, detail:texte, fournisseur:texte, fournisseurs:objet, sans_fournisseur:inconnu, statut_chantier:inconnu, statut_raison:inconnu
- frontend/src/api/installationsApi.js :: confirmerToolReturn -> /api/django/installations/interventions/<>/confirmer-tool-return
    detail:texte, non_rendus:inconnu, tool_returns:inconnu
- frontend/src/api/installationsApi.js :: creerAccesClient -> /api/django/installations/chantiers/<>/acces-client
    acces_client:inconnu, cree:inconnu, detail:inconnu, email_envoye:inconnu
- frontend/src/api/installationsApi.js :: creerInterventionsStandard -> /api/django/installations/chantiers/<>/creer-interventions-standard
    created:inconnu, detail:texte, existants:inconnu
- frontend/src/api/installationsApi.js :: declarerRebutAssemblage -> /api/django/installations/ordres-assemblage/<>/declarer-rebut
    id:inconnu, motif_rebut:inconnu, produit:inconnu, quantite:inconnu, reference:inconnu
- frontend/src/api/installationsApi.js :: demanderNouveauLienPublic -> /api/django/public/installations/intervention/<>/nouveau-lien
    detail:inconnu
- frontend/src/api/installationsApi.js :: deplacerPose -> /api/django/installations/chantiers/<>/deplacer-pose
    a_faire:inconnu, acompte:inconnu, annule:booleen, client_nom:inconnu, etape_courante:inconnu, id:inconnu, lien:inconnu, liens:objet, materiel:inconnu, planning:objet, pret_a_poser:booleen, prochaine_etape:inconnu, raisons:liste, reference:inconnu, statut:inconnu, statut_libelle:inconnu
- frontend/src/api/installationsApi.js :: deposerAsBuilt -> /api/django/installations/chantiers/<>/dossier-as-built
    date_revision:texte, detail:inconnu, indice:inconnu, piece:inconnu, type_doc:inconnu
- frontend/src/api/installationsApi.js :: fixerProchaineNouvelle -> /api/django/installations/chantiers/<>/prochaine-nouvelle
    date:inconnu, par:inconnu, peut_fixer:booleen
- frontend/src/api/installationsApi.js :: getApprovisionnement -> /api/django/installations/chantiers/<>/approvisionnement
    bons_commande:inconnu, demandes_achat:inconnu, installation:inconnu, lignes:inconnu, reference:inconnu, reservations:inconnu, resume:objet, statut:inconnu
- frontend/src/api/installationsApi.js :: getCalendrierInterventions -> /api/django/installations/interventions/calendrier
    [liste] equipe:inconnu, interventions:liste, technicien:inconnu
- frontend/src/api/installationsApi.js :: getChantierArgent -> /api/django/installations/chantiers/<>/argent
    acompte_recu:inconnu, acompte_ttc:inconnu, cout:objet, encaisse_ttc:inconnu, installation:inconnu, prochaine_echeance:inconnu, reference:inconnu, reste_ttc:inconnu, vendu_ttc:inconnu
- frontend/src/api/installationsApi.js :: getChantierCout -> /api/django/installations/chantiers/<>/cout
    devis_total_ht:inconnu, devis_total_ttc:inconnu, installation:inconnu, labour:objet, marge:inconnu, marge_taux:inconnu, materiel:objet, reference:inconnu
- frontend/src/api/installationsApi.js :: getChantierFil -> /api/django/installations/chantiers/<>/fil
    compteurs:objet, entrees:inconnu, installation:inconnu, page:inconnu, suite:inconnu
- frontend/src/api/installationsApi.js :: getChantiersAujourdhui -> /api/django/installations/chantiers/aujourdhui
    a_regler:inconnu, a_regler_chantiers:inconnu, a_regler_faits:nombre, date:texte, equipes_sorties:objet, jour_libelle:inconnu, jours:inconnu, meteo_a_risque:inconnu, sur_le_terrain:inconnu, synthese:inconnu
- frontend/src/api/installationsApi.js :: getChantiersMateriel -> /api/django/installations/chantiers/materiel
    a_charger:objet, a_commander:liste, chantiers:inconnu, complets:objet, date:texte, deja_sur_chantier:liste, demandes_terrain:inconnu, en_attente_livraison:objet, manques_a_commander:objet, poses_7_jours:objet, tronque:inconnu
- frontend/src/api/installationsApi.js :: getChecklist -> /api/django/installations/chantiers/<>/checklist
    completion:inconnu, installation:inconnu, items:inconnu
- frontend/src/api/installationsApi.js :: getCode -> /api/django/installations/interventions/<>/code
    intervention:inconnu, qr_svg:inconnu, token:inconnu
- frontend/src/api/installationsApi.js :: getConfirmationsDatePose -> /api/django/installations/chantiers/confirmations-date-pose
    confirmations:inconnu
- frontend/src/api/installationsApi.js :: getConflitsAffectation -> /api/django/installations/interventions/conflits-affectation
    conflits:inconnu, debut:inconnu, fin:inconnu, totaux:objet
- frontend/src/api/installationsApi.js :: getCrewTime -> /api/django/installations/interventions/<>/crew-time
    arrivee_site_le:inconnu, depart_depot_le:inconnu, duree_sur_site_min:inconnu, labour_jours:inconnu, retour_depot_le:inconnu, trajet_aller_min:inconnu
- frontend/src/api/installationsApi.js :: getDocumentsVente -> /api/django/installations/chantiers/<>/documents-vente
    documents:inconnu
- frontend/src/api/installationsApi.js :: getEtapesChantier -> /api/django/installations/chantiers/<>/etapes
    etape_courante:inconnu, etapes:inconnu, installation:inconnu, reference:inconnu
- frontend/src/api/installationsApi.js :: getInterventionPublique -> /api/django/public/installations/intervention/<>
    date_prevue:inconnu, detail:texte, distance_km:inconnu, eta_minutes:inconnu, fenetre_debut:inconnu, fenetre_fin:inconnu, site_ville:inconnu, statut:inconnu, statut_display:inconnu, suivi_client:inconnu, technicien_avatar_url:inconnu, technicien_nom:inconnu
- frontend/src/api/installationsApi.js :: getInterventionPubliqueSilencieuse -> /api/django/public/installations/intervention/<>
    date_prevue:inconnu, detail:texte, distance_km:inconnu, eta_minutes:inconnu, fenetre_debut:inconnu, fenetre_fin:inconnu, site_ville:inconnu, statut:inconnu, statut_display:inconnu, suivi_client:inconnu, technicien_avatar_url:inconnu, technicien_nom:inconnu
- frontend/src/api/installationsApi.js :: getInterventionRapportPublic -> /api/django/public/installations/intervention-rapport/<>
    chantier_reference:inconnu, consommation:inconnu, date_realisee:inconnu, detail:texte, equipe:inconnu, pdf_url:inconnu, photos:inconnu, reserves:inconnu, serials:inconnu, signataire_nom:inconnu, signe_le:inconnu, site_ville:inconnu, societe:inconnu, statut:inconnu, statut_display:inconnu, type_intervention_display:inconnu
- frontend/src/api/installationsApi.js :: getLandedCostDossier -> /api/django/installations/dossiers-import/<>/landed-cost
    dossier_id:inconnu, lignes:inconnu, total_fob:nombre, total_frais:nombre, total_landed:nombre
- frontend/src/api/installationsApi.js :: getLienClientIntervention -> /api/django/installations/interventions/<>/lien-client
    code:inconnu, detail:inconnu, path:inconnu, token:inconnu, url:inconnu
- frontend/src/api/installationsApi.js :: getLienRapportIntervention -> /api/django/installations/interventions/<>/lien-rapport
    motif:inconnu, path:inconnu, token:inconnu, url:inconnu, wa_url:inconnu
- frontend/src/api/installationsApi.js :: getLienWhatsappChantier -> /api/django/installations/chantiers/<>/lien-whatsapp
    wa_url:inconnu
- frontend/src/api/installationsApi.js :: getMaTournee -> /api/django/installations/interventions/ma-tournee
    date:inconnu, demain:inconnu, fuseau:inconnu, journee_terminee_le:inconnu, stops:inconnu
- frontend/src/api/installationsApi.js :: getMonConsentementGps -> /api/django/installations/gps-consentements/mon-consentement
    accepte_le:inconnu, actif:booleen, existe:booleen, notice:inconnu, statut:inconnu
- frontend/src/api/installationsApi.js :: getNivellementCharge -> /api/django/installations/interventions/nivellement-charge
    capacite_jours:inconnu, debut:inconnu, fin:inconnu, heures_par_jour:nombre, jours_ouvres:inconnu, propositions:inconnu, surcharges:inconnu, totaux:objet
- frontend/src/api/installationsApi.js :: getPhotoQa -> /api/django/installations/interventions/<>/photo-qa
    actif:inconnu, signalements:inconnu
- frontend/src/api/installationsApi.js :: getPhotos -> /api/django/installations/interventions/<>/photos
    autres:inconnu, groupes:inconnu, intervention:inconnu, obligatoires_manquants:liste, sans_creneau:inconnu
- frontend/src/api/installationsApi.js :: getPhotosClient -> /api/django/installations/interventions/<>/photos-client
    intervention:inconnu, max:inconnu, peut_choisir:booleen, photos:liste
- frontend/src/api/installationsApi.js :: getPhotosClientChantier -> /api/django/installations/chantiers/<>/photos-client
    installation:inconnu, peut_relire:booleen, photos:liste
- frontend/src/api/installationsApi.js :: getPlanDeCharge -> /api/django/installations/interventions/plan-de-charge
    capacite_heures:nombre, debut:inconnu, fin:inconnu, heures_par_jour:nombre, jours_ouvres:inconnu, non_assigne_count:nombre, techniciens:inconnu, totaux:objet
- frontend/src/api/installationsApi.js :: getPlanPose -> /api/django/installations/chantiers/<>/plan-pose
    calepinage_id:inconnu, empreinte:inconnu, motif:inconnu, plan_pose_svg:inconnu
- frontend/src/api/installationsApi.js :: getPlanningCamionnettes -> /api/django/installations/interventions/planning-camionnettes
    camionnettes:inconnu, capacite_jour:inconnu, debut:inconnu, fin:inconnu, totaux:objet
- frontend/src/api/installationsApi.js :: getPlanningSemaine -> /api/django/installations/chantiers/planning-semaine
    a_confirmer_par_client:inconnu, a_placer:inconnu, charge:inconnu, conflits:inconnu, debut:texte, equipes:inconnu, indisponibilites:inconnu, jours:liste, legende:liste, meteo:inconnu, nb_prets_a_poser:inconnu, peut_saisir_indisponibilite:inconnu
- frontend/src/api/installationsApi.js :: getPresenceIntervention -> /api/django/installations/interventions/<>/presence
    derniere_position:inconnu, derniere_sortie:inconnu, duree_sur_site_min:inconnu, intervention:inconnu, nb_positions:inconnu, premiere_entree:inconnu, source_debut:inconnu
- frontend/src/api/installationsApi.js :: getProchaineNouvelle -> /api/django/installations/chantiers/<>/prochaine-nouvelle
    date:inconnu, par:inconnu, peut_fixer:booleen
- frontend/src/api/installationsApi.js :: getRecettePompage -> /api/django/installations/chantiers/<>/recette-pompage
    installation:inconnu, record:inconnu
- frontend/src/api/installationsApi.js :: getRegimeSuggestion -> /api/django/installations/chantiers/regime-suggestion
    code:inconnu, label:inconnu, seuil_anre_kwc:inconnu, seuil_declaration_kwc:inconnu
- frontend/src/api/installationsApi.js :: getReservesChantier -> /api/django/installations/chantiers/<>/reserves
    [liste] bloquante:inconnu, date_echeance:inconnu, description:texte, id:inconnu, levee_le:inconnu, origine:inconnu, responsable:texte, retrait:inconnu, statut:inconnu
- frontend/src/api/installationsApi.js :: getSerialsAttendus -> /api/django/installations/interventions/<>/serials-attendus
    complet:inconnu, installation:inconnu, intervention:inconnu, nb_attendus:inconnu, nb_releves:inconnu, produits:inconnu
- frontend/src/api/installationsApi.js :: getSousTraitants -> /api/django/installations/sous-traitants
    count:nombre, next:inconnu, previous:inconnu, results:inconnu
- frontend/src/api/installationsApi.js :: getTourneeLivraison -> /api/django/installations/tournee-livraison
    depart:texte, jour:texte, sans_gps:inconnu, total:inconnu, tournee:inconnu
- frontend/src/api/installationsApi.js :: leverReserveChantier -> /api/django/installations/chantiers/<>/reserves/<>/lever
    bloquante:inconnu, date_echeance:inconnu, description:texte, detail:texte, id:inconnu, levee_le:inconnu, origine:inconnu, resolution:texte, responsable:texte, retrait:inconnu, statut:inconnu
- frontend/src/api/installationsApi.js :: lirePositionSansAvis -> /api/django/crm/leads/resoudre-gps
    detail:texte, gps_lat:texte, gps_lng:texte, precision:inconnu
- frontend/src/api/installationsApi.js :: noterNouvelleDonnee -> /api/django/installations/chantiers/<>/nouvelle-donnee
    derniere_nouvelle:texte, installation_id:inconnu
- frontend/src/api/installationsApi.js :: noterRemiseClient -> /api/django/installations/chantiers/<>/remise-client
    compte_presentes:booleen, numeros_serie:inconnu, peut_cocher:booleen, remis:inconnu
- frontend/src/api/installationsApi.js :: ouvrirRecettePompage -> /api/django/installations/chantiers/<>/recette-pompage
    detail:texte, installation:inconnu, record:inconnu
- frontend/src/api/installationsApi.js :: overageReview -> /api/django/installations/interventions/overage-review
    interventions:inconnu, seuil_pct:inconnu
- frontend/src/api/installationsApi.js :: pingPositionsBatch -> /api/django/installations/positions-techniciens/ping-lot
    doublons:inconnu, enregistrees:nombre, geofence_alerts:inconnu, positions:inconnu
- frontend/src/api/installationsApi.js :: planifierPose -> /api/django/installations/chantiers/<>/planifier-pose
    a_faire:inconnu, acompte:inconnu, annule:booleen, client_nom:inconnu, etape_courante:inconnu, id:inconnu, lien:inconnu, liens:objet, materiel:inconnu, planning:objet, pret_a_poser:booleen, prochaine_etape:inconnu, raisons:liste, reference:inconnu, statut:inconnu, statut_libelle:inconnu
- frontend/src/api/installationsApi.js :: prononcerReceptionDefinitive -> /api/django/installations/chantiers/<>/reception-definitive
    code:texte, date_definitive_prevue:inconnu, date_reception_definitive:inconnu, date_reception_provisoire:inconnu, definitive_possible:booleen, detail:texte
- frontend/src/api/installationsApi.js :: syncField -> /api/django/installations/sync
    applied:inconnu, detail:texte, errors:inconnu, replayed:inconnu, results:inconnu
- frontend/src/api/monitoringApi.js :: emailOmReport -> /api/django/monitoring/configs/<>/email-om-report
    detail:texte, sent:inconnu
- frontend/src/api/monitoringApi.js :: getClientPortal -> /api/django/monitoring/configs/client-portal
    client:nombre, co2_kg:inconnu, co2_kg_par_kwh:inconnu, co2_tonnes:inconnu, detail:texte, economies_mad:inconnu, systems_count:inconnu, tarif_mad_par_kwh:inconnu, total_production_kwh:inconnu
- frontend/src/api/monitoringApi.js :: getCo2 -> /api/django/monitoring/configs/<>/co2
    co2_kg:inconnu, co2_kg_par_kwh:inconnu, co2_tonnes:inconnu, installation:inconnu, production_kwh:inconnu
- frontend/src/api/monitoringApi.js :: getCo2Fleet -> /api/django/monitoring/configs/co2-fleet
    co2_kg_par_kwh:inconnu, systems:inconnu, total_co2_kg:inconnu, total_co2_tonnes:inconnu, total_production_kwh:inconnu
- frontend/src/api/monitoringApi.js :: getFleet -> /api/django/monitoring/configs/fleet
    fleet_pr_pct:inconnu, open_alerts:inconnu, systems:inconnu, systems_active:inconnu, total_kwc:inconnu, total_production_kwh:inconnu, window_days:inconnu
- frontend/src/api/monitoringApi.js :: getOmMetrics -> /api/django/monitoring/configs/<>/om-metrics
    availability_pct:inconnu, degradation_pct_per_year:inconnu, expected_kwh:inconnu, installation:inconnu, monthly_pr:inconnu, pr_pct:inconnu, production_kwh:inconnu, soiling_suspected:inconnu, window_days:inconnu
- frontend/src/api/monitoringApi.js :: getPertesCategorisees -> /api/django/monitoring/configs/<>/pertes
    curtailment_pct:inconnu, installation:inconnu, ombrage_pct:inconnu, panne_pct:inconnu, soiling_pct:inconnu, window_days:inconnu
- frontend/src/api/monitoringApi.js :: getProviders -> /api/django/monitoring/configs/providers
    [liste] disponible:inconnu, key:inconnu, label:inconnu
- frontend/src/api/monitoringApi.js :: getSlaEcart -> /api/django/monitoring/sla-disponibilite/<>/ecart
    disponibilite_garantie_pct:inconnu, disponibilite_mesuree_pct:inconnu, ecart_pct:inconnu, has_sla:booleen, installation:inconnu, jours_indisponibilite_excedentaire:inconnu, libelle_indicateur:inconnu, penalite_mad:inconnu, sous_garantie:inconnu, window_days:inconnu
- frontend/src/api/monitoringApi.js :: getSoiling -> /api/django/monitoring/configs/<>/soiling
    baseline_pr_pct:inconnu, current_pr_pct:inconnu, days_since_cleaning:inconnu, estimated_soiling_loss_pct:inconnu, installation:inconnu, last_cleaning_date:inconnu, reasons:inconnu, recommend_cleaning:inconnu
- frontend/src/api/monitoringApi.js :: getWarrantyCurve -> /api/django/monitoring/warranties/<>/curve
    has_warranty:booleen, installation:inconnu, manufacturer_recourse:inconnu, points:inconnu, threshold_pct:inconnu
- frontend/src/api/monitoringApi.js :: getWarrantyStatus -> /api/django/monitoring/warranties/<>/status
    actual_kwh:inconnu, compensation_mad:inconnu, guaranteed_kwh:inconnu, has_warranty:booleen, shortfall_kwh:inconnu, within_tolerance:inconnu, year:inconnu, year_in_progress:inconnu
- frontend/src/api/monitoringApi.js :: syncNow -> /api/django/monitoring/configs/<>/sync-now
    imported:inconnu, ok:booleen, provider:inconnu, ratio_pct:inconnu, ticket:inconnu, underperforming:inconnu
- frontend/src/api/notificationsApi.js :: accuserLectureAnnonce -> /api/django/notifications/annonces/<>/accuser-lecture
    lu:booleen
- frontend/src/api/notificationsApi.js :: approbationsAMoi -> /api/django/notifications/approbations-a-moi
    [liste] demandeur:texte, id:inconnu, libelle:inconnu, montant:inconnu, source:inconnu
- frontend/src/api/notificationsApi.js :: attentionSummary -> /api/django/notifications/attention-summary
    approbations:inconnu
- frontend/src/api/notificationsApi.js :: calendarCheck -> /api/django/notifications/calendar/check
    date:texte, detail:texte, is_jour_ouvre:inconnu, prochain_jour_ouvre:texte
- frontend/src/api/notificationsApi.js :: chiffres -> /api/django/notifications/chiffres
    [liste] coupees:inconnu, domaine:inconnu, event_label:inconnu, event_type:inconnu, suivies:inconnu, volume:inconnu
- frontend/src/api/notificationsApi.js :: choixDeReport -> /api/django/notifications/notifications/choix-de-report
    [liste] libelle:inconnu, quand:inconnu, report:inconnu
- frontend/src/api/notificationsApi.js :: ciblesAnnonce -> /api/django/notifications/annonces/cibles
    personnes:inconnu, roles:inconnu
- frontend/src/api/notificationsApi.js :: conformiteAnnonce -> /api/django/notifications/annonces/<>/conformite
    lus:inconnu, manquants:inconnu, total_cibles:nombre
- frontend/src/api/notificationsApi.js :: defautsRole -> /api/django/notifications/defauts-role
    detail:texte, roles:liste, types:inconnu
- frontend/src/api/notificationsApi.js :: encoreDues -> /api/django/notifications/notifications/encore-dues
    ids:liste
- frontend/src/api/notificationsApi.js :: essai -> /api/django/notifications/essai
    etat:inconnu, motif:inconnu
- frontend/src/api/notificationsApi.js :: etatCanaux -> /api/django/notifications/etat-canaux
    adresse:texte, appareil_connu:inconnu, email_configure:inconnu, push_configure:booleen
- frontend/src/api/notificationsApi.js :: getVapidPublicKey -> /api/django/notifications/push/vapid-public-key
    public_key:inconnu
- frontend/src/api/notificationsApi.js :: markAllRead -> /api/django/notifications/notifications/read-all
    ids:inconnu, updated:inconnu
- frontend/src/api/notificationsApi.js :: marquerVues -> /api/django/notifications/notifications/vues
    ids:inconnu, updated:inconnu
- frontend/src/api/notificationsApi.js :: messagesAccueilALire -> /api/django/notifications/messages-accueil/a-lire
    messages:inconnu
- frontend/src/api/notificationsApi.js :: nombreDestinatairesAnnonce -> /api/django/notifications/annonces/<>/nombre-destinataires
    nombre:nombre
- frontend/src/api/notificationsApi.js :: pushSubscribe -> /api/django/notifications/push/subscribe
    detail:texte, id:inconnu
- frontend/src/api/notificationsApi.js :: pushUnsubscribe -> /api/django/notifications/push/unsubscribe
    deleted:inconnu, detail:texte
- frontend/src/api/notificationsApi.js :: reglerDefautsRole -> /api/django/notifications/defauts-role
    detail:texte, roles:liste, types:inconnu
- frontend/src/api/notificationsApi.js :: reporter -> /api/django/notifications/notifications/<>/reporter
    retour:inconnu
- frontend/src/api/notificationsApi.js :: suivi -> /api/django/notifications/suivi
    lignes:liste, suite:booleen
- frontend/src/api/notificationsApi.js :: unreadCount -> /api/django/notifications/notifications/unread-count
    a_faire:inconnu, actions:inconnu, infos:nombre, non_vues:inconnu, unread:inconnu
- frontend/src/api/offlinesyncApi.js :: resoudreConflit -> /api/django/offlinesync/operations/<>/resoudre
    detail:texte, operation:inconnu, resultat:inconnu
- frontend/src/api/parametresApi.js :: essaiEmail -> /api/django/parametres/email-templates/essai
    envoye_a:inconnu
- frontend/src/api/parametresApi.js :: getEmailTemplates -> /api/django/parametres/email-templates/effective
    results:inconnu
- frontend/src/api/parametresApi.js :: getEnvoisClients -> /api/django/parametres/envois-clients
    email_branche:inconnu, envois:inconnu, rappel_avant_echeance_jours:inconnu
- frontend/src/api/parametresApi.js :: getMesSauvegardes -> /api/django/core/mes-sauvegardes
    copie_distante:inconnu, dernier_drill:inconnu, derniere_sauvegarde:inconnu, rpo_planifie:inconnu, rto_annonce_heures:inconnu
- frontend/src/api/parametresApi.js :: getStatutsEffective -> /api/django/parametres/statuts/effective
    detail:texte, domaine:inconnu, results:inconnu
- frontend/src/api/parametresApi.js :: getTranslationOverrides -> /api/django/parametres/traductions/effective
    overrides:inconnu
- frontend/src/api/parametresApi.js :: getUsageLimites -> /api/django/core/usage-limites
    genere_le:texte, ressources:inconnu
- frontend/src/api/parametresApi.js :: reglerEnvoiClient -> /api/django/parametres/envois-clients
    email_branche:inconnu, envois:inconnu, rappel_avant_echeance_jours:inconnu
- frontend/src/api/parametresApi.js :: saveEmailTemplates -> /api/django/parametres/email-templates/bulk
    detail:texte, results:inconnu
- frontend/src/api/parametresApi.js :: saveStatuts -> /api/django/parametres/statuts/bulk
    detail:texte, domaine:inconnu, results:inconnu, statuts:liste
- frontend/src/api/parametresApi.js :: saveTranslationOverrides -> /api/django/parametres/traductions/bulk
    detail:texte, overrides:inconnu
- frontend/src/api/portailApi.js :: consommation -> /api/django/portail/client/ma-consommation
    alertes_ouvertes:nombre, points:inconnu, provider_configure:inconnu, window_days:inconnu
- frontend/src/api/portailApi.js :: demander -> /api/django/portail/mes-contrats-maintenance/<>/demander
    detail:texte, type_demande:texte
- frontend/src/api/portailApi.js :: demanderNouveauLien -> /api/django/public/portail/dossier/<>/nouveau-lien
    detail:texte
- frontend/src/api/portailApi.js :: fil -> /api/django/portail/mes-demandes-sav/<>/fil
    detail:texte, results:inconnu
- frontend/src/api/portailApi.js :: get -> /api/django/portail/ma-preference
    langue:inconnu, langues_disponibles:inconnu
- frontend/src/api/portailApi.js :: lienAcces -> /api/django/portail/comptes-portail/<>/lien-acces
    detail:texte, lien:inconnu, token_acces:inconnu
- frontend/src/api/portailApi.js :: payer -> /api/django/portail/mes-factures/<>/payer
    detail:texte, montant:texte, paiement_en_ligne_actif:booleen, paiement_id:inconnu, reference:inconnu, statut:inconnu, virement:inconnu
- frontend/src/api/portailApi.js :: recherche -> /api/django/portail/client/recherche
    groups:inconnu, query:inconnu
- frontend/src/api/portailApi.js :: releves -> /api/django/portail/mes-chantiers/<>/releves
    detail:texte, equipements:inconnu, m3_jour_estime_devis:inconnu, omissions:inconnu, releves:inconnu
- frontend/src/api/portailApi.js :: renvoyerIdentifiants -> /api/django/portail/comptes-portail/<>/renvoyer-identifiants
    detail:texte, email:inconnu, email_envoye:inconnu, username:inconnu
- frontend/src/api/portailApi.js :: repondre -> /api/django/portail/mes-devis/<>/reponse
    reponse:inconnu
- frontend/src/api/portailApi.js :: repondreDevis -> /api/django/public/portail/dossier/<>/devis/<>/reponse
    reponse:inconnu
- frontend/src/api/portailApi.js :: set -> /api/django/portail/ma-preference
    langue:inconnu, langues_disponibles:inconnu
- frontend/src/api/portailApi.js :: verifier -> /api/django/public/portail/invitations/verifier
    detail:inconnu, langue:inconnu, marque:inconnu
- frontend/src/api/publicapiApi.js :: getCatalogue -> /api/django/publicapi/catalogue
    events:liste, scopes:liste
- frontend/src/api/publicapiApi.js :: getChangelog -> /api/public/v1/changelog
    results:liste
- frontend/src/api/publicapiApi.js :: getDocs -> /api/django/publicapi/docs
    authentification:objet, base_url:texte, endpoints:liste, endpoints_bulk:objet, endpoints_ecriture:objet, endpoints_lecture_simple:objet, introduction:texte, parametres_communs:objet, scopes:liste, sous_ressources:objet, titre:texte, version:texte, webhooks:objet
- frontend/src/api/publicapiApi.js :: getMonitoring -> /api/django/publicapi/monitoring
    appels:objet, depuis:texte, fenetre_jours:inconnu, jobs:objet, top_endpoints:inconnu, webhooks:objet
- frontend/src/api/publicapiApi.js :: getOpenApiSchema -> /api/public/v1/openapi.json
    components:objet, info:objet, openapi:inconnu, paths:inconnu, security:liste, servers:liste, webhooks:inconnu
- frontend/src/api/publicapiApi.js :: ocrToCrm -> /api/django/publicapi/ocr-to-crm
    devis_id:inconnu, devis_reference:inconnu, lead_id:inconnu, mode:inconnu
- frontend/src/api/publicapiApi.js :: sandboxTry -> /api/django/publicapi/sandbox/try
    resource:inconnu, results:inconnu, sandbox:booleen
- frontend/src/api/recordsApi.js :: getDoneActivities -> /api/django/records/activities/faites
    faites:inconnu
- frontend/src/api/recordsApi.js :: getMaFile -> /api/django/records/activities/ma-file
    items:inconnu, resume:objet, total:nombre
- frontend/src/api/recordsApi.js :: getMyActivities -> /api/django/records/activities/mine
    a_venir:liste, aujourdhui:liste, en_retard:liste
- frontend/src/api/recordsApi.js :: snoozeApprobation -> /api/django/records/activities/snooze-approbation
    detail:texte, ok:booleen
- frontend/src/api/recordsApi.js :: unfollow -> /api/django/records/followers/<>
    detail:texte
- frontend/src/api/reportingApi.js :: aTraiter -> /api/django/reporting/a-traiter
    lignes:inconnu, non_charge:inconnu
- frontend/src/api/reportingApi.js :: apercuEnvoi -> /api/django/reporting/saved-reports/apercu
    email_configure:inconnu, periode_au:inconnu, periode_du:inconnu, prochain_envoi:inconnu, whatsapp_configure:inconnu
- frontend/src/api/reportingApi.js :: approbationsEnAttente -> /api/django/reporting/approbations-en-attente
    a_decider:inconnu, items:inconnu, sla_jours:inconnu, total:nombre, voit_tout:inconnu, vue:inconnu
- frontend/src/api/reportingApi.js :: auditAnalytics -> /api/django/audit/analytics
    action_mix:inconnu, daily_counts:inconnu, detail:texte, failed_logins:inconnu, from:texte, object_churn:inconnu, to:texte, top_users:inconnu, total_entries:inconnu, window_days:inconnu
- frontend/src/api/reportingApi.js :: commercialDashboard -> /api/django/reporting/commercial/dashboard
    detail:texte, funnel:inconnu, leaderboard:inconnu, sales_velocity:inconnu, time_in_stage:inconnu, time_to_first_touch:inconnu, total_leads:nombre, total_signes:inconnu, win_rate_pct:inconnu
- frontend/src/api/reportingApi.js :: complementApprobation -> /api/django/reporting/approbations-en-attente/complement
    detail:texte
- frontend/src/api/reportingApi.js :: couperPartageSavedReport -> /api/django/reporting/saved-reports/<>/couper-partage
    partage_revoque_le:inconnu
- frontend/src/api/reportingApi.js :: effectiveDashboardConfig -> /api/django/reporting/dashboard-config/effective
    cards:inconnu, config_id:inconnu, menu_tier:inconnu, source:texte
- frontend/src/api/reportingApi.js :: envoyerMaintenant -> /api/django/reporting/saved-reports/<>/envoyer-maintenant
    envois:inconnu
- frontend/src/api/reportingApi.js :: executerRapportDefinition -> /api/django/reporting/rapport-definitions/<>/executer
    detail:texte, pivot:inconnu, rows:inconnu
- frontend/src/api/reportingApi.js :: funnelVelocity -> /api/django/reporting/pipeline/velocity
    detail:texte, velocity:inconnu
- frontend/src/api/reportingApi.js :: getCalendar -> /api/django/reporting/calendar
    detail:texte, events:inconnu, from:texte, to:texte
- frontend/src/api/reportingApi.js :: getCalendarSubscription -> /api/django/reporting/calendar/subscription
    token:inconnu, url:inconnu
- frontend/src/api/reportingApi.js :: getGeoPoints -> /api/django/reporting/geo
    counts:inconnu, detail:texte, points:inconnu
- frontend/src/api/reportingApi.js :: getNotifications -> /api/django/reporting/notifications
    activites_en_retard:inconnu, contrats_a_renouveler:inconnu, detail:texte, factures_impayees:inconnu, garanties_expirantes:inconnu, total:inconnu, visites_dues:inconnu
- frontend/src/api/reportingApi.js :: getPipeline -> /api/django/reporting/pipeline
    detail:texte, devis_par_statut:inconnu, gagnes:objet, par_etape:inconnu, perdus_par_motif:liste, prevision_ponderee:texte
- frontend/src/api/reportingApi.js :: getProbabilitesEtape -> /api/django/reporting/probabilites-etape
    probabilites:inconnu
- frontend/src/api/reportingApi.js :: integriteInsight -> /api/django/reporting/insights/integrite
    detail:texte, familles:inconnu, total_anomalies:inconnu
- frontend/src/api/reportingApi.js :: kpiFederes -> /api/django/reporting/reports/kpi-federes
    badges:inconnu, count:nombre, tuiles:inconnu
- frontend/src/api/reportingApi.js :: kpiP2p -> /api/django/reporting/p2p/kpi
    budgets_departement:liste, conformite_fournisseur_moyenne:inconnu, debut:inconnu, delai_demande_bcf_jours:inconnu, fin:inconnu, taux_conversion_pct:inconnu
- frontend/src/api/reportingApi.js :: listAnciensEnvois -> /api/django/reporting/saved-reports/anciens
    [liste] dernier_statut:texte, derniere_execution_le:inconnu, destinataires:inconnu, id:inconnu, rythme:inconnu, titre:inconnu
- frontend/src/api/reportingApi.js :: mesChiffres -> /api/django/reporting/mes-chiffres
    absents:liste, calcule_le:inconnu, chiffres:inconnu, commerciaux:inconnu, comparaison:inconnu, objectif:inconnu, periode:inconnu, personne:objet, relances:inconnu
- frontend/src/api/reportingApi.js :: rafraichirClasseur -> /api/django/reporting/classeurs/<>/rafraichir
    cellules:inconnu
- frontend/src/api/reportingApi.js :: regardMatin -> /api/django/reporting/regard-du-matin
    a_traiter:objet, absents:liste, aujourdhui:texte, calcule_le:inconnu, chiffres:inconnu, comparaison:inconnu, encaisse_cumule:inconnu, periode:inconnu, portee:inconnu, qui_relancer:inconnu, tranches:inconnu
- frontend/src/api/reportingApi.js :: regenererCalendarSubscription -> /api/django/reporting/calendar/subscription
    token:inconnu, url:inconnu
- frontend/src/api/reportingApi.js :: savTauxAttache -> /api/django/reporting/insights/sav-taux-attache
    avec_contrat:inconnu, detail:texte, taux_pct:inconnu, total:inconnu
- frontend/src/api/reportingApi.js :: savTicketsCoutMoyen -> /api/django/reporting/insights/sav-tickets-cout-moyen
    detail:texte, rows:inconnu
- frontend/src/api/reportingApi.js :: search -> /api/django/reporting/search
    detail:texte, groups:inconnu, query:inconnu
- frontend/src/api/reportingApi.js :: winLossBySource -> /api/django/reporting/commercial/win-loss-by-source
    by_canal:inconnu, by_source_technique:inconnu, detail:texte, summary:objet, top_loss_reasons:inconnu
- frontend/src/api/rolesApi.js :: getOrganisation -> /api/django/roles/organisation
    a_completer:inconnu, departements:liste, direction:inconnu, equipes_sans_departement:liste
- frontend/src/api/rolesApi.js :: getPermissionCatalog -> /api/django/roles/permission-catalog
    permissions:inconnu, routes:inconnu
- frontend/src/api/rolesApi.js :: getPermissionsDisponibles -> /api/django/roles/permissions-disponibles
    demandes:inconnu, modules:inconnu, permissions:inconnu
- frontend/src/api/savApi.js :: creerDevisTicket -> /api/django/sav/tickets/<>/creer-devis
    detail:inconnu, devis_id:inconnu, devis_reference:inconnu, lignes:inconnu
- frontend/src/api/savApi.js :: creerLeadDepuisTicket -> /api/django/sav/tickets/<>/creer-lead
    created:inconnu, lead_id:inconnu
- frontend/src/api/savApi.js :: creerProblemeDepuisRegroupement -> /api/django/sav/problemes/creer-depuis-regroupement
    id:inconnu, nb_tickets:nombre, reference:inconnu, titre:inconnu
- frontend/src/api/savApi.js :: delierTicketProbleme -> /api/django/sav/problemes/<>/delier-ticket
    delie:booleen, nb_tickets:nombre, probleme:inconnu, ticket:inconnu
- frontend/src/api/savApi.js :: genererVisitesDues -> /api/django/sav/contrats-maintenance/generer-dus
    ok:booleen, tickets_generes:inconnu
- frontend/src/api/savApi.js :: getEquipementDisponibilite -> /api/django/sav/equipements/<>/disponibilite
    disponibilite_pct:inconnu, duree_downtime_heures:nombre, duree_periode_heures:nombre
- frontend/src/api/savApi.js :: getEquipementPartageQr -> /api/django/sav/equipements/<>/partage-qr
    qr:inconnu, url:inconnu
- frontend/src/api/savApi.js :: getPiecesCompatibles -> /api/django/sav/tickets/<>/pieces-compatibles
    results:inconnu
- frontend/src/api/savApi.js :: getProblemeTickets -> /api/django/sav/problemes/<>/tickets
    results:liste
- frontend/src/api/savApi.js :: getRegistreGaranties -> /api/django/sav/equipements/registre-garanties
    expiring_soon_days:inconnu, parcs:inconnu, today:texte, totaux:inconnu
- frontend/src/api/savApi.js :: getRegroupementsSuggeres -> /api/django/sav/problemes/regroupements-suggeres
    fenetre_jours:inconnu, results:inconnu, seuil:inconnu
- frontend/src/api/savApi.js :: getRentabiliteContrats -> /api/django/sav/contrats-maintenance/rentabilite
    detail:texte, results:inconnu
- frontend/src/api/savApi.js :: getSavFiabiliteParc -> /api/django/sav/insights/sav-fiabilite
    couts_inclus:inconnu, results:inconnu
- frontend/src/api/savApi.js :: getSavFileAction -> /api/django/sav/tickets/file-action
    buckets:inconnu
- frontend/src/api/savApi.js :: getSavPareto -> /api/django/sav/insights/sav-pannes
    group_by:inconnu, results:inconnu
- frontend/src/api/savApi.js :: getSavResumeParEquipe -> /api/django/sav/insights/sav-resume-equipe
    results:inconnu
- frontend/src/api/savApi.js :: getTicketsSimilaires -> /api/django/sav/tickets/<>/similaires
    results:inconnu
- frontend/src/api/savApi.js :: getTourneePreventive -> /api/django/sav/contrats-maintenance/tournee
    count:nombre, results:inconnu
- frontend/src/api/savApi.js :: getTriageIa -> /api/django/sav/tickets/<>/triage-ia
    disponible:booleen, erreur:texte, kb_articles:inconnu, suggestion:inconnu
- frontend/src/api/savApi.js :: lienClientTicket -> /api/django/sav/tickets/<>/lien-client
    token:inconnu, url:inconnu
- frontend/src/api/savApi.js :: lierTicketProbleme -> /api/django/sav/problemes/<>/lier-ticket
    cree:inconnu, lien_id:inconnu, nb_tickets:nombre, probleme:inconnu, ticket:inconnu
- frontend/src/api/savApi.js :: neplusSuivreTicket -> /api/django/sav/tickets/<>/suivre
    suivi:booleen
- frontend/src/api/savApi.js :: planifierTournee -> /api/django/sav/contrats-maintenance/planifier-tournee
    ok:booleen, tickets_planifies:inconnu
- frontend/src/api/savApi.js :: removeTicketPiece -> /api/django/sav/tickets/<>/pieces/<>
    detail:texte
- frontend/src/api/savApi.js :: suivreTicket -> /api/django/sav/tickets/<>/suivre
    suivi:booleen
- frontend/src/api/statuspageApi.js :: prefillIncident -> /api/django/statuspage/historique-statut/<>/prefill-incident
    composants:liste, debute_le:inconnu, region:inconnu, severite:inconnu, titre:texte
- frontend/src/api/stockApi.js :: comparerFournisseurs -> /api/django/stock/produits/<>/comparer-fournisseurs
    [liste] date_dernier_achat:inconnu, fournisseur_id:inconnu, fournisseur_nom:inconnu, prix_achat:texte
- frontend/src/api/stockApi.js :: comparerTcoFournisseurs -> /api/django/stock/produits/<>/comparer-tco
    cout_rupture_jour:texte, fournisseurs:inconnu, produit:inconnu
- frontend/src/api/stockApi.js :: deciderCandidatureFournisseur -> /api/django/stock/fournisseurs/<>/decider-candidature
    detail:texte, id:inconnu, statut_validation:inconnu
- frontend/src/api/stockApi.js :: definirPanneauParDefaut -> /api/django/stock/produits/<>/definir-panneau-par-defaut
    motif:inconnu, nom:inconnu, pmax_wc:inconnu, produit_id:inconnu, source:inconnu
- frontend/src/api/stockApi.js :: deposerFichierPvsyst -> /api/django/stock/fiches-techniques/importer-datasheet
    champ:inconnu, champs_attendus_absents:inconnu, confirme:booleen, controles_omis:inconnu, conversions:inconnu, deja_saisis:inconnu, detail:inconnu, ecrits:inconnu, fiche:inconnu, ligne:inconnu, mapping:inconnu, non_reconnus:inconnu, reconnus:inconnu, refus:inconnu, type_fiche:inconnu
- frontend/src/api/stockApi.js :: exploserKit -> /api/django/stock/kits/<>/exploser
    detail:texte, kit_id:inconnu, kit_nom:inconnu, lignes:inconnu, quantite_kit:inconnu
- frontend/src/api/stockApi.js :: forceDeleteFournisseur -> /api/django/stock/fournisseurs/<>/force-delete
    bloquants:inconnu, detail:texte
- frontend/src/api/stockApi.js :: forceDeleteProduit -> /api/django/stock/produits/<>/force-delete
    archived:booleen, bloquants:inconnu, detail:texte, nb_mouvements:nombre
- frontend/src/api/stockApi.js :: genererBcfReappro -> /api/django/stock/produits/generer-bcf-reappro
    bon_commande_id:inconnu, detail:texte, fusionne:inconnu, nb_lignes:nombre, reference:inconnu
- frontend/src/api/stockApi.js :: getChecklistClotureAchats -> /api/django/stock/achats-parametres/checklist-cloture
    demandes_en_attente_anciennes:liste, detail:texte, documents_expires:inconnu, factures_en_exception:liste, nb_demandes_en_attente_anciennes:nombre, nb_documents_expires:nombre, nb_factures_en_exception:nombre, periode:inconnu, seuil_jours:nombre
- frontend/src/api/stockApi.js :: getComptesAPayer -> /api/django/stock/factures-fournisseur/comptes-a-payer
    results:inconnu, total_du:texte
- frontend/src/api/stockApi.js :: getDelaiMesureFournisseur -> /api/django/stock/fournisseurs/<>/delai-mesure
    delai_annonce_jours:inconnu, delai_mesure_jours:inconnu, delai_retenu_jours:inconnu, ecart_jours:inconnu, ecart_pct:inconnu, ecart_type_jours:inconnu, fenetre_mois:inconnu, fournisseur_id:inconnu, nb_mesures:nombre, produit_id:inconnu, seuil_ecart_pct:inconnu, utiliser_delai_reel:inconnu
- frontend/src/api/stockApi.js :: getEchantillonnageReception -> /api/django/stock/receptions-fournisseur/<>/echantillonnage
    controle:inconnu, echantillon_requis:inconnu, unites_attendues:inconnu
- frontend/src/api/stockApi.js :: getFavorisCatalogueAchat -> /api/django/stock/catalogue-achat/favoris
    epingles:inconnu, produit_ids:inconnu, recents:inconnu
- frontend/src/api/stockApi.js :: getKitDisponibilite -> /api/django/stock/kits/<>/disponibilite
    composants:inconnu, detail:texte, goulots:inconnu, kit_id:inconnu, kit_nom:inconnu, kits_assemblables:inconnu
- frontend/src/api/stockApi.js :: getLotFefo -> /api/django/stock/lots-entrepot/fefo
    [liste] date_peremption:inconnu, detail:texte, lot_id:inconnu, numero_lot:inconnu, quantite:inconnu
- frontend/src/api/stockApi.js :: getOnboardingFournisseur -> /api/django/stock/fournisseurs/<>/onboarding
    dossier:inconnu, obligatoire:inconnu, progression:inconnu
- frontend/src/api/stockApi.js :: getPanneauParDefaut -> /api/django/stock/panneau-par-defaut
    motif:inconnu, nom:inconnu, pmax_wc:inconnu, produit_id:inconnu, source:inconnu
- frontend/src/api/stockApi.js :: getPretDevisAgricole -> /api/django/stock/produits/pret-devis-agricole
    nb_obligatoires_manquants:inconnu, postes:inconnu, pret:booleen
- frontend/src/api/stockApi.js :: getPretDevisCi -> /api/django/stock/produits/pret-devis-ci
    nb_obligatoires_manquants:inconnu, postes:inconnu, pret:booleen
- frontend/src/api/stockApi.js :: getProduitUtiliseDans -> /api/django/stock/produits/<>/utilise-dans
    chantiers:inconnu, devis:inconnu, leads:inconnu, limite:inconnu
- frontend/src/api/stockApi.js :: getRapportPertes -> /api/django/stock/produits/rapport-pertes
    [liste] par_motif:inconnu, produit_id:inconnu, produit_nom:inconnu, quantite_totale:inconnu, valeur_totale:texte
- frontend/src/api/stockApi.js :: getValorisationADate -> /api/django/stock/produits/valorisation-a-date
    date:texte, detail:texte, lignes:inconnu, total:inconnu
- frontend/src/api/stockApi.js :: inventaire -> /api/django/stock/produits/inventaire
    ajustes:nombre, detail:texte, inchanges:nombre, mouvements:liste
- frontend/src/api/stockApi.js :: prixEffectifFournisseur -> /api/django/stock/prix-fournisseurs/effectif
    detail:texte, prix_effectif:inconnu
- frontend/src/api/stockApi.js :: produitPrevisionnel -> /api/django/stock/produits/<>/previsionnel
    disponible:inconnu, entrees_attendues:inconnu, produit_id:inconnu, solde_projete:inconnu, sorties_attendues:inconnu, timeline:inconnu
- frontend/src/api/stockApi.js :: provisionnerAccesFournisseur -> /api/django/stock/fournisseurs/<>/provisionner-acces
    cree:inconnu, detail:texte, email:texte, email_envoye:inconnu, fournisseur_id:inconnu, username:inconnu, utilisateur_id:inconnu
- frontend/src/api/stockApi.js :: remplacerComposantKits -> /api/django/stock/kits/remplacer-composant
    detail:texte, dry_run:booleen, kits_installations:liste, kits_stock:inconnu, nb_total:inconnu, produit_ancien:inconnu, produit_nouveau:inconnu
- frontend/src/api/stockApi.js :: resolveCode -> /api/django/stock/produits/resolve
    chantier:inconnu, client:inconnu, created:inconnu, date_fin_garantie:inconnu, date_peremption:inconnu, detail:texte, gs1:inconnu, id:inconnu, label:inconnu, nb_tickets_ouverts:inconnu, numero_lot:inconnu, numero_serie:inconnu, quantite:inconnu, quantite_restante:inconnu, reference:inconnu, route:texte, serie:texte, sku:texte, statut:inconnu, type:texte
- frontend/src/api/stockApi.js :: retirerPanneauParDefaut -> /api/django/stock/produits/<>/retirer-panneau-par-defaut
    motif:inconnu, nom:inconnu, pmax_wc:inconnu, produit_id:inconnu, source:inconnu
- frontend/src/api/stockApi.js :: revoquerAccesFournisseur -> /api/django/stock/fournisseurs/<>/revoquer-acces
    actif:inconnu, comptes_desactives:inconnu, detail:texte, fournisseur_id:inconnu, jetons_revoques:inconnu
- frontend/src/api/stockApi.js :: scanGs1ReceptionFournisseur -> /api/django/stock/receptions-fournisseur/scan-gs1
    date_peremption:inconnu, detail:texte, numero_lot:inconnu, numeros_serie:inconnu, produit_id:inconnu, produit_nom:inconnu
- frontend/src/api/stockApi.js :: setFavorisCatalogueAchat -> /api/django/stock/catalogue-achat/favoris
    epingles:inconnu, produit_ids:inconnu, recents:inconnu
- frontend/src/api/stockApi.js :: validerInventaireSession -> /api/django/stock/inventaire-sessions/<>/valider
    ajustes:inconnu, detail:texte, inchanges:inconnu
- frontend/src/api/stockApi.js :: valorisation -> /api/django/stock/produits/valorisation
    lignes:inconnu, par_emplacement:liste, total:inconnu
- frontend/src/api/tiersApi.js :: doublons -> /api/django/tiers/tiers/doublons
    clusters:inconnu, count:nombre
- frontend/src/api/tiersApi.js :: verifierDoublon -> /api/django/tiers/tiers/verifier-doublon
    email_matches:inconnu, ice_matches:inconnu
- frontend/src/api/trashApi.js :: restaurer -> /api/django/trash/corbeille/<>/restaurer
    element:inconnu, restaure:booleen
- frontend/src/api/uxviewsApi.js :: importFavoris -> /api/django/uxviews/favoris/importer
    importes:inconnu, non_resolues:inconnu
- frontend/src/api/uxviewsApi.js :: importSavedViews -> /api/django/uxviews/saved-views/importer
    created:inconnu, erreurs:inconnu
- frontend/src/api/ventesApi.js :: annulerNoteDebit -> /api/django/ventes/notes-debit/<>/annuler
    avoir:inconnu, cree:inconnu, detail:inconnu, note_debit:inconnu
- frontend/src/api/ventesApi.js :: apercuFacturerVente -> /api/django/ventes/devis/<>/facturer
    acompte_propose:inconnu, brouillon_a_emettre:inconnu, plan:liste, prochaine:inconnu, vente:inconnu
- frontend/src/api/ventesApi.js :: arrondiCaisseFacture -> /api/django/ventes/factures/<>/arrondi-caisse
    applicable:inconnu, ecart:texte, montant_arrondi:texte, montant_du:texte, pas:texte
- frontend/src/api/ventesApi.js :: confirmerAvoirRevision -> /api/django/ventes/devis/<>/confirmer-avoir-revision
    avoirs:liste, code:inconnu, detail:inconnu
- frontend/src/api/ventesApi.js :: contacterSuperieur -> /api/django/ventes/devis/<>/contacter-superieur
    detail:texte, recipients:liste
- frontend/src/api/ventesApi.js :: creerDevisAuto -> /api/django/ventes/devis/auto
    alertes:liste, choix:inconnu, composition:inconnu, detail:inconnu, devis_id:inconnu, economie_an_1_ht:inconnu, economie_an_1_ht_avec:inconnu, field:inconnu, id:inconnu, kwc:inconnu, kwc_avec:inconnu, lead_id:inconnu, nb_lignes:nombre, option_unique:inconnu, options:inconnu, postes_apres_visite:inconnu, proposal_path:inconnu, proposal_token:inconnu, reference:inconnu, retour_ans:inconnu, retour_ans_avec:inconnu, statut:inconnu, total_ttc:inconnu
- frontend/src/api/ventesApi.js :: deletePreset -> /api/django/ventes/presets/<>
    detail:texte
- frontend/src/api/ventesApi.js :: demanderSignatureAvenant -> /api/django/ventes/devis/<>/avenant/demander-signature
    code:texte, detail:texte, share_link:inconnu, tache_id:inconnu
- frontend/src/api/ventesApi.js :: dgiConformiteFacture -> /api/django/ventes/factures/<>/dgi-conformite
    conforme:booleen, detail:texte, problemes:inconnu
- frontend/src/api/ventesApi.js :: dupliquerVarianteGamme -> /api/django/ventes/devis/<>/dupliquer-variante-gamme
    detail:texte, gamme:inconnu, gammes:liste, source:inconnu
- frontend/src/api/ventesApi.js :: envoyerEmailDevis -> /api/django/ventes/devis/<>/envoyer-email
    code:inconnu, detail:inconnu, devis_statut:inconnu, email_statut:inconnu, log_id:inconnu, proposal_path:inconnu, statut:texte
- frontend/src/api/ventesApi.js :: envoyerEmailFacture -> /api/django/ventes/factures/<>/envoyer-email
    detail:inconnu, email_log_id:inconnu, to_email:inconnu
- frontend/src/api/ventesApi.js :: envoyerExempleDevis -> /api/django/ventes/devis/<>/envoyer-exemple
    devis_statut:inconnu
- frontend/src/api/ventesApi.js :: etatPdfDevis -> /api/django/ventes/devis/<>/etat-pdf
    date:inconnu, devis:inconnu, erreur:inconnu, fichier_pdf:booleen, statut:inconnu
- frontend/src/api/ventesApi.js :: etudeCiPreview -> /api/django/ventes/etude-ci/preview
    alertes:inconnu, bilan:inconnu, composition:inconnu, devis_auto:objet, economie_ci:inconnu, entrees_resolues:inconnu, feuille_consommation_retenue:inconnu, hypotheses:inconnu, methode:inconnu, niveau_donnees:inconnu, option_avec:inconnu, production:inconnu, profil_charge:inconnu, regime_8221_suggere:inconnu, sous_reserve_visite:inconnu, taille:inconnu, version_moteur:inconnu
- frontend/src/api/ventesApi.js :: exportStatus -> /api/django/ventes/export/status/<>
    detail:texte, download_url:inconnu, filename:inconnu, status:texte
- frontend/src/api/ventesApi.js :: genererPdfDevis -> /api/django/ventes/devis/<>/generer-pdf
    demande:inconnu, detail:inconnu, field:texte, task_id:inconnu
- frontend/src/api/ventesApi.js :: genererPdfFacture -> /api/django/ventes/factures/<>/generer-pdf
    detail:texte, task_id:inconnu
- frontend/src/api/ventesApi.js :: getCashFlowForecast -> /api/django/ventes/insights/cash-flow
    buckets:inconnu, mode:texte, rows:inconnu, total_en_cours:inconnu
- frontend/src/api/ventesApi.js :: getDevisActionBoard -> /api/django/ventes/devis/action-requise
    buckets:inconnu, devis:inconnu, wa_drafts:inconnu
- frontend/src/api/ventesApi.js :: getDevisSynthese -> /api/django/ventes/devis/synthese
    a_relancer:inconnu, batterie:inconnu, par_statut:inconnu, remplaces:inconnu, total:inconnu, totaux_a_jour:inconnu, totaux_en_attente:inconnu
- frontend/src/api/ventesApi.js :: getFacturesKpis -> /api/django/ventes/factures/kpis
    encaisse_mois:texte, encaisse_mois_precedent:texte, mois:texte, mois_precedent:texte, nb_a_echoir_7j:inconnu, nb_en_retard:inconnu, nb_impayees:inconnu, total_a_echoir_7j:texte, total_du:texte, total_en_retard:texte
- frontend/src/api/ventesApi.js :: getLectureClientDevis -> /api/django/ventes/devis/<>/lecture-client
    friction:inconnu, sections:inconnu
- frontend/src/api/ventesApi.js :: getPrefillSite -> /api/django/ventes/devis/prefill-site
    client:inconnu, detail:texte, profil:inconnu
- frontend/src/api/ventesApi.js :: getRelanceApercu -> /api/django/ventes/factures/<>/relance-apercu
    deja_tous_envoyes:inconnu, email_client:inconnu, facture_id:inconnu, facture_reference:inconnu, jours_retard:inconnu, message:inconnu, montant_du:inconnu, niveau_suivant:inconnu, niveaux:liste, peut_envoyer_email:booleen, relances_envoyees:nombre, sujet:inconnu
- frontend/src/api/ventesApi.js :: getSimulationStatus -> /api/django/ventes/devis/<>/simulation-status/<>
    detail:texte, simulation:inconnu, status:texte
- frontend/src/api/ventesApi.js :: getVarianteConfig -> /api/django/ventes/devis/variante-config
    detail:texte, variante_pct:texte
- frontend/src/api/ventesApi.js :: lienPaiementFacture -> /api/django/ventes/factures/<>/lien-paiement
    detail:inconnu, expires_at:texte, montant:texte, montant_a_payer:texte, pay_url:inconnu, provider:inconnu, statut:inconnu, token:inconnu
- frontend/src/api/ventesApi.js :: mettreAJourConception -> /api/django/ventes/devis/<>/mettre-a-jour-conception
    ancien_total_ttc:inconnu, appliquees:liste, code:inconnu, detail:inconnu, devis_id:inconnu, non_appliquees:inconnu, nouveau_total_ttc:inconnu
- frontend/src/api/ventesApi.js :: partagePdfDevis -> /api/django/ventes/devis/<>/pdf-partage
    devis_statut:inconnu
- frontend/src/api/ventesApi.js :: patchEtudeParams -> /api/django/ventes/devis/<>/etude-params
    code:inconnu, detail:inconnu, etude_params:inconnu, field:texte, par_vous:inconnu, passe_outre:inconnu, passe_outre_effet:inconnu, revision_possible:inconnu, statut:inconnu, updated_at:inconnu, updated_by_nom:inconnu
- frontend/src/api/ventesApi.js :: pdfAPartagerDevis -> /api/django/ventes/devis/<>/pdf-partage
    devis_statut:inconnu
- frontend/src/api/ventesApi.js :: postEtudeHorairePreview -> /api/django/ventes/etude-horaire/preview
    avertissements:inconnu, consommation:objet, detail:texte, dimensionnement:inconnu, estimation_conso:inconnu, etude:inconnu, profil:objet
- frontend/src/api/ventesApi.js :: recomposerBatteriesCi -> /api/django/ventes/etude-ci/recomposer-batteries
    alertes:liste, devis_id:inconnu, kwc_avec:inconnu, lignes_changees:booleen, nb_batteries:inconnu, nb_panneaux_avec:inconnu, onduleur_extension:inconnu, quantite_recommandee:inconnu
- frontend/src/api/ventesApi.js :: resoudrePlanCommission -> /api/django/ventes/plans-commission/resoudre
    owner:inconnu, plan:inconnu, source:inconnu
- frontend/src/api/ventesApi.js :: revoquerLienPublic -> /api/django/ventes/devis/<>/revoquer-lien-public
    revoque_le:inconnu, revoques:inconnu
- frontend/src/api/ventesApi.js :: setVarianteConfig -> /api/django/ventes/devis/variante-config
    detail:texte, variante_pct:texte
- frontend/src/api/ventesApi.js :: shareLinkDevis -> /api/django/ventes/devis/<>/share-link
    detail:inconnu, gamme:inconnu, niveau:inconnu, otp_lecture:inconnu, path:inconnu, path_interne:inconnu, sections:objet, token:inconnu, token_interne:inconnu
- frontend/src/api/ventesApi.js :: simulerEtudeDevis -> /api/django/ventes/devis/<>/simuler
    detail:inconnu, job_id:inconnu, passe_outre:inconnu, passe_outre_effet:inconnu, revision_possible:inconnu, status:texte, status_url:inconnu, statut:inconnu, zones:nombre
- frontend/src/api/ventesApi.js :: superiorContactStatus -> /api/django/ventes/devis/<>/superior-contact-status
    requested:booleen, requested_at:inconnu, seen:booleen, seen_by:inconnu
- frontend/src/api/ventesApi.js :: whatsappDevis -> /api/django/ventes/devis/<>/whatsapp
    detail:texte, devis_statut:inconnu, message:inconnu, phone:inconnu, url:inconnu, wa_url:inconnu
- frontend/src/api/ventesApi.js :: whatsappFacture -> /api/django/ventes/factures/<>/whatsapp
    detail:inconnu, message:inconnu, phone:inconnu, url:inconnu, wa_url:inconnu
- frontend/src/api/ventesApi.js :: whatsappPreviewDevis -> /api/django/ventes/devis/<>/whatsapp-preview
    detail:texte, devis_statut:inconnu, gamme:inconnu, message:inconnu, message_relance:inconnu, phone:inconnu, preview:booleen, url:inconnu, wa_url:inconnu
- frontend/src/api/visitesApi.js :: getAssignables -> /api/django/crm/assignable-users
    [liste] avatar_url:inconnu, first_name:texte, id:inconnu, last_name:texte, nom:inconnu, poste:inconnu, username:inconnu
- frontend/src/api/visitesApi.js :: getDelaisVisites -> /api/django/visites/visites/delais
    au:texte, detail:texte, du:texte, en_retard:inconnu, en_retard_total:nombre, etapes:inconnu, jours:inconnu, leads:nombre, par_commercial:inconnu, par_technicien:inconnu, seuils:objet
- frontend/src/api/visitesApi.js :: getMaJournee -> /api/django/visites/ma-journee
    date:texte, en_retard_count:nombre, visites:liste
- frontend/src/api/visitesApi.js :: getTableauDeBord -> /api/django/visites/tableau-de-bord
    au:texte, delais:inconnu, du:texte, en_attente_plus_ancienne_jours:inconnu, indicateurs:objet, par_semaine:inconnu, par_technicien:inconnu, periode_jours:inconnu, premier_coup_pourcent:inconnu, totaux:inconnu
- frontend/src/api/visitesApi.js :: getTableauDeBordListe -> /api/django/visites/tableau-de-bord/liste
    count:nombre, indicateur:inconnu, results:inconnu, titre:inconnu
- frontend/src/api/visitesApi.js :: getVisite -> /api/django/visites/visites/<>
    _non_releves:inconnu, arrivee_le:inconnu, checklist:inconnu, client_panel:objet, commercial:inconnu, completude:objet, date_prevue:inconnu, date_realisee:inconnu, declare:inconnu, devis:inconnu, devis_final_propose:inconnu, duree_minutes:inconnu, en_route_le:inconnu, exemple:inconnu, fin_prevue:inconnu, gabarit:inconnu, heure_debut:inconnu, id:inconnu, lead:inconnu, liens:objet, mesures:inconnu, modifiable:inconnu, notes:texte, photo_toit:inconnu, qualification:inconnu, raison_lecture_seule:inconnu, releve_ci:inconnu, retour_terrain:texte, signature:inconnu, statut:inconnu, updated_at:inconnu
- frontend/src/api/visitesApi.js :: rechercherLeads -> /api/django/visites/leads-recherche
    results:inconnu
- frontend/src/api/visitesApi.js :: reviserDevisApresVisite -> /api/django/ventes/etude-ci/reviser-apres-visite
    alertes:inconnu, cree:inconnu, devis_id:inconnu, lignes_changees:inconnu, mesures_utilisees:inconnu, reference:inconnu, version:inconnu
- frontend/src/features/adminops/adminopsApi.js :: appliquerPackage -> /api/django/adminops/config-packages/appliquer
    custom_fields:inconnu, detail:texte, message_templates:inconnu, roles_custom:inconnu
- frontend/src/features/adminops/adminopsApi.js :: previsualiserPackage -> /api/django/adminops/config-packages/previsualiser
    custom_fields:inconnu, detail:texte, message_templates:inconnu, roles_custom:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: acquitterSimulation -> /api/django/adsengine/plans-vol/autonomie/acquitter-simulation
    actif:inconnu, detail:texte, manquantes:liste, portes:inconnu, pret:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: autonomie -> /api/django/adsengine/plans-vol/autonomie
    actif:inconnu, detail:texte, manquantes:liste, portes:inconnu, pret:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: backtest -> /api/django/adsengine/regles/<>/backtest
    label_fr:inconnu, proposals:inconnu, range:objet, reason:texte, summary:objet, supported:booleen, template_key:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: checklist -> /api/django/adsengine/creatifs/checklist
    allowed:inconnu, forbidden:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: conclude -> /api/django/adsengine/experiences/<>/conclure
    decision_log:inconnu, detail:texte, node:inconnu, validated:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: createEngagement -> /api/django/adsengine/audiences/engagement
    audience_id:texte, detail:texte, error:inconnu, preset:inconnu, retention_days:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: creativeRanking -> /api/django/adsengine/campaigns/creative-ranking
    [liste] cout_mad:inconnu, detail:texte, id:inconnu, nom:inconnu, reponses_whatsapp:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: deliveryEstimate -> /api/django/adsengine/audiences/delivery-estimate
    detail:texte, error:inconnu, estimate:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: desactiverAutonomie -> /api/django/adsengine/plans-vol/autonomie/desactiver
    actif:inconnu, detail:texte, manquantes:liste, portes:inconnu, pret:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: detectors -> /api/django/adsengine/anomalies/detecteurs
    detecteurs:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: dryRun -> /api/django/adsengine/regles/dry-run
    detail:texte, objets_touches:inconnu, resume_fr:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: engagementPresets -> /api/django/adsengine/audiences/engagement
    detail:texte, presets:liste
- frontend/src/features/adsengine/adsengineApi.js :: fullBackfill -> /api/django/adsengine/campaigns/backfill-complet
    detail:texte, queued:booleen
- frontend/src/features/adsengine/adsengineApi.js :: generateGroundedVariants -> /api/django/adsengine/generation/variantes-ancrees
    detail:texte, enabled:booleen
- frontend/src/features/adsengine/adsengineApi.js :: generateVariants -> /api/django/adsengine/creatifs/<>/variantes
    variants_created:nombre
- frontend/src/features/adsengine/adsengineApi.js :: journal -> /api/django/adsengine/regles/journal
    detail:texte, results:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: mesures -> /api/django/adsengine/veille/decouvertes/<>/mesures
    annonceurs_distincts:objet, appels_par_mot_cle:liste, decouverte_id:inconnu, doublons:objet, part_dropshipper:objet, part_par_classe:inconnu, part_pubs_actives_5_jours:inconnu, pubs_par_appel:objet, rappel_concurrents_nommes:objet, saturation:objet, taux_remplissage_domaine:objet
- frontend/src/features/adsengine/adsengineApi.js :: preflight -> /api/django/adsengine/plans-vol/preflight
    detail:texte, portes:inconnu, pret:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: simulate -> /api/django/adsengine/plans-vol/simulate
    allocations:liste, cree_le:texte, decisions:liste, id:inconnu, nom:inconnu, scenarios:liste
- frontend/src/features/adsengine/adsengineApi.js :: syncNow -> /api/django/adsengine/campaigns/sync-now
    campaigns:nombre, detail:texte, synced:booleen
- frontend/src/features/adsengine/adsengineApi.js :: validate -> /api/django/adsengine/plans-vol/validate
    detail:texte, ok:inconnu, raisons:inconnu
- frontend/src/features/adsengine/adsengineApi.js :: veille -> /api/django/adsengine/concurrents/veille
    brief_material:inconnu, cadence:inconnu, finding:inconnu
- frontend/src/features/auth/motDePasseOublieApi.js :: choisir -> /api/django/auth/mot-de-passe-oublie/choisir
    detail:texte
- frontend/src/features/auth/motDePasseOublieApi.js :: demander -> /api/django/auth/mot-de-passe-oublie
    accepte:inconnu, detail:inconnu, renvoyer_dans_s:inconnu
- frontend/src/features/auth/motDePasseOublieApi.js :: etat -> /api/django/auth/mot-de-passe-oublie/lien
    etat:inconnu, identifiant:inconnu, invitation:inconnu, longueur_minimale:inconnu
- frontend/src/features/crm/relances/suiviApi.js :: absences -> /api/django/crm/relance-etapes/absences
    absences:inconnu
- frontend/src/features/crm/relances/suiviApi.js :: declarerAbsence -> /api/django/crm/relance-etapes/absences
    a_traiter:inconnu, absence:inconnu, erreurs:inconnu, etapes_reportees:inconnu
- frontend/src/features/crm/relances/suiviApi.js :: depuisLaLecture -> /api/django/crm/relance-etapes
    count:nombre, file:objet, results:inconnu
- frontend/src/features/entites/entitesApi.js :: groupe -> /api/django/entites/entites/groupe
    disponible:booleen, effectif_note:texte, entites:inconnu, total:objet
- frontend/src/features/entites/entitesApi.js :: historique -> /api/django/entites/entites/<>/historique
    [liste] body:inconnu, created_at:inconnu, created_by:inconnu, field_label:inconnu, id:inconnu, kind:inconnu, new_value:inconnu, old_value:inconnu
- frontend/src/features/entites/entitesApi.js :: mesEntites -> /api/django/entites/entites/mes-entites
    [liste] code:inconnu, id:inconnu, nom:inconnu
- frontend/src/features/entites/entitesApi.js :: noter -> /api/django/entites/entites/<>/noter
    ok:booleen
- frontend/src/features/stock/api/entrepotCasiersApi.js :: executerTache -> /api/django/stock/taches-reappro-interne/<>/executer
    bin_cible:inconnu, bin_source:inconnu, detail:texte, id:inconnu, mouvement_id:inconnu, quantite:inconnu, statut:inconnu
- frontend/src/features/stock/api/expeditionsApi.js :: ajouterUnitePlan -> /api/django/stock/plans-chargement/<>/unites
    avertissement:inconnu, capacite_kg:inconnu, capacite_m3:inconnu, depassement:inconnu, detail:texte, nb_unites:nombre, plan:inconnu, poids_kg:inconnu, poids_utilise_pct:inconnu, volume_m3:inconnu, volume_utilise_pct:inconnu
- frontend/src/features/stock/api/expeditionsApi.js :: deplacer -> /api/django/stock/unites-logistiques/<>/deplacer
    bin_code:inconnu, bin_destination:inconnu, detail:texte, lignes_deplacees:nombre, sscc:inconnu, unite_logistique:inconnu, unites_deplacees:liste
- frontend/src/features/stock/api/expeditionsApi.js :: tarifs -> /api/django/stock/expeditions/tarifs
    detail:texte, offres:inconnu, unite_logistique:inconnu
- frontend/src/features/stock/api/expeditionsApi.js :: tracking -> /api/django/stock/expeditions/<>/tracking
    a_une_etiquette:booleen, date_expedition:inconnu, destination:inconnu, numero_suivi:inconnu, statut:inconnu, transporteur_provider:inconnu
- frontend/src/features/stock/api/expeditionsApi.js :: verifierCapacite -> /api/django/stock/plans-chargement/<>/verifier-capacite
    avertissement:texte, capacite_kg:inconnu, capacite_m3:inconnu, depassement:inconnu, nb_unites:nombre, plan:inconnu, poids_kg:inconnu, poids_utilise_pct:inconnu, volume_m3:inconnu, volume_utilise_pct:inconnu
- frontend/src/features/stock/api/kitsApi.js :: disponibilite -> /api/django/stock/kits/<>/disponibilite
    composants:inconnu, detail:texte, goulots:inconnu, kit_id:inconnu, kit_nom:inconnu, kits_assemblables:inconnu
- frontend/src/features/stock/api/kitsApi.js :: remplacerComposant -> /api/django/stock/kits/remplacer-composant
    detail:texte, dry_run:booleen, kits_installations:liste, kits_stock:inconnu, nb_total:inconnu, produit_ancien:inconnu, produit_nouveau:inconnu
- frontend/src/features/stock/api/negoceApi.js :: releve -> /api/django/stock/consignations/<>/releve
    adresse_site:inconnu, client_id:inconnu, date_depot:texte, declarations:liste, depot_id:inconnu, produit_id:inconnu, produit_nom:inconnu, quantite_consommee:inconnu, quantite_deposee:inconnu, quantite_facturee:inconnu, quantite_restante:inconnu, statut:inconnu
- frontend/src/features/stock/api/pickingApi.js :: genererComptages -> /api/django/stock/plans-comptage-tournant/generer
    plans_dus:inconnu, sessions:inconnu
- frontend/src/features/stock/api/quaisApi.js :: importAsn -> /api/django/stock/unites-logistiques/import-asn
    erreurs:inconnu, lignes:inconnu, sscc:inconnu, unite_connue:booleen, valide:booleen
- frontend/src/features/stock/api/quaisApi.js :: planning -> /api/django/stock/quais/planning
    date_debut:inconnu, date_fin:inconnu, detail:texte, quais:liste, vue:inconnu
- frontend/src/features/stock/api/qualiteApi.js :: impactRappel -> /api/django/stock/alertes-rappel/<>/impact
    alerte:inconnu, casiers:inconnu, chantiers:liste, colis:liste, lots:inconnu, produit:objet, stock_restant:inconnu
- frontend/src/features/stock/api/qualiteApi.js :: leverQuarantaine -> /api/django/stock/blocages-qualite/lever-quarantaine
    bin:nombre, blocages_leves:inconnu, detail:texte
- frontend/src/features/stock/api/rfaApi.js :: calcul -> /api/django/stock/accords-rfa-fournisseur/<>/calcul
    accord_id:inconnu, avoir_deja_genere:inconnu, ca_achat:texte, fournisseur_id:inconnu, montant_du:texte, periode_debut:texte, periode_fin:texte, progression_pct:texte, seuil_atteint:inconnu, seuil_ca_achat:texte
- frontend/src/features/stock/api/rfaApi.js :: genererAvoir -> /api/django/stock/accords-rfa-fournisseur/<>/generer-avoir
    avoir_id:inconnu, detail:texte, montant_ttc:texte, reference:inconnu

# ===========================================================================
# RESSOURCES SERVIES PAR UN SERIALISEUR DRF (PACT177)
# ===========================================================================
#
# Le bloc ci-dessus fige les AGREGATS (un dictionnaire litteral lu dans le
# code). Celui-ci fige les RESSOURCES : `serializer_class` -> `Meta.fields` ->
# modele. On y trouve les NOMS de champs exposes et, pour chaque champ a
# `choices`, SES VALEURS — c'est la que vit le vocabulaire qu'un ecran invente
# (`type` pour `kind`, `statut` pour `status`).
#
# Une vue dont le serialiseur n'est pas resoluble statiquement
# (`get_serializer_class` dynamique, `fields = '__all__'`, `exclude = …`, ou
# une `list()`/`retrieve()` ecrite a la main) est ABSENTE d'ici : un doute ne
# rougit jamais.

- frontend/src/api/accessReviewApi.js :: get -> /api/django/accessreview/campaigns/<>  [AccessReviewCampaignSerializer]
    champs: created_at, date_debut, date_fin, id, items, nom, perimetre, perimetre_ref, statut, updated_at
    perimetre ∈ {all, module, role}
    statut ∈ {close, ouverte}
- frontend/src/api/auditApi.js :: getEntries -> /api/django/audit/entries  [AuditLogSerializer]
    champs: action, action_label, actor_username, detail, id, model, module, object_id, object_repr, timestamp, timestamp_local, utilisateur, via_portail
    action ∈ {accept, create, delete, email, export, login, login_failed, logout, notify, payment, pdf, refuse, security_alert, status, switch_company, update, whatsapp}
- frontend/src/api/automationApi.js :: createDelegation -> /api/django/automation/approval-delegations  [ApprovalDelegationSerializer]
    champs: date_creation, date_debut, date_fin, delegant, delegant_nom, id, suppleant, suppleant_nom
- frontend/src/api/automationApi.js :: deleteApprovalRequestType -> /api/django/automation/approval-request-types/<>  [ApprovalRequestTypeSerializer]
    champs: champs_config, champs_optionnels, champs_requis, date_creation, date_modification, description, enabled, id, min_approbations, nom, palier_approbateur, piece_jointe_obligatoire, sequence_approbateurs
    palier_approbateur ∈ {admin, responsable}
    sequence_approbateurs ∈ {parallele, sequentiel}
- frontend/src/api/automationApi.js :: deleteDelegation -> /api/django/automation/approval-delegations/<>  [ApprovalDelegationSerializer]
    champs: date_creation, date_debut, date_fin, delegant, delegant_nom, id, suppleant, suppleant_nom
- frontend/src/api/automationApi.js :: deleteRule -> /api/django/automation/rules/<>  [AutomationRuleSerializer]
    champs: action_config, action_type, action_type_display, approval_threshold, date_creation, date_modification, enabled, id, nom, ordre, requires_approval, trigger_config, trigger_type, trigger_type_display
    action_type ∈ {assign_record, create_activity, create_custom_record, create_sav_ticket, for_each, send_email, send_sms, send_whatsapp, server_action, set_field, wait}
    trigger_type ∈ {chantier_status, custom_record_saved, date_echeance_champ, demande_achat_approuvee, devis_accepted, dossier_echeance_depassee, facture_overdue, langue_changed, lead_stage_change, maintenance_due, projet_phase_change, projet_status_change, record_state_change, rfq_attribuee, stock_below_threshold, warranty_expiring, webhook_inbound}
- frontend/src/api/automationApi.js :: getApprovalRequestTypes -> /api/django/automation/approval-request-types  [ApprovalRequestTypeSerializer]
    champs: champs_config, champs_optionnels, champs_requis, date_creation, date_modification, description, enabled, id, min_approbations, nom, palier_approbateur, piece_jointe_obligatoire, sequence_approbateurs
    palier_approbateur ∈ {admin, responsable}
    sequence_approbateurs ∈ {parallele, sequentiel}
- frontend/src/api/automationApi.js :: getApprovals -> /api/django/automation/approvals  [AutomationApprovalSerializer]
    champs: context, date_creation, decided_at, decided_by, decided_by_nom, decision_note, description, id, requested_by, requested_by_nom, rule, rule_nom, status, status_display, target_id, target_model
    status ∈ {approved, pending, rejected}
- frontend/src/api/automationApi.js :: getDelegations -> /api/django/automation/approval-delegations  [ApprovalDelegationSerializer]
    champs: date_creation, date_debut, date_fin, delegant, delegant_nom, id, suppleant, suppleant_nom
- frontend/src/api/automationApi.js :: getRules -> /api/django/automation/rules  [AutomationRuleSerializer]
    champs: action_config, action_type, action_type_display, approval_threshold, date_creation, date_modification, enabled, id, nom, ordre, requires_approval, trigger_config, trigger_type, trigger_type_display
    action_type ∈ {assign_record, create_activity, create_custom_record, create_sav_ticket, for_each, send_email, send_sms, send_whatsapp, server_action, set_field, wait}
    trigger_type ∈ {chantier_status, custom_record_saved, date_echeance_champ, demande_achat_approuvee, devis_accepted, dossier_echeance_depassee, facture_overdue, langue_changed, lead_stage_change, maintenance_due, projet_phase_change, projet_status_change, record_state_change, rfq_attribuee, stock_below_threshold, warranty_expiring, webhook_inbound}
- frontend/src/api/automationApi.js :: getVersions -> /api/django/automation/rule-versions  [AutomationRuleVersionSerializer]
    champs: auteur_username, date_creation, id, rule, snapshot, version
- frontend/src/api/coreApi.js :: revoke -> /api/django/core/dashboards-partages/<>  [PartageDashboardSerializer]
    champs: actif, created_at, dashboard, expires_at, id, token, updated_at
- frontend/src/api/coreApi.js :: updateLayout -> /api/django/core/dashboards/<>  [DashboardSerializer]
    champs: created_at, description, id, layout, owner, partage, titre, updated_at
- frontend/src/api/crmApi.js :: createAppointment -> /api/django/crm/appointments  [AppointmentSerializer]
    champs: company, created_by, date_creation, date_modification, id, lead, lead_nom, notes, reminder_sent, replanifier, scheduled_at, statut, statut_display
    statut ∈ {annule, confirme, effectue, no_show, planifie}
- frontend/src/api/crmApi.js :: createClient -> /api/django/crm/clients  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: createConcurrentPerte -> /api/django/crm/concurrents-perte  [ConcurrentPerteSerializer]
    champs: company, concurrent_nom, concurrent_prix, date_modification, devise, id, lead, lead_nom, motif, notes, saisi_le, saisi_par, saisi_par_nom
- frontend/src/api/crmApi.js :: createDefi -> /api/django/crm/defis  [DefiSerializer]
    champs: actif, cible_equipe, company, created_at, id, metrique, metrique_display, nom, periode_debut, periode_fin, recompense
    metrique ∈ {ca_signe, nb_contacts, nb_devis, nb_leads, nb_rdv}
- frontend/src/api/crmApi.js :: createPointContact -> /api/django/crm/points-contact  [PointContactSerializer]
    champs: canal, canal_libelle, company, cout, date_contact, date_modification, detail, id, lead, lead_nom, ordre, saisi_le, saisi_par, saisi_par_nom, source
    canal ∈ {autre, google_ads, meta_ads, reference, site_web, telephone, walk_in, whatsapp_ctwa}
- frontend/src/api/crmApi.js :: createSavedView -> /api/django/crm/vues-enregistrees  [SavedViewSerializer]
    champs: created_at, id, name, page, payload, rank, user
- frontend/src/api/crmApi.js :: createSiteProfile -> /api/django/crm/site-profiles  [SiteProfileSerializer]
    champs: client, company, conso_mensuelle_kwh, date_creation, date_modification, ete_differente, facture_ete, facture_hiver, gps_lat, gps_lng, id, inclinaison_deg, ombrage, ombrage_notes, orientation, pompe_actuelle_cv, pompe_debit_m3h, pompe_hmt_m, raccordement, regularisation_8221, surface_toiture_m2, tranche_onee, type_installation, type_toiture
    ombrage ∈ {aucun, important, partiel}
    orientation ∈ {autre, est, ouest, sud, sud_est, sud_ouest}
    raccordement ∈ {aucun, inconnu, monophase, triphase}
    type_installation ∈ {agricole, commercial, industriel, residentiel}
    type_toiture ∈ {autre, bac_acier, fibrociment, terrasse_beton, tole_metal, tuiles}
- frontend/src/api/crmApi.js :: creerExperienceCadence -> /api/django/crm/experiences-cadence  [ExperienceCadenceSerializer]
    champs: changement, date, date_lecture, effet_attendu, id, metrique, resultat
- frontend/src/api/crmApi.js :: deleteAppointment -> /api/django/crm/appointments/<>  [AppointmentSerializer]
    champs: company, created_by, date_creation, date_modification, id, lead, lead_nom, notes, reminder_sent, replanifier, scheduled_at, statut, statut_display
    statut ∈ {annule, confirme, effectue, no_show, planifie}
- frontend/src/api/crmApi.js :: deleteClient -> /api/django/crm/clients/<>  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: deleteEquipe -> /api/django/crm/equipes/<>  [EquipeCommercialeSerializer]
    champs: actif, commercial_par_defaut, company, confirmation_responsable, date_creation, delai_attribution_minutes, departement, file_a_prendre, id, membres, nb_membres, nom, recoit_leads, responsable, responsable_nom
- frontend/src/api/crmApi.js :: deleteMessageTemplate -> /api/django/crm/message-templates/<>  [MessageTemplateSerializer]
    champs: archived, corps, date_creation, date_modification, id, langue, langue_display, nom
- frontend/src/api/crmApi.js :: deleteParrainage -> /api/django/crm/parrainages/<>  [ParrainageSerializer]
    champs: company, date_creation, filleul_client, filleul_display_nom, filleul_lead, filleul_nom, id, notes, parrain, parrain_nom, recompense, statut, statut_display
    statut ∈ {converti, en_attente, recompense_versee}
- frontend/src/api/crmApi.js :: deleteRegleAttribution -> /api/django/crm/regles-attribution/<>  [RegleAttributionSerializer]
    champs: actif, equipe, facture_max, facture_min, id, membre, membre_nom, ordre, sources, types_installation, villes
- frontend/src/api/crmApi.js :: deleteSavedView -> /api/django/crm/vues-enregistrees/<>  [SavedViewSerializer]
    champs: created_at, id, name, page, payload, rank, user
- frontend/src/api/crmApi.js :: getAppointments -> /api/django/crm/appointments  [AppointmentSerializer]
    champs: company, created_by, date_creation, date_modification, id, lead, lead_nom, notes, reminder_sent, replanifier, scheduled_at, statut, statut_display
    statut ∈ {annule, confirme, effectue, no_show, planifie}
- frontend/src/api/crmApi.js :: getClient -> /api/django/crm/clients/<>  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: getClients -> /api/django/crm/clients  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: getConcurrentsPerte -> /api/django/crm/concurrents-perte  [ConcurrentPerteSerializer]
    champs: company, concurrent_nom, concurrent_prix, date_modification, devise, id, lead, lead_nom, motif, notes, saisi_le, saisi_par, saisi_par_nom
- frontend/src/api/crmApi.js :: getDefis -> /api/django/crm/defis  [DefiSerializer]
    champs: actif, cible_equipe, company, created_at, id, metrique, metrique_display, nom, periode_debut, periode_fin, recompense
    metrique ∈ {ca_signe, nb_contacts, nb_devis, nb_leads, nb_rdv}
- frontend/src/api/crmApi.js :: getEquipes -> /api/django/crm/equipes  [EquipeCommercialeSerializer]
    champs: actif, commercial_par_defaut, company, confirmation_responsable, date_creation, delai_attribution_minutes, departement, file_a_prendre, id, membres, nb_membres, nom, recoit_leads, responsable, responsable_nom
- frontend/src/api/crmApi.js :: getExperiencesCadence -> /api/django/crm/experiences-cadence  [ExperienceCadenceSerializer]
    champs: changement, date, date_lecture, effet_attendu, id, metrique, resultat
- frontend/src/api/crmApi.js :: getMessageTemplate -> /api/django/crm/message-templates/<>  [MessageTemplateSerializer]
    champs: archived, corps, date_creation, date_modification, id, langue, langue_display, nom
- frontend/src/api/crmApi.js :: getMessageTemplates -> /api/django/crm/message-templates  [MessageTemplateSerializer]
    champs: archived, corps, date_creation, date_modification, id, langue, langue_display, nom
- frontend/src/api/crmApi.js :: getParrainages -> /api/django/crm/parrainages  [ParrainageSerializer]
    champs: company, date_creation, filleul_client, filleul_display_nom, filleul_lead, filleul_nom, id, notes, parrain, parrain_nom, recompense, statut, statut_display
    statut ∈ {converti, en_attente, recompense_versee}
- frontend/src/api/crmApi.js :: getPlansActivite -> /api/django/crm/plans-activite  [PlanActiviteSerializer]
    champs: actif, company, date_creation, etapes, id, nom
- frontend/src/api/crmApi.js :: getReglesAttribution -> /api/django/crm/regles-attribution  [RegleAttributionSerializer]
    champs: actif, equipe, facture_max, facture_min, id, membre, membre_nom, ordre, sources, types_installation, villes
- frontend/src/api/crmApi.js :: getSiteProfiles -> /api/django/crm/site-profiles  [SiteProfileSerializer]
    champs: client, company, conso_mensuelle_kwh, date_creation, date_modification, ete_differente, facture_ete, facture_hiver, gps_lat, gps_lng, id, inclinaison_deg, ombrage, ombrage_notes, orientation, pompe_actuelle_cv, pompe_debit_m3h, pompe_hmt_m, raccordement, regularisation_8221, surface_toiture_m2, tranche_onee, type_installation, type_toiture
    ombrage ∈ {aucun, important, partiel}
    orientation ∈ {autre, est, ouest, sud, sud_est, sud_ouest}
    raccordement ∈ {aucun, inconnu, monophase, triphase}
    type_installation ∈ {agricole, commercial, industriel, residentiel}
    type_toiture ∈ {autre, bac_acier, fibrociment, terrasse_beton, tole_metal, tuiles}
- frontend/src/api/crmApi.js :: getVisitesExternes -> /api/django/crm/visites-externes  [VisiteExterneSerializer]
    champs: appareil_id, contexte, created_at, duree_s, id, ip, langue, lead, lead_nom, point, point_display, terminee, token_suffixe, user_agent
    point ∈ {booking, proposition, questionnaire, tunnel_lead, visite_site}
- frontend/src/api/crmApi.js :: getWebsiteLeadPayloads -> /api/django/crm/website-lead-payloads  [WebsiteLeadPayloadSerializer]
    champs: company, error, id, lead, lead_nom, payload, processed, received_at, remote_addr, source, source_display
    source ∈ {meta_lead_ads, website}
- frontend/src/api/crmApi.js :: listSavedViews -> /api/django/crm/vues-enregistrees  [SavedViewSerializer]
    champs: created_at, id, name, page, payload, rank, user
- frontend/src/api/crmApi.js :: majExperienceCadence -> /api/django/crm/experiences-cadence/<>  [ExperienceCadenceSerializer]
    champs: changement, date, date_lecture, effet_attendu, id, metrique, resultat
- frontend/src/api/crmApi.js :: patchClient -> /api/django/crm/clients/<>  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: updateAppointment -> /api/django/crm/appointments/<>  [AppointmentSerializer]
    champs: company, created_by, date_creation, date_modification, id, lead, lead_nom, notes, reminder_sent, replanifier, scheduled_at, statut, statut_display
    statut ∈ {annule, confirme, effectue, no_show, planifie}
- frontend/src/api/crmApi.js :: updateClient -> /api/django/crm/clients/<>  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/api/crmApi.js :: updateSiteProfile -> /api/django/crm/site-profiles/<>  [SiteProfileSerializer]
    champs: client, company, conso_mensuelle_kwh, date_creation, date_modification, ete_differente, facture_ete, facture_hiver, gps_lat, gps_lng, id, inclinaison_deg, ombrage, ombrage_notes, orientation, pompe_actuelle_cv, pompe_debit_m3h, pompe_hmt_m, raccordement, regularisation_8221, surface_toiture_m2, tranche_onee, type_installation, type_toiture
    ombrage ∈ {aucun, important, partiel}
    orientation ∈ {autre, est, ouest, sud, sud_est, sud_ouest}
    raccordement ∈ {aucun, inconnu, monophase, triphase}
    type_installation ∈ {agricole, commercial, industriel, residentiel}
    type_toiture ∈ {autre, bac_acier, fibrociment, terrasse_beton, tole_metal, tuiles}
- frontend/src/api/customFieldsApi.js :: deleteDef -> /api/django/custom-fields/definitions/<>  [CustomFieldDefSerializer]
    champs: actif, code, conditions, formule, ia_prompt, id, libelle, module, obligatoire, options, ordre, relation_module, rollup_config, type, verrouille, visible_liste
    module ∈ {client, devis, document, employe, fournisseur, installation, lead, produit, ticket}
    relation_module ∈ {client, devis, document, employe, fournisseur, installation, lead, produit, ticket}
    type ∈ {boolean, choice, date, fichier, formula, ia, number, relation, rollup, text}
- frontend/src/api/customFieldsApi.js :: getDefs -> /api/django/custom-fields/definitions  [CustomFieldDefSerializer]
    champs: actif, code, conditions, formule, ia_prompt, id, libelle, module, obligatoire, options, ordre, relation_module, rollup_config, type, verrouille, visible_liste
    module ∈ {client, devis, document, employe, fournisseur, installation, lead, produit, ticket}
    relation_module ∈ {client, devis, document, employe, fournisseur, installation, lead, produit, ticket}
    type ∈ {boolean, choice, date, fichier, formula, ia, number, relation, rollup, text}
- frontend/src/api/demoApi.js :: setPresentationMode -> /api/django/companies/<>  [CompanySerializer]
    champs: actif, benchmarking_opt_in, date_creation, est_demo, id, mode_presentation_actif, nom, slug, tours_actifs
- frontend/src/api/gedApi.js :: createAcl -> /api/django/ged/acls  [AclGedSerializer]
    champs: client, client_nom, created_at, created_by, document, document_nom, folder, folder_nom, herite, id, niveau, role, role_nom, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: createAnnotation -> /api/django/ged/annotations  [AnnotationDocumentSerializer]
    champs: auteur, auteur_nom, contenu, created_at, id, page, type_annotation, version, x, y
- frontend/src/api/gedApi.js :: createCabinet -> /api/django/ged/cabinets  [CabinetSerializer]
    champs: created_at, description, dossiers_modifiables, id, nom, updated_at
- frontend/src/api/gedApi.js :: createChampSignature -> /api/django/ged/champs-signature  [ChampSignatureSerializer]
    champs: created_at, demande, hauteur, id, largeur, modele, page, requis, role, type_champ, type_champ_ref, type_champ_ref_detail, updated_at, valeur, x, y
- frontend/src/api/gedApi.js :: createCoffre -> /api/django/ged/coffres  [CoffreSerializer]
    champs: client, created_at, created_by, description, document_count, id, nom, proprietaire, proprietaire_nom, updated_at
- frontend/src/api/gedApi.js :: createDemandeDocument -> /api/django/ged/demandes-document  [DemandeDocumentSerializer]
    champs: created_at, created_by, derniere_relance_le, destinataire_email, destinataire_nom, document, echeance, exigence, folder, folder_nom, id, libelle, nombre_relances, relance_possible, statut, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: createDepotPublic -> /api/django/ged/depots-publics  [DepotPublicSerializer]
    champs: actif, created_at, created_by, created_by_nom, depots_effectues, expires_at, folder, folder_nom, id, is_accessible, is_expired, message, octets_deposes, quota_fichiers, quota_octets, token, updated_at
- frontend/src/api/gedApi.js :: createDossier -> /api/django/ged/dossiers  [FolderSerializer]
    champs: alias_email, cabinet, cabinet_nom, created_at, id, nom, parent, parent_nom, path, updated_at
- frontend/src/api/gedApi.js :: createExigence -> /api/django/ged/exigences-dossier  [ExigenceDossierSerializer]
    champs: cabinet, created_at, created_by, description, folder, folder_nom, id, libelle, obligatoire, updated_at
- frontend/src/api/gedApi.js :: createModeleDocument -> /api/django/ged/modeles-document  [ModeleDocumentSerializer]
    champs: actif, cabinet_cible, categorie, corps_html, created_at, created_by, created_by_nom, description, dossier_cible, id, nom, sections, updated_at
- frontend/src/api/gedApi.js :: createPartage -> /api/django/ged/partages  [PartageGedSerializer]
    champs: actif, autres_documents, created_at, created_by, created_by_nom, derniere_ouverture, document, document_nom, expires_at, has_password, id, is_accessible, is_expired, password, public_url, quota_exhausted, quota_max, telechargements, token, updated_at, watermark
- frontend/src/api/gedApi.js :: createPlanificationDocument -> /api/django/ged/planifications  [PlanificationDocumentSerializer]
    champs: assigne_a, assigne_a_nom, created_at, created_by, document, document_nom, echeance, faite, id, libelle, notifiee
- frontend/src/api/gedApi.js :: createPolitiqueRetention -> /api/django/ged/politiques-retention  [PolitiqueRetentionSerializer]
    champs: actif, action_echeance, cabinet, cabinet_nom, created_at, created_by, created_by_nom, description, duree_conservation_jours, folder, folder_nom, id, is_destructive, nom, scope, type_document, updated_at
- frontend/src/api/gedApi.js :: createRegleAclMetadonnee -> /api/django/ged/regles-acl-metadonnee  [RegleAclMetadonneeSerializer]
    champs: actif, condition_group, created_at, created_by, id, niveau, nom, priorite, role, role_nom, updated_at
- frontend/src/api/gedApi.js :: createRegleDossier -> /api/django/ged/regles-dossier  [RegleDossierSerializer]
    champs: actif, actions, condition_group, created_at, created_by, folder, folder_nom, id, nom, ordre, updated_at
- frontend/src/api/gedApi.js :: createRoutageDocumentaire -> /api/django/ged/routages-documentaires  [RoutageDocumentaireSerializer]
    champs: actif, cabinet_cible, cabinet_cible_nom, created_at, created_by, dossier_cible, id, source, tags_defaut, updated_at
- frontend/src/api/gedApi.js :: createTag -> /api/django/ged/tags  [DocumentTagSerializer]
    champs: chemin, couleur, created_at, description, document_count, id, nom, parent, parent_nom, slug, updated_at
- frontend/src/api/gedApi.js :: createTagAssignment -> /api/django/ged/tag-assignments  [DocumentTagAssignmentSerializer]
    champs: created_at, created_by, document, document_nom, id, tag, tag_nom
- frontend/src/api/gedApi.js :: createTamponSociete -> /api/django/ged/tampons-societe  [TamponSocieteSerializer]
    champs: created_at, id, libelle
- frontend/src/api/gedApi.js :: createVue -> /api/django/ged/vues  [VueGedEnregistreeSerializer]
    champs: created_at, criteres, est_a_moi, id, nom, partagee, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: deleteAcl -> /api/django/ged/acls/<>  [AclGedSerializer]
    champs: client, client_nom, created_at, created_by, document, document_nom, folder, folder_nom, herite, id, niveau, role, role_nom, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: deleteChampSignature -> /api/django/ged/champs-signature/<>  [ChampSignatureSerializer]
    champs: created_at, demande, hauteur, id, largeur, modele, page, requis, role, type_champ, type_champ_ref, type_champ_ref_detail, updated_at, valeur, x, y
- frontend/src/api/gedApi.js :: deleteCoffre -> /api/django/ged/coffres/<>  [CoffreSerializer]
    champs: client, created_at, created_by, description, document_count, id, nom, proprietaire, proprietaire_nom, updated_at
- frontend/src/api/gedApi.js :: deleteExigence -> /api/django/ged/exigences-dossier/<>  [ExigenceDossierSerializer]
    champs: cabinet, created_at, created_by, description, folder, folder_nom, id, libelle, obligatoire, updated_at
- frontend/src/api/gedApi.js :: deletePlanificationDocument -> /api/django/ged/planifications/<>  [PlanificationDocumentSerializer]
    champs: assigne_a, assigne_a_nom, created_at, created_by, document, document_nom, echeance, faite, id, libelle, notifiee
- frontend/src/api/gedApi.js :: deletePolitiqueRetention -> /api/django/ged/politiques-retention/<>  [PolitiqueRetentionSerializer]
    champs: actif, action_echeance, cabinet, cabinet_nom, created_at, created_by, created_by_nom, description, duree_conservation_jours, folder, folder_nom, id, is_destructive, nom, scope, type_document, updated_at
- frontend/src/api/gedApi.js :: deleteRegleAclMetadonnee -> /api/django/ged/regles-acl-metadonnee/<>  [RegleAclMetadonneeSerializer]
    champs: actif, condition_group, created_at, created_by, id, niveau, nom, priorite, role, role_nom, updated_at
- frontend/src/api/gedApi.js :: deleteRegleDossier -> /api/django/ged/regles-dossier/<>  [RegleDossierSerializer]
    champs: actif, actions, condition_group, created_at, created_by, folder, folder_nom, id, nom, ordre, updated_at
- frontend/src/api/gedApi.js :: deleteRoutageDocumentaire -> /api/django/ged/routages-documentaires/<>  [RoutageDocumentaireSerializer]
    champs: actif, cabinet_cible, cabinet_cible_nom, created_at, created_by, dossier_cible, id, source, tags_defaut, updated_at
- frontend/src/api/gedApi.js :: deleteTag -> /api/django/ged/tags/<>  [DocumentTagSerializer]
    champs: chemin, couleur, created_at, description, document_count, id, nom, parent, parent_nom, slug, updated_at
- frontend/src/api/gedApi.js :: deleteTagAssignment -> /api/django/ged/tag-assignments/<>  [DocumentTagAssignmentSerializer]
    champs: created_at, created_by, document, document_nom, id, tag, tag_nom
- frontend/src/api/gedApi.js :: deleteTamponSociete -> /api/django/ged/tampons-societe/<>  [TamponSocieteSerializer]
    champs: created_at, id, libelle
- frontend/src/api/gedApi.js :: deleteVue -> /api/django/ged/vues/<>  [VueGedEnregistreeSerializer]
    champs: created_at, criteres, est_a_moi, id, nom, partagee, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: getAcls -> /api/django/ged/acls  [AclGedSerializer]
    champs: client, client_nom, created_at, created_by, document, document_nom, folder, folder_nom, herite, id, niveau, role, role_nom, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: getCabinets -> /api/django/ged/cabinets  [CabinetSerializer]
    champs: created_at, description, dossiers_modifiables, id, nom, updated_at
- frontend/src/api/gedApi.js :: getChampsSignature -> /api/django/ged/champs-signature  [ChampSignatureSerializer]
    champs: created_at, demande, hauteur, id, largeur, modele, page, requis, role, type_champ, type_champ_ref, type_champ_ref_detail, updated_at, valeur, x, y
- frontend/src/api/gedApi.js :: getCoffres -> /api/django/ged/coffres  [CoffreSerializer]
    champs: client, created_at, created_by, description, document_count, id, nom, proprietaire, proprietaire_nom, updated_at
- frontend/src/api/gedApi.js :: getDemandesApprobation -> /api/django/ged/demandes-approbation  [DemandeApprobationSerializer]
    champs: approbateur, approbateur_nom, commentaire, created_at, decision_le, demandeur, demandeur_nom, document, document_nom, document_statut, id, is_pending, peut_decider, statut, statut_display, updated_at, version
- frontend/src/api/gedApi.js :: getDemandesDocument -> /api/django/ged/demandes-document  [DemandeDocumentSerializer]
    champs: created_at, created_by, derniere_relance_le, destinataire_email, destinataire_nom, document, echeance, exigence, folder, folder_nom, id, libelle, nombre_relances, relance_possible, statut, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: getDepotsPublics -> /api/django/ged/depots-publics  [DepotPublicSerializer]
    champs: actif, created_at, created_by, created_by_nom, depots_effectues, expires_at, folder, folder_nom, id, is_accessible, is_expired, message, octets_deposes, quota_fichiers, quota_octets, token, updated_at
- frontend/src/api/gedApi.js :: getDocument -> /api/django/ged/documents/<>  [DocumentSerializer]
    champs: client_nom, coffre, contact_id, contact_label, created_at, created_by, created_by_nom, custom_data, derniere_mime, derniere_version, description, est_dans_corbeille, est_document_lien, est_verrouille_avertissement, favori, folder, folder_nom, id, is_locked, locked_at, locked_by, locked_by_nom, nom, proprietaire, proprietaire_nom, reference, statut, statut_display, supprime_le, supprime_par, supprime_par_nom, tags, transitions_autorisees, updated_at, url_externe, verrou_avertissement_le, verrou_avertissement_motif, verrou_avertissement_par, verrou_avertissement_par_nom, version_count, watermark_diffusion
- frontend/src/api/gedApi.js :: getDocuments -> /api/django/ged/documents  [DocumentSerializer]
    champs: client_nom, coffre, contact_id, contact_label, created_at, created_by, created_by_nom, custom_data, derniere_mime, derniere_version, description, est_dans_corbeille, est_document_lien, est_verrouille_avertissement, favori, folder, folder_nom, id, is_locked, locked_at, locked_by, locked_by_nom, nom, proprietaire, proprietaire_nom, reference, statut, statut_display, supprime_le, supprime_par, supprime_par_nom, tags, transitions_autorisees, updated_at, url_externe, verrou_avertissement_le, verrou_avertissement_motif, verrou_avertissement_par, verrou_avertissement_par_nom, version_count, watermark_diffusion
- frontend/src/api/gedApi.js :: getDocumentsList -> /api/django/ged/documents  [DocumentSerializer]
    champs: client_nom, coffre, contact_id, contact_label, created_at, created_by, created_by_nom, custom_data, derniere_mime, derniere_version, description, est_dans_corbeille, est_document_lien, est_verrouille_avertissement, favori, folder, folder_nom, id, is_locked, locked_at, locked_by, locked_by_nom, nom, proprietaire, proprietaire_nom, reference, statut, statut_display, supprime_le, supprime_par, supprime_par_nom, tags, transitions_autorisees, updated_at, url_externe, verrou_avertissement_le, verrou_avertissement_motif, verrou_avertissement_par, verrou_avertissement_par_nom, version_count, watermark_diffusion
- frontend/src/api/gedApi.js :: getDossier -> /api/django/ged/dossiers/<>  [FolderSerializer]
    champs: alias_email, cabinet, cabinet_nom, created_at, id, nom, parent, parent_nom, path, updated_at
- frontend/src/api/gedApi.js :: getDossiers -> /api/django/ged/dossiers  [FolderSerializer]
    champs: alias_email, cabinet, cabinet_nom, created_at, id, nom, parent, parent_nom, path, updated_at
- frontend/src/api/gedApi.js :: getExigences -> /api/django/ged/exigences-dossier  [ExigenceDossierSerializer]
    champs: cabinet, created_at, created_by, description, folder, folder_nom, id, libelle, obligatoire, updated_at
- frontend/src/api/gedApi.js :: getJournalAcces -> /api/django/ged/journal-acces  [JournalAccesSerializer]
    champs: adresse_ip, created_at, document, document_nom, id, type_acces, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: getLotsEnvoi -> /api/django/ged/lots-envoi  [LotEnvoiSerializer]
    champs: created_at, created_by, id, libelle, modele, modele_nom, nb_envoyes, nb_erreurs, nb_refuses, nb_signes, nb_vus, resultats, total, updated_at
- frontend/src/api/gedApi.js :: getModelesDocument -> /api/django/ged/modeles-document  [ModeleDocumentSerializer]
    champs: actif, cabinet_cible, categorie, corps_html, created_at, created_by, created_by_nom, description, dossier_cible, id, nom, sections, updated_at
- frontend/src/api/gedApi.js :: getPartages -> /api/django/ged/partages  [PartageGedSerializer]
    champs: actif, autres_documents, created_at, created_by, created_by_nom, derniere_ouverture, document, document_nom, expires_at, has_password, id, is_accessible, is_expired, password, public_url, quota_exhausted, quota_max, telechargements, token, updated_at, watermark
- frontend/src/api/gedApi.js :: getPlanificationsDocument -> /api/django/ged/planifications  [PlanificationDocumentSerializer]
    champs: assigne_a, assigne_a_nom, created_at, created_by, document, document_nom, echeance, faite, id, libelle, notifiee
- frontend/src/api/gedApi.js :: getPolitiquesRetention -> /api/django/ged/politiques-retention  [PolitiqueRetentionSerializer]
    champs: actif, action_echeance, cabinet, cabinet_nom, created_at, created_by, created_by_nom, description, duree_conservation_jours, folder, folder_nom, id, is_destructive, nom, scope, type_document, updated_at
- frontend/src/api/gedApi.js :: getQuotaStockage -> /api/django/ged/quotas-stockage  [QuotaStockageSerializer]
    champs: created_at, depasse, id, quota_octets, updated_at, utilise_octets
- frontend/src/api/gedApi.js :: getReglesAclMetadonnee -> /api/django/ged/regles-acl-metadonnee  [RegleAclMetadonneeSerializer]
    champs: actif, condition_group, created_at, created_by, id, niveau, nom, priorite, role, role_nom, updated_at
- frontend/src/api/gedApi.js :: getReglesDossier -> /api/django/ged/regles-dossier  [RegleDossierSerializer]
    champs: actif, actions, condition_group, created_at, created_by, folder, folder_nom, id, nom, ordre, updated_at
- frontend/src/api/gedApi.js :: getRolesSignataire -> /api/django/ged/roles-signataire  [RoleSignataireSerializer]
    champs: auth_extra, couleur, created_at, created_by, id, nom, peut_changer_signataire, updated_at
- frontend/src/api/gedApi.js :: getRoutagesDocumentaires -> /api/django/ged/routages-documentaires  [RoutageDocumentaireSerializer]
    champs: actif, cabinet_cible, cabinet_cible_nom, created_at, created_by, dossier_cible, id, source, tags_defaut, updated_at
- frontend/src/api/gedApi.js :: getSignatairesDemande -> /api/django/ged/signataires-demande  [SignataireDemandeSerializer]
    champs: adresse_ip, consentement_explicite, created_at, date_action, demande, derniere_relance_le, email, email_envoye, hash_contenu, id, lien_signature, motif_refus, nb_relances, nom, notifie_le, ordre, role, role_auth_extra, role_couleur, role_signataire, role_signataire_nom, signature_texte, signature_tracee, statut, telephone, updated_at, user_agent
- frontend/src/api/gedApi.js :: getTagAssignments -> /api/django/ged/tag-assignments  [DocumentTagAssignmentSerializer]
    champs: created_at, created_by, document, document_nom, id, tag, tag_nom
- frontend/src/api/gedApi.js :: getTags -> /api/django/ged/tags  [DocumentTagSerializer]
    champs: chemin, couleur, created_at, description, document_count, id, nom, parent, parent_nom, slug, updated_at
- frontend/src/api/gedApi.js :: getTamponsSociete -> /api/django/ged/tampons-societe  [TamponSocieteSerializer]
    champs: created_at, id, libelle
- frontend/src/api/gedApi.js :: getTypesChampSignature -> /api/django/ged/types-champ-signature  [TypeChampSignatureSerializer]
    champs: actif, astuce, auto_remplir, code, created_at, created_by, hauteur_defaut, id, largeur_defaut, lecture_seule, libelle, mode_saisie, options, placeholder, updated_at
- frontend/src/api/gedApi.js :: getValidationsOcr -> /api/django/ged/validations-ocr  [ValidationOcrDocumentSerializer]
    champs: champs_extraits, created_at, document, document_nom, id, score_confiance, updated_at, valide, valide_le, valide_par, valide_par_nom
- frontend/src/api/gedApi.js :: getVues -> /api/django/ged/vues  [VueGedEnregistreeSerializer]
    champs: created_at, criteres, est_a_moi, id, nom, partagee, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: renameDossier -> /api/django/ged/dossiers/<>  [FolderSerializer]
    champs: alias_email, cabinet, cabinet_nom, created_at, id, nom, parent, parent_nom, path, updated_at
- frontend/src/api/gedApi.js :: setQuotaStockage -> /api/django/ged/quotas-stockage  [QuotaStockageSerializer]
    champs: created_at, depasse, id, quota_octets, updated_at, utilise_octets
- frontend/src/api/gedApi.js :: updateAcl -> /api/django/ged/acls/<>  [AclGedSerializer]
    champs: client, client_nom, created_at, created_by, document, document_nom, folder, folder_nom, herite, id, niveau, role, role_nom, updated_at, utilisateur, utilisateur_nom
- frontend/src/api/gedApi.js :: updateDepotPublic -> /api/django/ged/depots-publics/<>  [DepotPublicSerializer]
    champs: actif, created_at, created_by, created_by_nom, depots_effectues, expires_at, folder, folder_nom, id, is_accessible, is_expired, message, octets_deposes, quota_fichiers, quota_octets, token, updated_at
- frontend/src/api/gedApi.js :: updateDocument -> /api/django/ged/documents/<>  [DocumentSerializer]
    champs: client_nom, coffre, contact_id, contact_label, created_at, created_by, created_by_nom, custom_data, derniere_mime, derniere_version, description, est_dans_corbeille, est_document_lien, est_verrouille_avertissement, favori, folder, folder_nom, id, is_locked, locked_at, locked_by, locked_by_nom, nom, proprietaire, proprietaire_nom, reference, statut, statut_display, supprime_le, supprime_par, supprime_par_nom, tags, transitions_autorisees, updated_at, url_externe, verrou_avertissement_le, verrou_avertissement_motif, verrou_avertissement_par, verrou_avertissement_par_nom, version_count, watermark_diffusion
- frontend/src/api/gedApi.js :: updateDossier -> /api/django/ged/dossiers/<>  [FolderSerializer]
    champs: alias_email, cabinet, cabinet_nom, created_at, id, nom, parent, parent_nom, path, updated_at
- frontend/src/api/gedApi.js :: updatePartage -> /api/django/ged/partages/<>  [PartageGedSerializer]
    champs: actif, autres_documents, created_at, created_by, created_by_nom, derniere_ouverture, document, document_nom, expires_at, has_password, id, is_accessible, is_expired, password, public_url, quota_exhausted, quota_max, telechargements, token, updated_at, watermark
- frontend/src/api/gedApi.js :: updatePlanificationDocument -> /api/django/ged/planifications/<>  [PlanificationDocumentSerializer]
    champs: assigne_a, assigne_a_nom, created_at, created_by, document, document_nom, echeance, faite, id, libelle, notifiee
- frontend/src/api/gedApi.js :: updatePolitiqueRetention -> /api/django/ged/politiques-retention/<>  [PolitiqueRetentionSerializer]
    champs: actif, action_echeance, cabinet, cabinet_nom, created_at, created_by, created_by_nom, description, duree_conservation_jours, folder, folder_nom, id, is_destructive, nom, scope, type_document, updated_at
- frontend/src/api/gedApi.js :: updateRegleAclMetadonnee -> /api/django/ged/regles-acl-metadonnee/<>  [RegleAclMetadonneeSerializer]
    champs: actif, condition_group, created_at, created_by, id, niveau, nom, priorite, role, role_nom, updated_at
- frontend/src/api/gedApi.js :: updateRegleDossier -> /api/django/ged/regles-dossier/<>  [RegleDossierSerializer]
    champs: actif, actions, condition_group, created_at, created_by, folder, folder_nom, id, nom, ordre, updated_at
- frontend/src/api/gedApi.js :: updateRoutageDocumentaire -> /api/django/ged/routages-documentaires/<>  [RoutageDocumentaireSerializer]
    champs: actif, cabinet_cible, cabinet_cible_nom, created_at, created_by, dossier_cible, id, source, tags_defaut, updated_at
- frontend/src/api/gedApi.js :: updateTag -> /api/django/ged/tags/<>  [DocumentTagSerializer]
    champs: chemin, couleur, created_at, description, document_count, id, nom, parent, parent_nom, slug, updated_at
- frontend/src/api/identityApi.js :: forget -> /api/django/identity/trusted-devices/<>  [TrustedDeviceSerializer]
    champs: appareil, approuve_le, expire_le, id, is_active, label, revoque_le
- frontend/src/api/installationsApi.js :: createBinAffectation -> /api/django/installations/bin-affectations  [BinAffectationSerializer]
    champs: bin, date_creation, date_modification, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: createBinLocation -> /api/django/installations/bin-locations  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/api/installationsApi.js :: createColis -> /api/django/installations/colis  [ColisSerializer]
    champs: controle_par, created_by, date_controle, date_creation, date_modification, id, installation, lignes, note, poids_kg, reference, statut, statut_display
    statut ∈ {controle, expedie, preparation}
- frontend/src/api/installationsApi.js :: createColisLigne -> /api/django/installations/colis-lignes  [ColisLigneSerializer]
    champs: colis, controle_ok, designation, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: createControleQualiteModele -> /api/django/installations/controle-qualite-modeles  [ControleQualiteModeleSerializer]
    champs: active, date_creation, date_modification, id, items, kit
- frontend/src/api/installationsApi.js :: createDemandeAchat -> /api/django/installations/demandes-achat  [DemandeAchatSerializer]
    champs: a_revoir_v2, approuvee_par, archivee, bon_commande, chantier, created_by, date_archivage, date_besoin, date_creation, date_decision, date_modification, diff_v2, epinglee, fournisseur_suggere, id, lignes, montant_estime, motif_refus, note, objet, priorite, priorite_display, programme, reference, statut, statut_display
    priorite ∈ {basse, haute, normale, urgente}
- frontend/src/api/installationsApi.js :: createDemandeAchatLigne -> /api/django/installations/demandes-achat-lignes  [DemandeAchatLigneSerializer]
    champs: demande, designation, id, prix_estime, produit, produit_nom, quantite, total_estime
- frontend/src/api/installationsApi.js :: createDemandeTransfert -> /api/django/installations/demandes-transfert  [DemandeTransfertSerializer]
    champs: approuve_par, created_by, date_approbation, date_creation, date_execution, date_modification, destination, destination_nom, id, motif, motif_refus, produit, produit_nom, quantite, reference, source, source_nom, statut, statut_display
    statut ∈ {approuve, demande, execute, refuse}
- frontend/src/api/installationsApi.js :: createDossierImport -> /api/django/installations/dossiers-import  [DossierImportSerializer]
    champs: bon_commande, created_by, date_arrivee_port, date_creation, date_dedouanement, date_depart, date_modification, designation, fournisseur, fournisseur_nom, id, incoterm, incoterm_display, note, numero_bl, numero_conteneur, port_arrivee, reference, statut_douane, statut_douane_display
    incoterm ∈ {cfr, cif, dap, ddp, exw, fob}
    statut_douane ∈ {arrive_port, commande, dedouane, en_douane, expedie, livre}
- frontend/src/api/installationsApi.js :: createEtapeAssemblageKit -> /api/django/installations/etapes-assemblage  [EtapeAssemblageSerializer]
    champs: duree_attendue_min, id, instructions, kit, libelle, ordre, piece_jointe
- frontend/src/api/installationsApi.js :: createFraisImport -> /api/django/installations/frais-import  [FraisImportSerializer]
    champs: categorie, categorie_display, created_by, date_creation, date_frais, dossier, id, libelle, montant
    categorie ∈ {assurance, autre, douane, fret, manutention, transit, tva_import}
- frontend/src/api/installationsApi.js :: createGpsConsentement -> /api/django/installations/gps-consentements  [GpsConsentRecordSerializer]
    champs: accepte_le, consent_recorded_at, consent_ref, id, is_acknowledged, is_active, notice_version, recepisse_cndp, recorded_by, revoked_at, revoked_reason, statut, technicien, technicien_nom
- frontend/src/api/installationsApi.js :: createKit -> /api/django/installations/kits  [KitSerializer]
    champs: active, composants, created_by, date_creation, date_modification, id, nom, note, produit_compose, produit_compose_nom, reference_interne
- frontend/src/api/installationsApi.js :: createKitComposant -> /api/django/installations/kit-composants  [KitComposantSerializer]
    champs: designation, id, kit, produit, produit_nom, quantite, taux_perte_pct
- frontend/src/api/installationsApi.js :: createLandedCostLigne -> /api/django/installations/landed-cost-lignes  [LandedCostLigneSerializer]
    champs: cout_fob_unitaire, date_creation, designation, dossier, id, produit, produit_nom, quantite, valeur_fob
- frontend/src/api/installationsApi.js :: createLigneAssemblage -> /api/django/installations/ordre-assemblage-lignes  [OrdreAssemblageLigneSerializer]
    champs: designation, id, ordre, origine, produit, produit_nom, quantite
    origine ∈ {ajout, kit}
- frontend/src/api/installationsApi.js :: createLivraison -> /api/django/installations/livraisons  [LivraisonSerializer]
    champs: adresse_site, cout_transport, created_by, date_creation, date_modification, date_prevue, depot, depot_nom, id, installation, installation_reference, lignes, mode_acheminement, mode_acheminement_display, note, numero_suivi, reference, statut, statut_display, stock_mouvemente, transporteur, transporteur_nom, transporteur_obj_nom
    mode_acheminement ∈ {depot, direct_site}
    statut ∈ {annulee, en_transit, livree, planifiee}
- frontend/src/api/installationsApi.js :: createLivraisonLigne -> /api/django/installations/livraison-lignes  [LivraisonLigneSerializer]
    champs: designation, id, livraison, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: createOrdreAssemblage -> /api/django/installations/ordres-assemblage  [OrdreAssemblageSerializer]
    champs: chantier, cout_prevu, created_by, date_creation, date_modification, date_prevue, date_terminaison, devis, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, motif_annulation, note, ordre_sous_traitance, quantite, quantite_produite, reference, responsable, responsable_nom, revision_kit_numero, sous_traitant, statut, statut_display, stock_mouvemente, temps_prevu_min, temps_reel_min
    statut ∈ {annule, en_cours, planifie, termine}
- frontend/src/api/installationsApi.js :: createOrdreDemontage -> /api/django/installations/ordres-demontage  [OrdreDemontageSerializer]
    champs: created_by, date_creation, date_modification, date_terminaison, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, note, quantite, reference, statut, statut_display, stock_mouvemente
    statut ∈ {planifie, termine}
- frontend/src/api/installationsApi.js :: createPickList -> /api/django/installations/pick-lists  [PickListSerializer]
    champs: created_by, date_creation, date_modification, id, installation, lignes, note, reference, statut, statut_display
    statut ∈ {emis, en_cours, termine}
- frontend/src/api/installationsApi.js :: createPreuveLivraison -> /api/django/installations/preuves-livraison  [PreuveLivraisonSerializer]
    champs: created_by, date_creation, date_modification, gps_lat, gps_lng, horodatage, id, livraison, note, photo, signataire_nom, signature_data
- frontend/src/api/installationsApi.js :: createPutAway -> /api/django/installations/putaways  [PutAwaySerializer]
    champs: bin_effectif, bin_effectif_code, bin_suggere, bin_suggere_code, created_by, date_creation, date_modification, date_rangement, emplacement, id, note, produit, produit_nom, quantite, range_par, reference_reception, statut, statut_display
    statut ∈ {a_ranger, range}
- frontend/src/api/installationsApi.js :: createTransporteur -> /api/django/installations/transporteurs  [TransporteurSerializer]
    champs: active, contact, created_by, date_creation, date_modification, id, nom, note, tarif_base, telephone, type_transporteur, type_transporteur_display
    type_transporteur ∈ {interne, tiers}
- frontend/src/api/installationsApi.js :: deleteBinAffectation -> /api/django/installations/bin-affectations/<>  [BinAffectationSerializer]
    champs: bin, date_creation, date_modification, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: deleteBinLocation -> /api/django/installations/bin-locations/<>  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/api/installationsApi.js :: deleteColisLigne -> /api/django/installations/colis-lignes/<>  [ColisLigneSerializer]
    champs: colis, controle_ok, designation, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: deleteDemandeAchat -> /api/django/installations/demandes-achat/<>  [DemandeAchatSerializer]
    champs: a_revoir_v2, approuvee_par, archivee, bon_commande, chantier, created_by, date_archivage, date_besoin, date_creation, date_decision, date_modification, diff_v2, epinglee, fournisseur_suggere, id, lignes, montant_estime, motif_refus, note, objet, priorite, priorite_display, programme, reference, statut, statut_display
    priorite ∈ {basse, haute, normale, urgente}
- frontend/src/api/installationsApi.js :: deleteDemandeAchatLigne -> /api/django/installations/demandes-achat-lignes/<>  [DemandeAchatLigneSerializer]
    champs: demande, designation, id, prix_estime, produit, produit_nom, quantite, total_estime
- frontend/src/api/installationsApi.js :: deleteEquipeTerrain -> /api/django/installations/equipes/<>  [EquipeSerializer]
    champs: actif, chef, chef_nom, created_by, date_creation, date_modification, departement, description, id, membres, membres_noms, nb_membres, nom
- frontend/src/api/installationsApi.js :: deleteEtapeAssemblageKit -> /api/django/installations/etapes-assemblage/<>  [EtapeAssemblageSerializer]
    champs: duree_attendue_min, id, instructions, kit, libelle, ordre, piece_jointe
- frontend/src/api/installationsApi.js :: deleteFicheChamp -> /api/django/installations/fiche-intervention-champs/<>  [FicheInterventionChampSerializer]
    champs: cle, id, libelle, obligatoire, ordre, template, type_champ, unite
    type_champ ∈ {case, mesure, nombre, texte}
- frontend/src/api/installationsApi.js :: deleteFicheTemplate -> /api/django/installations/fiche-intervention-templates/<>  [FicheInterventionTemplateSerializer]
    champs: actif, champs, id, nom, protege, type_intervention
- frontend/src/api/installationsApi.js :: deleteFraisImport -> /api/django/installations/frais-import/<>  [FraisImportSerializer]
    champs: categorie, categorie_display, created_by, date_creation, date_frais, dossier, id, libelle, montant
    categorie ∈ {assurance, autre, douane, fret, manutention, transit, tva_import}
- frontend/src/api/installationsApi.js :: deleteKitComposant -> /api/django/installations/kit-composants/<>  [KitComposantSerializer]
    champs: designation, id, kit, produit, produit_nom, quantite, taux_perte_pct
- frontend/src/api/installationsApi.js :: deleteLandedCostLigne -> /api/django/installations/landed-cost-lignes/<>  [LandedCostLigneSerializer]
    champs: cout_fob_unitaire, date_creation, designation, dossier, id, produit, produit_nom, quantite, valeur_fob
- frontend/src/api/installationsApi.js :: deleteLigneAssemblage -> /api/django/installations/ordre-assemblage-lignes/<>  [OrdreAssemblageLigneSerializer]
    champs: designation, id, ordre, origine, produit, produit_nom, quantite
    origine ∈ {ajout, kit}
- frontend/src/api/installationsApi.js :: deleteLivraison -> /api/django/installations/livraisons/<>  [LivraisonSerializer]
    champs: adresse_site, cout_transport, created_by, date_creation, date_modification, date_prevue, depot, depot_nom, id, installation, installation_reference, lignes, mode_acheminement, mode_acheminement_display, note, numero_suivi, reference, statut, statut_display, stock_mouvemente, transporteur, transporteur_nom, transporteur_obj_nom
    mode_acheminement ∈ {depot, direct_site}
    statut ∈ {annulee, en_transit, livree, planifiee}
- frontend/src/api/installationsApi.js :: deleteLivraisonLigne -> /api/django/installations/livraison-lignes/<>  [LivraisonLigneSerializer]
    champs: designation, id, livraison, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: deleteOrdreAssemblage -> /api/django/installations/ordres-assemblage/<>  [OrdreAssemblageSerializer]
    champs: chantier, cout_prevu, created_by, date_creation, date_modification, date_prevue, date_terminaison, devis, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, motif_annulation, note, ordre_sous_traitance, quantite, quantite_produite, reference, responsable, responsable_nom, revision_kit_numero, sous_traitant, statut, statut_display, stock_mouvemente, temps_prevu_min, temps_reel_min
    statut ∈ {annule, en_cours, planifie, termine}
- frontend/src/api/installationsApi.js :: deleteOrdreDemontage -> /api/django/installations/ordres-demontage/<>  [OrdreDemontageSerializer]
    champs: created_by, date_creation, date_modification, date_terminaison, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, note, quantite, reference, statut, statut_display, stock_mouvemente
    statut ∈ {planifie, termine}
- frontend/src/api/installationsApi.js :: deleteRegleApprobationAchat -> /api/django/installations/regles-approbation-achat/<>  [RegleApprobationAchatSerializer]
    champs: actif, autorise_depassement_budget, chantier, date_creation, id, libelle, montant_max, montant_min, niveau_approbation, niveau_approbation_display, nombre_approbateurs, priorite, programme
    niveau_approbation ∈ {administrateur, direction, responsable}
- frontend/src/api/installationsApi.js :: deleteStageChantier -> /api/django/installations/etapes-chantier/<>  [StageModeleSerializer]
    champs: actif, bloquant, checklist_pct_min, cle, exige_checklist, exige_dossier, exige_hse, exige_materiel, exige_pack, exige_photos, exige_series, exige_tests, id, libelle, ordre, photos_min, protege, statut_legacy, statut_legacy_display
- frontend/src/api/installationsApi.js :: deleteTransporteur -> /api/django/installations/transporteurs/<>  [TransporteurSerializer]
    champs: active, contact, created_by, date_creation, date_modification, id, nom, note, tarif_base, telephone, type_transporteur, type_transporteur_display
    type_transporteur ∈ {interne, tiers}
- frontend/src/api/installationsApi.js :: getAppelsCommande -> /api/django/installations/appels-commande  [AppelCommandeSerializer]
    champs: chantier, created_by, date_appel, date_creation, id, ligne, montant, note, quantite
- frontend/src/api/installationsApi.js :: getApprobationsBcf -> /api/django/installations/approbations-bcf  [ApprobationBCFSerializer]
    champs: approuve_par, bcf, date_approbation, id, montant_approuve, note, palier, palier_display
- frontend/src/api/installationsApi.js :: getBinAffectations -> /api/django/installations/bin-affectations  [BinAffectationSerializer]
    champs: bin, date_creation, date_modification, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: getBinLocation -> /api/django/installations/bin-locations/<>  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/api/installationsApi.js :: getBinLocations -> /api/django/installations/bin-locations  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/api/installationsApi.js :: getColis -> /api/django/installations/colis/<>  [ColisSerializer]
    champs: controle_par, created_by, date_controle, date_creation, date_modification, id, installation, lignes, note, poids_kg, reference, statut, statut_display
    statut ∈ {controle, expedie, preparation}
- frontend/src/api/installationsApi.js :: getColisLignes -> /api/django/installations/colis-lignes  [ColisLigneSerializer]
    champs: colis, controle_ok, designation, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: getColisList -> /api/django/installations/colis  [ColisSerializer]
    champs: controle_par, created_by, date_controle, date_creation, date_modification, id, installation, lignes, note, poids_kg, reference, statut, statut_display
    statut ∈ {controle, expedie, preparation}
- frontend/src/api/installationsApi.js :: getCommandesCadre -> /api/django/installations/commandes-cadre  [CommandeCadreSerializer]
    champs: created_by, date_creation, date_debut, date_fin, date_modification, fournisseur, fournisseur_nom, id, intitule, lignes, note, reference, statut, statut_display
    statut ∈ {actif, brouillon, clos}
- frontend/src/api/installationsApi.js :: getContratsPrixFournisseur -> /api/django/installations/contrats-prix-fournisseur  [ContratPrixFournisseurSerializer]
    champs: created_by, date_creation, date_debut, date_fin, date_modification, fournisseur, fournisseur_nom, id, intitule, lignes, note, reference, statut, statut_display, version
    statut ∈ {actif, brouillon, expire}
- frontend/src/api/installationsApi.js :: getControleQualiteModeles -> /api/django/installations/controle-qualite-modeles  [ControleQualiteModeleSerializer]
    champs: active, date_creation, date_modification, id, items, kit
- frontend/src/api/installationsApi.js :: getDemandeAchat -> /api/django/installations/demandes-achat/<>  [DemandeAchatSerializer]
    champs: a_revoir_v2, approuvee_par, archivee, bon_commande, chantier, created_by, date_archivage, date_besoin, date_creation, date_decision, date_modification, diff_v2, epinglee, fournisseur_suggere, id, lignes, montant_estime, motif_refus, note, objet, priorite, priorite_display, programme, reference, statut, statut_display
    priorite ∈ {basse, haute, normale, urgente}
- frontend/src/api/installationsApi.js :: getDemandeTransfert -> /api/django/installations/demandes-transfert/<>  [DemandeTransfertSerializer]
    champs: approuve_par, created_by, date_approbation, date_creation, date_execution, date_modification, destination, destination_nom, id, motif, motif_refus, produit, produit_nom, quantite, reference, source, source_nom, statut, statut_display
    statut ∈ {approuve, demande, execute, refuse}
- frontend/src/api/installationsApi.js :: getDemandesAchat -> /api/django/installations/demandes-achat  [DemandeAchatSerializer]
    champs: a_revoir_v2, approuvee_par, archivee, bon_commande, chantier, created_by, date_archivage, date_besoin, date_creation, date_decision, date_modification, diff_v2, epinglee, fournisseur_suggere, id, lignes, montant_estime, motif_refus, note, objet, priorite, priorite_display, programme, reference, statut, statut_display
    priorite ∈ {basse, haute, normale, urgente}
- frontend/src/api/installationsApi.js :: getDemandesTransfert -> /api/django/installations/demandes-transfert  [DemandeTransfertSerializer]
    champs: approuve_par, created_by, date_approbation, date_creation, date_execution, date_modification, destination, destination_nom, id, motif, motif_refus, produit, produit_nom, quantite, reference, source, source_nom, statut, statut_display
    statut ∈ {approuve, demande, execute, refuse}
- frontend/src/api/installationsApi.js :: getDossierImport -> /api/django/installations/dossiers-import/<>  [DossierImportSerializer]
    champs: bon_commande, created_by, date_arrivee_port, date_creation, date_dedouanement, date_depart, date_modification, designation, fournisseur, fournisseur_nom, id, incoterm, incoterm_display, note, numero_bl, numero_conteneur, port_arrivee, reference, statut_douane, statut_douane_display
    incoterm ∈ {cfr, cif, dap, ddp, exw, fob}
    statut_douane ∈ {arrive_port, commande, dedouane, en_douane, expedie, livre}
- frontend/src/api/installationsApi.js :: getDossiersImport -> /api/django/installations/dossiers-import  [DossierImportSerializer]
    champs: bon_commande, created_by, date_arrivee_port, date_creation, date_dedouanement, date_depart, date_modification, designation, fournisseur, fournisseur_nom, id, incoterm, incoterm_display, note, numero_bl, numero_conteneur, port_arrivee, reference, statut_douane, statut_douane_display
    incoterm ∈ {cfr, cif, dap, ddp, exw, fob}
    statut_douane ∈ {arrive_port, commande, dedouane, en_douane, expedie, livre}
- frontend/src/api/installationsApi.js :: getEquipesTerrain -> /api/django/installations/equipes  [EquipeSerializer]
    champs: actif, chef, chef_nom, created_by, date_creation, date_modification, departement, description, id, membres, membres_noms, nb_membres, nom
- frontend/src/api/installationsApi.js :: getEtapesAssemblageKit -> /api/django/installations/etapes-assemblage  [EtapeAssemblageSerializer]
    champs: duree_attendue_min, id, instructions, kit, libelle, ordre, piece_jointe
- frontend/src/api/installationsApi.js :: getFicheTemplates -> /api/django/installations/fiche-intervention-templates  [FicheInterventionTemplateSerializer]
    champs: actif, champs, id, nom, protege, type_intervention
- frontend/src/api/installationsApi.js :: getFraisImport -> /api/django/installations/frais-import  [FraisImportSerializer]
    champs: categorie, categorie_display, created_by, date_creation, date_frais, dossier, id, libelle, montant
    categorie ∈ {assurance, autre, douane, fret, manutention, transit, tva_import}
- frontend/src/api/installationsApi.js :: getGeofenceAlertes -> /api/django/installations/geofence-alertes  [GeofenceAlertSerializer]
    champs: acquittee, acquittee_le, acquittee_par, captured_at, created_at, distance_site_km, id, intervention, position, rayon_attendu_km, suivi_interrompu_depuis_min, technicien, technicien_nom, type_franchissement, type_franchissement_display
    type_franchissement ∈ {entree, interruption, sortie}
- frontend/src/api/installationsApi.js :: getGpsConsentements -> /api/django/installations/gps-consentements  [GpsConsentRecordSerializer]
    champs: accepte_le, consent_recorded_at, consent_ref, id, is_acknowledged, is_active, notice_version, recepisse_cndp, recorded_by, revoked_at, revoked_reason, statut, technicien, technicien_nom
- frontend/src/api/installationsApi.js :: getKitComposants -> /api/django/installations/kit-composants  [KitComposantSerializer]
    champs: designation, id, kit, produit, produit_nom, quantite, taux_perte_pct
- frontend/src/api/installationsApi.js :: getKitsAssemblage -> /api/django/installations/kits  [KitSerializer]
    champs: active, composants, created_by, date_creation, date_modification, id, nom, note, produit_compose, produit_compose_nom, reference_interne
- frontend/src/api/installationsApi.js :: getLandedCostLignes -> /api/django/installations/landed-cost-lignes  [LandedCostLigneSerializer]
    champs: cout_fob_unitaire, date_creation, designation, dossier, id, produit, produit_nom, quantite, valeur_fob
- frontend/src/api/installationsApi.js :: getLignesAssemblage -> /api/django/installations/ordre-assemblage-lignes  [OrdreAssemblageLigneSerializer]
    champs: designation, id, ordre, origine, produit, produit_nom, quantite
    origine ∈ {ajout, kit}
- frontend/src/api/installationsApi.js :: getLivraison -> /api/django/installations/livraisons/<>  [LivraisonSerializer]
    champs: adresse_site, cout_transport, created_by, date_creation, date_modification, date_prevue, depot, depot_nom, id, installation, installation_reference, lignes, mode_acheminement, mode_acheminement_display, note, numero_suivi, reference, statut, statut_display, stock_mouvemente, transporteur, transporteur_nom, transporteur_obj_nom
    mode_acheminement ∈ {depot, direct_site}
    statut ∈ {annulee, en_transit, livree, planifiee}
- frontend/src/api/installationsApi.js :: getLivraisonLignes -> /api/django/installations/livraison-lignes  [LivraisonLigneSerializer]
    champs: designation, id, livraison, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: getLivraisons -> /api/django/installations/livraisons  [LivraisonSerializer]
    champs: adresse_site, cout_transport, created_by, date_creation, date_modification, date_prevue, depot, depot_nom, id, installation, installation_reference, lignes, mode_acheminement, mode_acheminement_display, note, numero_suivi, reference, statut, statut_display, stock_mouvemente, transporteur, transporteur_nom, transporteur_obj_nom
    mode_acheminement ∈ {depot, direct_site}
    statut ∈ {annulee, en_transit, livree, planifiee}
- frontend/src/api/installationsApi.js :: getOrdreAssemblage -> /api/django/installations/ordres-assemblage/<>  [OrdreAssemblageSerializer]
    champs: chantier, cout_prevu, created_by, date_creation, date_modification, date_prevue, date_terminaison, devis, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, motif_annulation, note, ordre_sous_traitance, quantite, quantite_produite, reference, responsable, responsable_nom, revision_kit_numero, sous_traitant, statut, statut_display, stock_mouvemente, temps_prevu_min, temps_reel_min
    statut ∈ {annule, en_cours, planifie, termine}
- frontend/src/api/installationsApi.js :: getOrdreDemontage -> /api/django/installations/ordres-demontage/<>  [OrdreDemontageSerializer]
    champs: created_by, date_creation, date_modification, date_terminaison, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, note, quantite, reference, statut, statut_display, stock_mouvemente
    statut ∈ {planifie, termine}
- frontend/src/api/installationsApi.js :: getOrdresAssemblage -> /api/django/installations/ordres-assemblage  [OrdreAssemblageSerializer]
    champs: chantier, cout_prevu, created_by, date_creation, date_modification, date_prevue, date_terminaison, devis, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, motif_annulation, note, ordre_sous_traitance, quantite, quantite_produite, reference, responsable, responsable_nom, revision_kit_numero, sous_traitant, statut, statut_display, stock_mouvemente, temps_prevu_min, temps_reel_min
    statut ∈ {annule, en_cours, planifie, termine}
- frontend/src/api/installationsApi.js :: getOrdresDemontage -> /api/django/installations/ordres-demontage  [OrdreDemontageSerializer]
    champs: created_by, date_creation, date_modification, date_terminaison, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, note, quantite, reference, statut, statut_display, stock_mouvemente
    statut ∈ {planifie, termine}
- frontend/src/api/installationsApi.js :: getPickList -> /api/django/installations/pick-lists/<>  [PickListSerializer]
    champs: created_by, date_creation, date_modification, id, installation, lignes, note, reference, statut, statut_display
    statut ∈ {emis, en_cours, termine}
- frontend/src/api/installationsApi.js :: getPickListLignes -> /api/django/installations/pick-list-lignes  [PickListLigneSerializer]
    champs: bin, bin_code, designation, id, ordre, pick_list, preleve, produit, produit_nom, quantite_demandee, quantite_prelevee
- frontend/src/api/installationsApi.js :: getPickLists -> /api/django/installations/pick-lists  [PickListSerializer]
    champs: created_by, date_creation, date_modification, id, installation, lignes, note, reference, statut, statut_display
    statut ∈ {emis, en_cours, termine}
- frontend/src/api/installationsApi.js :: getPositionsTechniciens -> /api/django/installations/positions-techniciens  [PositionTechnicienSerializer]
    champs: accuracy_m, captured_at, distance_site_km, hors_perimetre, id, intervention, lat, lng, technicien, technicien_nom
- frontend/src/api/installationsApi.js :: getPreuveLivraison -> /api/django/installations/preuves-livraison/<>  [PreuveLivraisonSerializer]
    champs: created_by, date_creation, date_modification, gps_lat, gps_lng, horodatage, id, livraison, note, photo, signataire_nom, signature_data
- frontend/src/api/installationsApi.js :: getPreuvesLivraison -> /api/django/installations/preuves-livraison  [PreuveLivraisonSerializer]
    champs: created_by, date_creation, date_modification, gps_lat, gps_lng, horodatage, id, livraison, note, photo, signataire_nom, signature_data
- frontend/src/api/installationsApi.js :: getPutAway -> /api/django/installations/putaways/<>  [PutAwaySerializer]
    champs: bin_effectif, bin_effectif_code, bin_suggere, bin_suggere_code, created_by, date_creation, date_modification, date_rangement, emplacement, id, note, produit, produit_nom, quantite, range_par, reference_reception, statut, statut_display
    statut ∈ {a_ranger, range}
- frontend/src/api/installationsApi.js :: getPutAways -> /api/django/installations/putaways  [PutAwaySerializer]
    champs: bin_effectif, bin_effectif_code, bin_suggere, bin_suggere_code, created_by, date_creation, date_modification, date_rangement, emplacement, id, note, produit, produit_nom, quantite, range_par, reference_reception, statut, statut_display
    statut ∈ {a_ranger, range}
- frontend/src/api/installationsApi.js :: getReceptionsNonFacturees -> /api/django/installations/receptions-non-facturees  [ReceptionNonFactureeSerializer]
    champs: bon_commande, created_by, date_creation, date_lettrage, date_modification, date_reception, facture, id, lettre, libelle, montant_a_provisionner, montant_provision, note, reception
- frontend/src/api/installationsApi.js :: getRecetteRecord -> /api/django/installations/recettes-commissioning/<>  [CommissioningRecordSerializer]
    champs: comparaison, continuite_terre_ohm, continuite_terre_ok, date_essai, decouplage, decouplage_etat, decouplage_piece, doc_datasheets_ok, doc_dossier_ok, doc_schema_ok, echantillon_iv, echantillon_iv_chaines, energie, energie_fenetre_debut, energie_fenetre_fin, energie_mesuree_kwh, etancheite_toit_ok, id, installation, instrument_etalonnage_expire, instrument_id, instrument_nom, instrument_numero_serie, instruments_par_essai, irradiance, irradiance_poa_wm2, irradiance_source, irradiation_kwh_m2, isolement_mohm, isolement_ok, iv_readings, limitation_injection, limitation_injection_consigne, limitation_injection_etat, observations, passe, performance_ok, polarite_ok, production_attendue_kw, production_test_kw, production_vue_client_ok, promesse_figee, reception, reserves, resultat, resultat_display, securite_coupure_ok, securite_signalisation_ok, technicien, temperature_module_c, terre_installation_ohm, thermographie, thermographie_constats, thermographie_faite, ventes_recette_id, verrouillee, visuel_cablage_ok, visuel_structure_ok, visuel_terre_ok
    decouplage_etat ∈ {a_faire, non_ok, ok, sans_objet}
    irradiance_source ∈ {estimee, mesuree}
    limitation_injection_etat ∈ {a_faire, non_ok, ok, sans_objet}
    resultat ∈ {conforme, en_cours, non_conforme, reserves}
- frontend/src/api/installationsApi.js :: getReglesApprobationAchat -> /api/django/installations/regles-approbation-achat  [RegleApprobationAchatSerializer]
    champs: actif, autorise_depassement_budget, chantier, date_creation, id, libelle, montant_max, montant_min, niveau_approbation, niveau_approbation_display, nombre_approbateurs, priorite, programme
    niveau_approbation ∈ {administrateur, direction, responsable}
- frontend/src/api/installationsApi.js :: getSeuilsApprobationBcf -> /api/django/installations/seuils-approbation-bcf  [SeuilApprobationBCFSerializer]
    champs: actif, date_creation, date_modification, id, seuil_responsable
- frontend/src/api/installationsApi.js :: getStagesChantier -> /api/django/installations/etapes-chantier  [StageModeleSerializer]
    champs: actif, bloquant, checklist_pct_min, cle, exige_checklist, exige_dossier, exige_hse, exige_materiel, exige_pack, exige_photos, exige_series, exige_tests, id, libelle, ordre, photos_min, protege, statut_legacy, statut_legacy_display
- frontend/src/api/installationsApi.js :: getTransporteurs -> /api/django/installations/transporteurs  [TransporteurSerializer]
    champs: active, contact, created_by, date_creation, date_modification, id, nom, note, tarif_base, telephone, type_transporteur, type_transporteur_display
    type_transporteur ∈ {interne, tiers}
- frontend/src/api/installationsApi.js :: updateBinAffectation -> /api/django/installations/bin-affectations/<>  [BinAffectationSerializer]
    champs: bin, date_creation, date_modification, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: updateBinLocation -> /api/django/installations/bin-locations/<>  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/api/installationsApi.js :: updateColis -> /api/django/installations/colis/<>  [ColisSerializer]
    champs: controle_par, created_by, date_controle, date_creation, date_modification, id, installation, lignes, note, poids_kg, reference, statut, statut_display
    statut ∈ {controle, expedie, preparation}
- frontend/src/api/installationsApi.js :: updateColisLigne -> /api/django/installations/colis-lignes/<>  [ColisLigneSerializer]
    champs: colis, controle_ok, designation, id, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: updateControleQualiteModele -> /api/django/installations/controle-qualite-modeles/<>  [ControleQualiteModeleSerializer]
    champs: active, date_creation, date_modification, id, items, kit
- frontend/src/api/installationsApi.js :: updateDemandeAchat -> /api/django/installations/demandes-achat/<>  [DemandeAchatSerializer]
    champs: a_revoir_v2, approuvee_par, archivee, bon_commande, chantier, created_by, date_archivage, date_besoin, date_creation, date_decision, date_modification, diff_v2, epinglee, fournisseur_suggere, id, lignes, montant_estime, motif_refus, note, objet, priorite, priorite_display, programme, reference, statut, statut_display
    priorite ∈ {basse, haute, normale, urgente}
- frontend/src/api/installationsApi.js :: updateDemandeTransfert -> /api/django/installations/demandes-transfert/<>  [DemandeTransfertSerializer]
    champs: approuve_par, created_by, date_approbation, date_creation, date_execution, date_modification, destination, destination_nom, id, motif, motif_refus, produit, produit_nom, quantite, reference, source, source_nom, statut, statut_display
    statut ∈ {approuve, demande, execute, refuse}
- frontend/src/api/installationsApi.js :: updateDossierImport -> /api/django/installations/dossiers-import/<>  [DossierImportSerializer]
    champs: bon_commande, created_by, date_arrivee_port, date_creation, date_dedouanement, date_depart, date_modification, designation, fournisseur, fournisseur_nom, id, incoterm, incoterm_display, note, numero_bl, numero_conteneur, port_arrivee, reference, statut_douane, statut_douane_display
    incoterm ∈ {cfr, cif, dap, ddp, exw, fob}
    statut_douane ∈ {arrive_port, commande, dedouane, en_douane, expedie, livre}
- frontend/src/api/installationsApi.js :: updateEtapeAssemblageKit -> /api/django/installations/etapes-assemblage/<>  [EtapeAssemblageSerializer]
    champs: duree_attendue_min, id, instructions, kit, libelle, ordre, piece_jointe
- frontend/src/api/installationsApi.js :: updateKit -> /api/django/installations/kits/<>  [KitSerializer]
    champs: active, composants, created_by, date_creation, date_modification, id, nom, note, produit_compose, produit_compose_nom, reference_interne
- frontend/src/api/installationsApi.js :: updateKitComposant -> /api/django/installations/kit-composants/<>  [KitComposantSerializer]
    champs: designation, id, kit, produit, produit_nom, quantite, taux_perte_pct
- frontend/src/api/installationsApi.js :: updateLigneAssemblage -> /api/django/installations/ordre-assemblage-lignes/<>  [OrdreAssemblageLigneSerializer]
    champs: designation, id, ordre, origine, produit, produit_nom, quantite
    origine ∈ {ajout, kit}
- frontend/src/api/installationsApi.js :: updateLigneDemontage -> /api/django/installations/ordre-demontage-lignes/<>  [OrdreDemontageLigneSerializer]
    champs: designation, id, ordre, origine, produit, produit_nom, quantite_attendue, quantite_recuperee
    origine ∈ {ajout, kit}
- frontend/src/api/installationsApi.js :: updateLivraison -> /api/django/installations/livraisons/<>  [LivraisonSerializer]
    champs: adresse_site, cout_transport, created_by, date_creation, date_modification, date_prevue, depot, depot_nom, id, installation, installation_reference, lignes, mode_acheminement, mode_acheminement_display, note, numero_suivi, reference, statut, statut_display, stock_mouvemente, transporteur, transporteur_nom, transporteur_obj_nom
    mode_acheminement ∈ {depot, direct_site}
    statut ∈ {annulee, en_transit, livree, planifiee}
- frontend/src/api/installationsApi.js :: updateLivraisonLigne -> /api/django/installations/livraison-lignes/<>  [LivraisonLigneSerializer]
    champs: designation, id, livraison, produit, produit_nom, quantite
- frontend/src/api/installationsApi.js :: updateOrdreAssemblage -> /api/django/installations/ordres-assemblage/<>  [OrdreAssemblageSerializer]
    champs: chantier, cout_prevu, created_by, date_creation, date_modification, date_prevue, date_terminaison, devis, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, motif_annulation, note, ordre_sous_traitance, quantite, quantite_produite, reference, responsable, responsable_nom, revision_kit_numero, sous_traitant, statut, statut_display, stock_mouvemente, temps_prevu_min, temps_reel_min
    statut ∈ {annule, en_cours, planifie, termine}
- frontend/src/api/installationsApi.js :: updateOrdreDemontage -> /api/django/installations/ordres-demontage/<>  [OrdreDemontageSerializer]
    champs: created_by, date_creation, date_modification, date_terminaison, emplacement_destination, emplacement_source, id, kit, kit_nom, lignes, note, quantite, reference, statut, statut_display, stock_mouvemente
    statut ∈ {planifie, termine}
- frontend/src/api/installationsApi.js :: updatePickListLigne -> /api/django/installations/pick-list-lignes/<>  [PickListLigneSerializer]
    champs: bin, bin_code, designation, id, ordre, pick_list, preleve, produit, produit_nom, quantite_demandee, quantite_prelevee
- frontend/src/api/installationsApi.js :: updatePreuveLivraison -> /api/django/installations/preuves-livraison/<>  [PreuveLivraisonSerializer]
    champs: created_by, date_creation, date_modification, gps_lat, gps_lng, horodatage, id, livraison, note, photo, signataire_nom, signature_data
- frontend/src/api/installationsApi.js :: updateRecette -> /api/django/installations/recettes-commissioning/<>  [CommissioningRecordSerializer]
    champs: comparaison, continuite_terre_ohm, continuite_terre_ok, date_essai, decouplage, decouplage_etat, decouplage_piece, doc_datasheets_ok, doc_dossier_ok, doc_schema_ok, echantillon_iv, echantillon_iv_chaines, energie, energie_fenetre_debut, energie_fenetre_fin, energie_mesuree_kwh, etancheite_toit_ok, id, installation, instrument_etalonnage_expire, instrument_id, instrument_nom, instrument_numero_serie, instruments_par_essai, irradiance, irradiance_poa_wm2, irradiance_source, irradiation_kwh_m2, isolement_mohm, isolement_ok, iv_readings, limitation_injection, limitation_injection_consigne, limitation_injection_etat, observations, passe, performance_ok, polarite_ok, production_attendue_kw, production_test_kw, production_vue_client_ok, promesse_figee, reception, reserves, resultat, resultat_display, securite_coupure_ok, securite_signalisation_ok, technicien, temperature_module_c, terre_installation_ohm, thermographie, thermographie_constats, thermographie_faite, ventes_recette_id, verrouillee, visuel_cablage_ok, visuel_structure_ok, visuel_terre_ok
    decouplage_etat ∈ {a_faire, non_ok, ok, sans_objet}
    irradiance_source ∈ {estimee, mesuree}
    limitation_injection_etat ∈ {a_faire, non_ok, ok, sans_objet}
    resultat ∈ {conforme, en_cours, non_conforme, reserves}
- frontend/src/api/installationsApi.js :: updateTransporteur -> /api/django/installations/transporteurs/<>  [TransporteurSerializer]
    champs: active, contact, created_by, date_creation, date_modification, id, nom, note, tarif_base, telephone, type_transporteur, type_transporteur_display
    type_transporteur ∈ {interne, tiers}
- frontend/src/api/monitoringApi.js :: addCleaning -> /api/django/monitoring/cleanings  [CleaningEventSerializer]
    champs: date, date_creation, id, installation, note
- frontend/src/api/monitoringApi.js :: addReading -> /api/django/monitoring/readings  [ProductionReadingSerializer]
    champs: date, date_creation, energy_kwh, external_id, id, installation, note, period_days, source, source_display
    source ∈ {auto, import, manual}
- frontend/src/api/monitoringApi.js :: creerAbonnement -> /api/django/monitoring/abonnements  [AbonnementMonitoringSerializer]
    champs: client_id, date_creation, date_debut, date_resiliation, id, installation_id, montant, motif_resiliation, periodicite, periodicite_display, resilie_par_nom, statut, statut_display
    periodicite ∈ {annuel, mensuel}
    statut ∈ {actif, resilie, suspendu}
- frontend/src/api/monitoringApi.js :: deleteCleaning -> /api/django/monitoring/cleanings/<>  [CleaningEventSerializer]
    champs: date, date_creation, id, installation, note
- frontend/src/api/monitoringApi.js :: deleteReading -> /api/django/monitoring/readings/<>  [ProductionReadingSerializer]
    champs: date, date_creation, energy_kwh, external_id, id, installation, note, period_days, source, source_display
    source ∈ {auto, import, manual}
- frontend/src/api/monitoringApi.js :: deleteWarranty -> /api/django/monitoring/warranties/<>  [ProductionWarrantySerializer]
    champs: compensation_mad_per_kwh, date_creation, date_modification, degradation_pct_per_year, guaranteed_year1_kwh, id, installation, installation_reference, note, start_year, tolerance_pct
- frontend/src/api/monitoringApi.js :: emettreCertificatCarbone -> /api/django/monitoring/certificats-carbone  [CertificatCarboneSerializer]
    champs: annule_le, annule_par_nom, client_id, created_at, id, installation_id, installation_reference, motif_annulation, periode_debut, periode_fin, reference, statut, tco2_evitees
    statut ∈ {annule, emis}
- frontend/src/api/monitoringApi.js :: getAbonnements -> /api/django/monitoring/abonnements  [AbonnementMonitoringSerializer]
    champs: client_id, date_creation, date_debut, date_resiliation, id, installation_id, montant, motif_resiliation, periodicite, periodicite_display, resilie_par_nom, statut, statut_display
    periodicite ∈ {annuel, mensuel}
    statut ∈ {actif, resilie, suspendu}
- frontend/src/api/monitoringApi.js :: getCertificatsCarbone -> /api/django/monitoring/certificats-carbone  [CertificatCarboneSerializer]
    champs: annule_le, annule_par_nom, client_id, created_at, id, installation_id, installation_reference, motif_annulation, periode_debut, periode_fin, reference, statut, tco2_evitees
    statut ∈ {annule, emis}
- frontend/src/api/monitoringApi.js :: getCleanings -> /api/django/monitoring/cleanings  [CleaningEventSerializer]
    champs: date, date_creation, id, installation, note
- frontend/src/api/monitoringApi.js :: getConfigForInstallation -> /api/django/monitoring/configs  [MonitoringConfigSerializer]
    champs: credentials, date_modification, enabled, expected_annual_kwh, has_credentials, id, installation, is_auto, last_sync, provider, provider_label
- frontend/src/api/monitoringApi.js :: getConfigs -> /api/django/monitoring/configs  [MonitoringConfigSerializer]
    champs: credentials, date_modification, enabled, expected_annual_kwh, has_credentials, id, installation, is_auto, last_sync, provider, provider_label
- frontend/src/api/monitoringApi.js :: getDrapeaux -> /api/django/monitoring/drapeaux  [UnderperformanceFlagSerializer]
    champs: cloture_par_nom, date_cloture, date_creation, id, installation, is_open, motif_cloture, note_cloture, ratio_pct, reference, ticket
- frontend/src/api/monitoringApi.js :: getReadings -> /api/django/monitoring/readings  [ProductionReadingSerializer]
    champs: date, date_creation, energy_kwh, external_id, id, installation, note, period_days, source, source_display
    source ∈ {auto, import, manual}
- frontend/src/api/monitoringApi.js :: getSlasDisponibilite -> /api/django/monitoring/sla-disponibilite  [SlaDisponibiliteSerializer]
    champs: compensation_mad_par_jour_indispo, created_at, disponibilite_garantie_pct, id, installation, installation_reference, note, updated_at
- frontend/src/api/monitoringApi.js :: getWarranties -> /api/django/monitoring/warranties  [ProductionWarrantySerializer]
    champs: compensation_mad_per_kwh, date_creation, date_modification, degradation_pct_per_year, guaranteed_year1_kwh, id, installation, installation_reference, note, start_year, tolerance_pct
- frontend/src/api/notificationsApi.js :: createAnnonce -> /api/django/notifications/annonces  [AnnonceSerializer]
    champs: auteur, auteur_nom, auteur_username, cible_departement_nom, cible_noms, cible_personnes, cible_role, cible_roles, cible_type, cible_type_label, corps, created_at, date_expiration, date_publication, date_publication_effective, epinglee, id, is_expiree, jour_fin, jour_publication, lecture_obligatoire, lu_par_moi, lus_count, publiee, titre, updated_at
    cible_type ∈ {departement, personnes, role, tous}
- frontend/src/api/notificationsApi.js :: createHoliday -> /api/django/notifications/holidays  [HolidaySerializer]
    champs: created_at, date, id, nom, recurrent_annuel
- frontend/src/api/notificationsApi.js :: createMessageAccueil -> /api/django/notifications/messages-accueil  [MessageAccueilSerializer]
    champs: auteur, auteur_nom, corps, created_at, destinataire, destinataire_nom, id, lu_le, visible_a_partir_de
- frontend/src/api/notificationsApi.js :: createWhatsAppTemplate -> /api/django/notifications/whatsapp-templates  [WhatsAppTemplateSerializer]
    champs: active, body_fr, categorie, categorie_label, created_at, groupe, id, language, motif_rejet, name, statut_approbation, statut_approbation_label, updated_at
    categorie ∈ {marketing, utility}
    statut_approbation ∈ {approuve, brouillon, rejete, soumis}
- frontend/src/api/notificationsApi.js :: deleteAnnonce -> /api/django/notifications/annonces/<>  [AnnonceSerializer]
    champs: auteur, auteur_nom, auteur_username, cible_departement_nom, cible_noms, cible_personnes, cible_role, cible_roles, cible_type, cible_type_label, corps, created_at, date_expiration, date_publication, date_publication_effective, epinglee, id, is_expiree, jour_fin, jour_publication, lecture_obligatoire, lu_par_moi, lus_count, publiee, titre, updated_at
    cible_type ∈ {departement, personnes, role, tous}
- frontend/src/api/notificationsApi.js :: deleteHoliday -> /api/django/notifications/holidays/<>  [HolidaySerializer]
    champs: created_at, date, id, nom, recurrent_annuel
- frontend/src/api/notificationsApi.js :: deleteMessageAccueil -> /api/django/notifications/messages-accueil/<>  [MessageAccueilSerializer]
    champs: auteur, auteur_nom, corps, created_at, destinataire, destinataire_nom, id, lu_le, visible_a_partir_de
- frontend/src/api/notificationsApi.js :: deleteRoutingRule -> /api/django/notifications/routing-rules/<>  [NotificationRoutingRuleSerializer]
    champs: cible_nom, created_at, enabled, event_label, event_type, id, target_company_role, target_role, target_role_label, target_user
    event_type ∈ {admin_alerte, adsengine_alert, annonce_published, annonce_read_reminder, api_taux_erreur_eleve, api_webhook_desactive, appointment_reminder, approval_decided, approval_escalated, approval_reminder, approval_requested, bcf_cancelled, bcf_late, bcf_relance_proposee, bon_commande_cree, caisse_ecart_anormal, chantier_assigne, chantier_due, chantier_lien_demande, chantier_materiel_confirme, chat_mention, chat_message, client_contact_request, coherence_violation, compte_a_reactiver, consentement_retire_traite, contrat_signe, crm_bilan_hebdo, da_decidee, da_soumise_stale, devis_accepted, devis_expired, devis_nudge_due, devis_opened, devis_reply, devis_superior_contact_requested, digest, dossier_echeance_depassee, education_reinscription_relance, export_reversibilite_pret, facture_overdue, facture_payee, feedback_digest, feedback_starred, fetes_mobiles_a_saisir, flotte_budget_depassement, flotte_dtc_critique, flotte_zone_alerte, fournisseur_candidature, ged_signature_expiration_proche, hot_lead_unread, idea_realisee, idea_received, idea_retenue, idea_vote, impersonation_requested, incident_critical, innovation_campagne, intervention_annulee, intervention_assignee, intervention_replanifiee, lead_assigned, lead_callback_requested, lead_callback_sla_breach, lead_new, lead_non_contacte, lead_rattrape, maintenance_due, maintenance_window_announced, monitoring_rapport, monitoring_sous_performance, nps_promoteur, outillage_calibration_proche, paie_echeance_rappel, paie_rib_divergence, paie_run_pret, portail_demande_client, portail_devis_pret, portail_facture_echue, portail_jalon_chantier_atteint, portail_ticket_maj, post_social_rappel, premier_contact_depasse, product_announcement, projet_retard, projet_statut_change, reglages_info, relance_due, sav_activite_due, sav_demande_contrat_portail, sav_equipement_remplace, sav_ticket_assigne, sav_ticket_breaching, sav_ticket_followed_update, sav_ticket_opened, sav_ticket_resolu, sav_visites_auto_generees, scm_cycle_sop_ouvert, scm_ecart_prevision_important, scm_previsions_generees, security_alert, security_change, sla_credit_recalcule, snooze_reveil, stock_expiration_soon, stock_low, supplier_doc_expiring, taches_bilan_soir, taches_plan_du_jour, taches_rappel, taches_relance, tranche_a_facturer, transport_etape_retard, travail_de_fond_echoue, trust_center_audit_expire, usage_quota_seuil_franchi, uxviews_favoris_obsoletes, uxviews_vue_equipe_modifiee, veille_ao_alarme_silence, veille_ao_nouveaux_avis, visite_retour_terrain, visite_terrain_a_refaire, visite_terrain_a_valider, visite_terrain_assignee, visite_terrain_validee, visiteur_appareil_partage, visiteur_concurrent_suspecte, warranty_expiring}
- frontend/src/api/notificationsApi.js :: deleteWhatsAppTemplate -> /api/django/notifications/whatsapp-templates/<>  [WhatsAppTemplateSerializer]
    champs: active, body_fr, categorie, categorie_label, created_at, groupe, id, language, motif_rejet, name, statut_approbation, statut_approbation_label, updated_at
    categorie ∈ {marketing, utility}
    statut_approbation ∈ {approuve, brouillon, rejete, soumis}
- frontend/src/api/notificationsApi.js :: getAnnonces -> /api/django/notifications/annonces  [AnnonceSerializer]
    champs: auteur, auteur_nom, auteur_username, cible_departement_nom, cible_noms, cible_personnes, cible_role, cible_roles, cible_type, cible_type_label, corps, created_at, date_expiration, date_publication, date_publication_effective, epinglee, id, is_expiree, jour_fin, jour_publication, lecture_obligatoire, lu_par_moi, lus_count, publiee, titre, updated_at
    cible_type ∈ {departement, personnes, role, tous}
- frontend/src/api/notificationsApi.js :: getHolidays -> /api/django/notifications/holidays  [HolidaySerializer]
    champs: created_at, date, id, nom, recurrent_annuel
- frontend/src/api/notificationsApi.js :: getMessagesAccueil -> /api/django/notifications/messages-accueil  [MessageAccueilSerializer]
    champs: auteur, auteur_nom, corps, created_at, destinataire, destinataire_nom, id, lu_le, visible_a_partir_de
- frontend/src/api/notificationsApi.js :: getRoutingRules -> /api/django/notifications/routing-rules  [NotificationRoutingRuleSerializer]
    champs: cible_nom, created_at, enabled, event_label, event_type, id, target_company_role, target_role, target_role_label, target_user
    event_type ∈ {admin_alerte, adsengine_alert, annonce_published, annonce_read_reminder, api_taux_erreur_eleve, api_webhook_desactive, appointment_reminder, approval_decided, approval_escalated, approval_reminder, approval_requested, bcf_cancelled, bcf_late, bcf_relance_proposee, bon_commande_cree, caisse_ecart_anormal, chantier_assigne, chantier_due, chantier_lien_demande, chantier_materiel_confirme, chat_mention, chat_message, client_contact_request, coherence_violation, compte_a_reactiver, consentement_retire_traite, contrat_signe, crm_bilan_hebdo, da_decidee, da_soumise_stale, devis_accepted, devis_expired, devis_nudge_due, devis_opened, devis_reply, devis_superior_contact_requested, digest, dossier_echeance_depassee, education_reinscription_relance, export_reversibilite_pret, facture_overdue, facture_payee, feedback_digest, feedback_starred, fetes_mobiles_a_saisir, flotte_budget_depassement, flotte_dtc_critique, flotte_zone_alerte, fournisseur_candidature, ged_signature_expiration_proche, hot_lead_unread, idea_realisee, idea_received, idea_retenue, idea_vote, impersonation_requested, incident_critical, innovation_campagne, intervention_annulee, intervention_assignee, intervention_replanifiee, lead_assigned, lead_callback_requested, lead_callback_sla_breach, lead_new, lead_non_contacte, lead_rattrape, maintenance_due, maintenance_window_announced, monitoring_rapport, monitoring_sous_performance, nps_promoteur, outillage_calibration_proche, paie_echeance_rappel, paie_rib_divergence, paie_run_pret, portail_demande_client, portail_devis_pret, portail_facture_echue, portail_jalon_chantier_atteint, portail_ticket_maj, post_social_rappel, premier_contact_depasse, product_announcement, projet_retard, projet_statut_change, reglages_info, relance_due, sav_activite_due, sav_demande_contrat_portail, sav_equipement_remplace, sav_ticket_assigne, sav_ticket_breaching, sav_ticket_followed_update, sav_ticket_opened, sav_ticket_resolu, sav_visites_auto_generees, scm_cycle_sop_ouvert, scm_ecart_prevision_important, scm_previsions_generees, security_alert, security_change, sla_credit_recalcule, snooze_reveil, stock_expiration_soon, stock_low, supplier_doc_expiring, taches_bilan_soir, taches_plan_du_jour, taches_rappel, taches_relance, tranche_a_facturer, transport_etape_retard, travail_de_fond_echoue, trust_center_audit_expire, usage_quota_seuil_franchi, uxviews_favoris_obsoletes, uxviews_vue_equipe_modifiee, veille_ao_alarme_silence, veille_ao_nouveaux_avis, visite_retour_terrain, visite_terrain_a_refaire, visite_terrain_a_valider, visite_terrain_assignee, visite_terrain_validee, visiteur_appareil_partage, visiteur_concurrent_suspecte, warranty_expiring}
- frontend/src/api/notificationsApi.js :: getWhatsAppTemplates -> /api/django/notifications/whatsapp-templates  [WhatsAppTemplateSerializer]
    champs: active, body_fr, categorie, categorie_label, created_at, groupe, id, language, motif_rejet, name, statut_approbation, statut_approbation_label, updated_at
    categorie ∈ {marketing, utility}
    statut_approbation ∈ {approuve, brouillon, rejete, soumis}
- frontend/src/api/notificationsApi.js :: list -> /api/django/notifications/notifications  [NotificationSerializer]
    champs: auteur_compte, auteur_nom, body, category, created_at, event_label, event_type, id, is_action, link, objet, occurrences, phrase, programmee_pour, rappels, read, read_at, reason, reason_label, retenue_le, severity, title
    event_type ∈ {admin_alerte, adsengine_alert, annonce_published, annonce_read_reminder, api_taux_erreur_eleve, api_webhook_desactive, appointment_reminder, approval_decided, approval_escalated, approval_reminder, approval_requested, bcf_cancelled, bcf_late, bcf_relance_proposee, bon_commande_cree, caisse_ecart_anormal, chantier_assigne, chantier_due, chantier_lien_demande, chantier_materiel_confirme, chat_mention, chat_message, client_contact_request, coherence_violation, compte_a_reactiver, consentement_retire_traite, contrat_signe, crm_bilan_hebdo, da_decidee, da_soumise_stale, devis_accepted, devis_expired, devis_nudge_due, devis_opened, devis_reply, devis_superior_contact_requested, digest, dossier_echeance_depassee, education_reinscription_relance, export_reversibilite_pret, facture_overdue, facture_payee, feedback_digest, feedback_starred, fetes_mobiles_a_saisir, flotte_budget_depassement, flotte_dtc_critique, flotte_zone_alerte, fournisseur_candidature, ged_signature_expiration_proche, hot_lead_unread, idea_realisee, idea_received, idea_retenue, idea_vote, impersonation_requested, incident_critical, innovation_campagne, intervention_annulee, intervention_assignee, intervention_replanifiee, lead_assigned, lead_callback_requested, lead_callback_sla_breach, lead_new, lead_non_contacte, lead_rattrape, maintenance_due, maintenance_window_announced, monitoring_rapport, monitoring_sous_performance, nps_promoteur, outillage_calibration_proche, paie_echeance_rappel, paie_rib_divergence, paie_run_pret, portail_demande_client, portail_devis_pret, portail_facture_echue, portail_jalon_chantier_atteint, portail_ticket_maj, post_social_rappel, premier_contact_depasse, product_announcement, projet_retard, projet_statut_change, reglages_info, relance_due, sav_activite_due, sav_demande_contrat_portail, sav_equipement_remplace, sav_ticket_assigne, sav_ticket_breaching, sav_ticket_followed_update, sav_ticket_opened, sav_ticket_resolu, sav_visites_auto_generees, scm_cycle_sop_ouvert, scm_ecart_prevision_important, scm_previsions_generees, security_alert, security_change, sla_credit_recalcule, snooze_reveil, stock_expiration_soon, stock_low, supplier_doc_expiring, taches_bilan_soir, taches_plan_du_jour, taches_rappel, taches_relance, tranche_a_facturer, transport_etape_retard, travail_de_fond_echoue, trust_center_audit_expire, usage_quota_seuil_franchi, uxviews_favoris_obsoletes, uxviews_vue_equipe_modifiee, veille_ao_alarme_silence, veille_ao_nouveaux_avis, visite_retour_terrain, visite_terrain_a_refaire, visite_terrain_a_valider, visite_terrain_assignee, visite_terrain_validee, visiteur_appareil_partage, visiteur_concurrent_suspecte, warranty_expiring}
    reason ∈ {assigne_a_vous, manager, regle_de_routage, vous_suivez}
- frontend/src/api/notificationsApi.js :: updateAnnonce -> /api/django/notifications/annonces/<>  [AnnonceSerializer]
    champs: auteur, auteur_nom, auteur_username, cible_departement_nom, cible_noms, cible_personnes, cible_role, cible_roles, cible_type, cible_type_label, corps, created_at, date_expiration, date_publication, date_publication_effective, epinglee, id, is_expiree, jour_fin, jour_publication, lecture_obligatoire, lu_par_moi, lus_count, publiee, titre, updated_at
    cible_type ∈ {departement, personnes, role, tous}
- frontend/src/api/offlinesyncApi.js :: listConflits -> /api/django/offlinesync/operations  [OfflineOperationSerializer]
    champs: client_op_id, conflit, created_at, date_creation, date_resolution, date_traitement, erreur, id, module, module_libelle, op_type, payload, resolution, resolution_libelle, resultat, statut, statut_libelle, updated_at
    module ∈ {crm, installations, sav, stock, ventes, visites}
    resolution ∈ {fusion, mienne, serveur}
    statut ∈ {appliquee, conflit, en_attente, rejetee}
- frontend/src/api/outillageApi.js :: createOutil -> /api/django/outillage/outils  [OutillageSerializer]
    champs: a_calibrer, asset_tag, categorie, date_achat, date_creation, date_derniere_calibration, date_modification, date_prochaine_calibration, emplacement, emplacement_nom, id, intervalle_calibration_mois, nom, note, numero_serie, statut, statut_display
    statut ∈ {disponible, en_intervention, en_reparation, perdu}
- frontend/src/api/outillageApi.js :: deleteKitItem -> /api/django/outillage/kit-items/<>  [KitOutillageItemSerializer]
    champs: id, kit, ordre, outil, outil_nom
- frontend/src/api/outillageApi.js :: deleteOutil -> /api/django/outillage/outils/<>  [OutillageSerializer]
    champs: a_calibrer, asset_tag, categorie, date_achat, date_creation, date_derniere_calibration, date_modification, date_prochaine_calibration, emplacement, emplacement_nom, id, intervalle_calibration_mois, nom, note, numero_serie, statut, statut_display
    statut ∈ {disponible, en_intervention, en_reparation, perdu}
- frontend/src/api/outillageApi.js :: getOutil -> /api/django/outillage/outils/<>  [OutillageSerializer]
    champs: a_calibrer, asset_tag, categorie, date_achat, date_creation, date_derniere_calibration, date_modification, date_prochaine_calibration, emplacement, emplacement_nom, id, intervalle_calibration_mois, nom, note, numero_serie, statut, statut_display
    statut ∈ {disponible, en_intervention, en_reparation, perdu}
- frontend/src/api/outillageApi.js :: getOutils -> /api/django/outillage/outils  [OutillageSerializer]
    champs: a_calibrer, asset_tag, categorie, date_achat, date_creation, date_derniere_calibration, date_modification, date_prochaine_calibration, emplacement, emplacement_nom, id, intervalle_calibration_mois, nom, note, numero_serie, statut, statut_display
    statut ∈ {disponible, en_intervention, en_reparation, perdu}
- frontend/src/api/outillageApi.js :: updateOutil -> /api/django/outillage/outils/<>  [OutillageSerializer]
    champs: a_calibrer, asset_tag, categorie, date_achat, date_creation, date_derniere_calibration, date_modification, date_prochaine_calibration, emplacement, emplacement_nom, id, intervalle_calibration_mois, nom, note, numero_serie, statut, statut_display
    statut ∈ {disponible, en_intervention, en_reparation, perdu}
- frontend/src/api/parametresApi.js :: createConditionPaiement -> /api/django/parametres/conditions-paiement  [ConditionPaiementSerializer]
    champs: actif, delai_jours, escompte_pct, fin_de_mois, id, libelle
- frontend/src/api/parametresApi.js :: createRealisation -> /api/django/parametres/realisations  [RealisationSerializer]
    champs: actif, date_creation, id, lien_suivi, lien_video, mise_en_service, puissance_kwc, segment, titre, url_page, ville
- frontend/src/api/parametresApi.js :: createTauxTva -> /api/django/parametres/taux-tva  [TauxTVASerializer]
    champs: actif, code, id, libelle, taux
- frontend/src/api/parametresApi.js :: createUniteMesure -> /api/django/parametres/unites-mesure  [UniteMesureSerializer]
    champs: actif, code, id, libelle
- frontend/src/api/parametresApi.js :: deleteConditionPaiement -> /api/django/parametres/conditions-paiement/<>  [ConditionPaiementSerializer]
    champs: actif, delai_jours, escompte_pct, fin_de_mois, id, libelle
- frontend/src/api/parametresApi.js :: deleteRealisation -> /api/django/parametres/realisations/<>  [RealisationSerializer]
    champs: actif, date_creation, id, lien_suivi, lien_video, mise_en_service, puissance_kwc, segment, titre, url_page, ville
- frontend/src/api/parametresApi.js :: deleteTauxTva -> /api/django/parametres/taux-tva/<>  [TauxTVASerializer]
    champs: actif, code, id, libelle, taux
- frontend/src/api/parametresApi.js :: deleteUniteMesure -> /api/django/parametres/unites-mesure/<>  [UniteMesureSerializer]
    champs: actif, code, id, libelle
- frontend/src/api/parametresApi.js :: getConditionsPaiement -> /api/django/parametres/conditions-paiement  [ConditionPaiementSerializer]
    champs: actif, delai_jours, escompte_pct, fin_de_mois, id, libelle
- frontend/src/api/parametresApi.js :: getRealisations -> /api/django/parametres/realisations  [RealisationSerializer]
    champs: actif, date_creation, id, lien_suivi, lien_video, mise_en_service, puissance_kwc, segment, titre, url_page, ville
- frontend/src/api/parametresApi.js :: getTauxTva -> /api/django/parametres/taux-tva  [TauxTVASerializer]
    champs: actif, code, id, libelle, taux
- frontend/src/api/parametresApi.js :: getUnitesMesure -> /api/django/parametres/unites-mesure  [UniteMesureSerializer]
    champs: actif, code, id, libelle
- frontend/src/api/parametresApi.js :: updateConditionPaiement -> /api/django/parametres/conditions-paiement/<>  [ConditionPaiementSerializer]
    champs: actif, delai_jours, escompte_pct, fin_de_mois, id, libelle
- frontend/src/api/parametresApi.js :: updateRealisation -> /api/django/parametres/realisations/<>  [RealisationSerializer]
    champs: actif, date_creation, id, lien_suivi, lien_video, mise_en_service, puissance_kwc, segment, titre, url_page, ville
- frontend/src/api/parametresApi.js :: updateTauxTva -> /api/django/parametres/taux-tva/<>  [TauxTVASerializer]
    champs: actif, code, id, libelle, taux
- frontend/src/api/parametresApi.js :: updateUniteMesure -> /api/django/parametres/unites-mesure/<>  [UniteMesureSerializer]
    champs: actif, code, id, libelle
- frontend/src/api/portailApi.js :: patch -> /api/django/portail/comptes-portail/<>  [ComptePortailClientSerializer]
    champs: actif, client, client_nom, date_creation, derniere_connexion, email, id, identifiant, token_apercu
- frontend/src/api/recordsApi.js :: createTag -> /api/django/records/tags  [TagSerializer]
    champs: couleur, created_at, id, nom
- frontend/src/api/recordsApi.js :: deleteTag -> /api/django/records/tags/<>  [TagSerializer]
    champs: couleur, created_at, id, nom
- frontend/src/api/recordsApi.js :: getActivityTypes -> /api/django/records/activity-types  [ActivityTypeSerializer]
    champs: delai_defaut_jours, delai_jours, est_systeme, icone, id, mode_enchainement, nom, ordre, type_suivant
    mode_enchainement ∈ {aucun, declencher, suggerer}
- frontend/src/api/recordsApi.js :: getTags -> /api/django/records/tags  [TagSerializer]
    champs: couleur, created_at, id, nom
- frontend/src/api/reportingApi.js :: createClasseur -> /api/django/reporting/classeurs  [ClasseurSerializer]
    champs: cellules, created_at, id, liens, modifiable, partage, supprimable, titre, updated_at
- frontend/src/api/reportingApi.js :: createKpiAlerte -> /api/django/reporting/kpi-alertes  [KpiAlerteSerializer]
    champs: actif, created_at, deja_notifie, derniere_evaluation_le, derniere_valeur, destinataire_role, destinataires_utilisateurs, id, kpi, kpi_label, metric_cle, metric_definition, mode_detection, mode_detection_label, nom, operateur, operateur_label, seuil, source, updated_at
    kpi ∈ {couverture_i18n_pct, documents_non_fr_pct, encours_echu_total, jours_depuis_dernier_drill_reussi, quota_le_plus_charge_pct, uptime_moyen_12_mois, valeur_stock_totale}
    mode_detection ∈ {anomalie, seuil, variation}
    operateur ∈ {inf, inf_egal, sup, sup_egal}
    source ∈ {catalogue, metrique}
- frontend/src/api/reportingApi.js :: createRapportDefinition -> /api/django/reporting/rapport-definitions  [RapportDefinitionSerializer]
    champs: created_at, dataset, id, owner_username, partage, partage_label, pivot_spec, spec, titre, updated_at
    partage ∈ {prive, societe}
- frontend/src/api/reportingApi.js :: createSavedReport -> /api/django/reporting/saved-reports  [SavedReportSerializer]
    champs: canal, cible_id, created_at, definition, dernier_envoi, destinataires_whatsapp, email_configure, heure_envoi, id, jour_du_mois, last_sent_at, name, periode_prochaine, peut_envoyer, peut_modifier, pinned, prochain_envoi, recipients, schedule, schedule_label, target_kind, target_kind_label, updated_at
    schedule ∈ {daily, monthly, none, weekly}
    target_kind ∈ {dashboard, query, rapport, sales, service, stock}
- frontend/src/api/reportingApi.js :: deleteClasseur -> /api/django/reporting/classeurs/<>  [ClasseurSerializer]
    champs: cellules, created_at, id, liens, modifiable, partage, supprimable, titre, updated_at
- frontend/src/api/reportingApi.js :: deleteDashboardConfig -> /api/django/reporting/dashboard-config/<>  [DashboardConfigSerializer]
    champs: cards, created_at, id, menu_tier, updated_at, user
- frontend/src/api/reportingApi.js :: deleteKpiAlerte -> /api/django/reporting/kpi-alertes/<>  [KpiAlerteSerializer]
    champs: actif, created_at, deja_notifie, derniere_evaluation_le, derniere_valeur, destinataire_role, destinataires_utilisateurs, id, kpi, kpi_label, metric_cle, metric_definition, mode_detection, mode_detection_label, nom, operateur, operateur_label, seuil, source, updated_at
    kpi ∈ {couverture_i18n_pct, documents_non_fr_pct, encours_echu_total, jours_depuis_dernier_drill_reussi, quota_le_plus_charge_pct, uptime_moyen_12_mois, valeur_stock_totale}
    mode_detection ∈ {anomalie, seuil, variation}
    operateur ∈ {inf, inf_egal, sup, sup_egal}
    source ∈ {catalogue, metrique}
- frontend/src/api/reportingApi.js :: deleteRapportDefinition -> /api/django/reporting/rapport-definitions/<>  [RapportDefinitionSerializer]
    champs: created_at, dataset, id, owner_username, partage, partage_label, pivot_spec, spec, titre, updated_at
    partage ∈ {prive, societe}
- frontend/src/api/reportingApi.js :: deleteSavedReport -> /api/django/reporting/saved-reports/<>  [SavedReportSerializer]
    champs: canal, cible_id, created_at, definition, dernier_envoi, destinataires_whatsapp, email_configure, heure_envoi, id, jour_du_mois, last_sent_at, name, periode_prochaine, peut_envoyer, peut_modifier, pinned, prochain_envoi, recipients, schedule, schedule_label, target_kind, target_kind_label, updated_at
    schedule ∈ {daily, monthly, none, weekly}
    target_kind ∈ {dashboard, query, rapport, sales, service, stock}
- frontend/src/api/reportingApi.js :: getClasseur -> /api/django/reporting/classeurs/<>  [ClasseurSerializer]
    champs: cellules, created_at, id, liens, modifiable, partage, supprimable, titre, updated_at
- frontend/src/api/reportingApi.js :: listCiblesRequetes -> /api/django/core/saved-queries  [SavedQuerySerializer]
    champs: created_at, dataset, id, owner, partage, spec, titre, updated_at
- frontend/src/api/reportingApi.js :: listCiblesTableaux -> /api/django/core/dashboards  [DashboardSerializer]
    champs: created_at, description, id, layout, owner, partage, titre, updated_at
- frontend/src/api/reportingApi.js :: listClasseurs -> /api/django/reporting/classeurs  [ClasseurSerializer]
    champs: cellules, created_at, id, liens, modifiable, partage, supprimable, titre, updated_at
- frontend/src/api/reportingApi.js :: listDashboardConfigs -> /api/django/reporting/dashboard-config  [DashboardConfigSerializer]
    champs: cards, created_at, id, menu_tier, updated_at, user
- frontend/src/api/reportingApi.js :: listEnvoisRapports -> /api/django/reporting/envois-rapports  [EnvoiRapportSerializer]
    champs: canal, canal_label, destinataires, envoye_le, erreur, id, periode_au, periode_du, rapport_nom, saved_report, statut, statut_label
    canal ∈ {email, whatsapp}
    statut ∈ {echec, envoye, non_configure, rien_a_envoyer, sans_destinataire}
- frontend/src/api/reportingApi.js :: listKpiAlertes -> /api/django/reporting/kpi-alertes  [KpiAlerteSerializer]
    champs: actif, created_at, deja_notifie, derniere_evaluation_le, derniere_valeur, destinataire_role, destinataires_utilisateurs, id, kpi, kpi_label, metric_cle, metric_definition, mode_detection, mode_detection_label, nom, operateur, operateur_label, seuil, source, updated_at
    kpi ∈ {couverture_i18n_pct, documents_non_fr_pct, encours_echu_total, jours_depuis_dernier_drill_reussi, quota_le_plus_charge_pct, uptime_moyen_12_mois, valeur_stock_totale}
    mode_detection ∈ {anomalie, seuil, variation}
    operateur ∈ {inf, inf_egal, sup, sup_egal}
    source ∈ {catalogue, metrique}
- frontend/src/api/reportingApi.js :: listRapportDefinitions -> /api/django/reporting/rapport-definitions  [RapportDefinitionSerializer]
    champs: created_at, dataset, id, owner_username, partage, partage_label, pivot_spec, spec, titre, updated_at
    partage ∈ {prive, societe}
- frontend/src/api/reportingApi.js :: listSavedReports -> /api/django/reporting/saved-reports  [SavedReportSerializer]
    champs: canal, cible_id, created_at, definition, dernier_envoi, destinataires_whatsapp, email_configure, heure_envoi, id, jour_du_mois, last_sent_at, name, periode_prochaine, peut_envoyer, peut_modifier, pinned, prochain_envoi, recipients, schedule, schedule_label, target_kind, target_kind_label, updated_at
    schedule ∈ {daily, monthly, none, weekly}
    target_kind ∈ {dashboard, query, rapport, sales, service, stock}
- frontend/src/api/reportingApi.js :: updateClasseur -> /api/django/reporting/classeurs/<>  [ClasseurSerializer]
    champs: cellules, created_at, id, liens, modifiable, partage, supprimable, titre, updated_at
- frontend/src/api/reportingApi.js :: updateKpiAlerte -> /api/django/reporting/kpi-alertes/<>  [KpiAlerteSerializer]
    champs: actif, created_at, deja_notifie, derniere_evaluation_le, derniere_valeur, destinataire_role, destinataires_utilisateurs, id, kpi, kpi_label, metric_cle, metric_definition, mode_detection, mode_detection_label, nom, operateur, operateur_label, seuil, source, updated_at
    kpi ∈ {couverture_i18n_pct, documents_non_fr_pct, encours_echu_total, jours_depuis_dernier_drill_reussi, quota_le_plus_charge_pct, uptime_moyen_12_mois, valeur_stock_totale}
    mode_detection ∈ {anomalie, seuil, variation}
    operateur ∈ {inf, inf_egal, sup, sup_egal}
    source ∈ {catalogue, metrique}
- frontend/src/api/reportingApi.js :: updateRapportDefinition -> /api/django/reporting/rapport-definitions/<>  [RapportDefinitionSerializer]
    champs: created_at, dataset, id, owner_username, partage, partage_label, pivot_spec, spec, titre, updated_at
    partage ∈ {prive, societe}
- frontend/src/api/reportingApi.js :: updateSavedReport -> /api/django/reporting/saved-reports/<>  [SavedReportSerializer]
    champs: canal, cible_id, created_at, definition, dernier_envoi, destinataires_whatsapp, email_configure, heure_envoi, id, jour_du_mois, last_sent_at, name, periode_prochaine, peut_envoyer, peut_modifier, pinned, prochain_envoi, recipients, schedule, schedule_label, target_kind, target_kind_label, updated_at
    schedule ∈ {daily, monthly, none, weekly}
    target_kind ∈ {dashboard, query, rapport, sales, service, stock}
- frontend/src/api/rolesApi.js :: createRole -> /api/django/roles  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/rolesApi.js :: deleteDepartement -> /api/django/roles/departements/<>  [DepartementSerializer]
    champs: actif, est_direction, id, nom, ordre, responsable, responsable_nom
- frontend/src/api/rolesApi.js :: deleteRole -> /api/django/roles/<>  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/rolesApi.js :: getDepartements -> /api/django/roles/departements  [DepartementSerializer]
    champs: actif, est_direction, id, nom, ordre, responsable, responsable_nom
- frontend/src/api/rolesApi.js :: getPostes -> /api/django/roles/postes  [PosteSerializer]
    champs: actif, departement, departement_nom, id, intitule, nb_titulaires, role, role_nom
- frontend/src/api/rolesApi.js :: getRole -> /api/django/roles/<>  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/rolesApi.js :: getRoles -> /api/django/roles  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/rolesApi.js :: patchRole -> /api/django/roles/<>  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/rolesApi.js :: updateRole -> /api/django/roles/<>  [RoleSerializer]
    champs: entites_visibles, est_systeme, id, nom, perimetre, permissions, refus_gestion, users, users_count
- frontend/src/api/savApi.js :: deleteCategorieEquipement -> /api/django/sav/categories-equipement/<>  [CategorieEquipementSerializer]
    champs: alias_email, commentaire, equipe_responsable, equipe_responsable_nom, id, nb_equipements, nom, responsable, responsable_nom
- frontend/src/api/savApi.js :: deleteCategorieTicket -> /api/django/sav/categories-ticket/<>  [CategorieTicketSerializer]
    champs: actif, id, libelle, ordre
- frontend/src/api/savApi.js :: deleteCauseDefaillance -> /api/django/sav/causes-defaillance/<>  [CauseDefaillanceSerializer]
    champs: archived, id, nom, ordre
- frontend/src/api/savApi.js :: deleteCompatibilitePiece -> /api/django/sav/compatibilites-piece/<>  [CompatibilitePieceSerializer]
    champs: date_creation, id, note, piece, piece_nom, produit_equipement, produit_equipement_nom, remplace_par, remplace_par_nom
- frontend/src/api/savApi.js :: deleteContrat -> /api/django/sav/contrats-maintenance/<>  [ContratMaintenanceSerializer]
    champs: a_renouveler, actif, client, client_nom, date_creation, date_debut, date_expiration, date_renouvellement, delai_intervention_heures, deplacements_inclus_an, derniere_facturation, derniere_visite, droits_restants, due, duree_mois, en_periode_grace, equipements, equipements_detail, expire, facturation_active, id, installation, notes, origine, periodicite, pieces_couvertes_pct, prestations, prix, prochaine_visite, renouvellement_du, sla_resolution_days, sla_response_days, visites_incluses_an
    periodicite ∈ {annuel, mensuel, semestriel, trimestriel}
- frontend/src/api/savApi.js :: deleteEquipeMaintenance -> /api/django/sav/equipes-maintenance/<>  [EquipeMaintenanceSerializer]
    champs: actif, capacite_max_tickets_ouverts, date_creation, id, membres, membres_count, nom, responsable, responsable_nom
- frontend/src/api/savApi.js :: deleteProbleme -> /api/django/sav/problemes/<>  [ProblemeSerializer]
    champs: anciennete_jours, cause_racine, created_at, description, id, impact, nb_tickets, reference, statut, statut_display, titre, updated_at
    statut ∈ {en_analyse, identifie, resolu}
- frontend/src/api/savApi.js :: deleteRemedeDefaillance -> /api/django/sav/remedes-defaillance/<>  [RemedeDefaillanceSerializer]
    champs: archived, id, nom, ordre
- frontend/src/api/savApi.js :: deleteReponseType -> /api/django/sav/reponses-type/<>  [ReponseTypeSerializer]
    champs: archived, canaux_autorises, corps, date_creation, id, nouveau_statut, titre
    nouveau_statut ∈ {cloture, en_cours, nouveau, planifie, resolu}
- frontend/src/api/savApi.js :: deleteWorksheetModele -> /api/django/sav/worksheet-modeles/<>  [WorksheetMaintenanceModeleSerializer]
    champs: actif, champs, date_creation, id, nom, type_ticket_applicable
    type_ticket_applicable ∈ {correctif, preventif, tous}
- frontend/src/api/savApi.js :: getCategoriesEquipement -> /api/django/sav/categories-equipement  [CategorieEquipementSerializer]
    champs: alias_email, commentaire, equipe_responsable, equipe_responsable_nom, id, nb_equipements, nom, responsable, responsable_nom
- frontend/src/api/savApi.js :: getCategoriesTicket -> /api/django/sav/categories-ticket  [CategorieTicketSerializer]
    champs: actif, id, libelle, ordre
- frontend/src/api/savApi.js :: getCausesDefaillance -> /api/django/sav/causes-defaillance  [CauseDefaillanceSerializer]
    champs: archived, id, nom, ordre
- frontend/src/api/savApi.js :: getChecklistTemplates -> /api/django/sav/checklist-templates  [MaintenanceChecklistTemplateSerializer]
    champs: actif, id, items, nom, protege
- frontend/src/api/savApi.js :: getCompatibilitesPiece -> /api/django/sav/compatibilites-piece  [CompatibilitePieceSerializer]
    champs: date_creation, id, note, piece, piece_nom, produit_equipement, produit_equipement_nom, remplace_par, remplace_par_nom
- frontend/src/api/savApi.js :: getContrats -> /api/django/sav/contrats-maintenance  [ContratMaintenanceSerializer]
    champs: a_renouveler, actif, client, client_nom, date_creation, date_debut, date_expiration, date_renouvellement, delai_intervention_heures, deplacements_inclus_an, derniere_facturation, derniere_visite, droits_restants, due, duree_mois, en_periode_grace, equipements, equipements_detail, expire, facturation_active, id, installation, notes, origine, periodicite, pieces_couvertes_pct, prestations, prix, prochaine_visite, renouvellement_du, sla_resolution_days, sla_response_days, visites_incluses_an
    periodicite ∈ {annuel, mensuel, semestriel, trimestriel}
- frontend/src/api/savApi.js :: getEquipesMaintenance -> /api/django/sav/equipes-maintenance  [EquipeMaintenanceSerializer]
    champs: actif, capacite_max_tickets_ouverts, date_creation, id, membres, membres_count, nom, responsable, responsable_nom
- frontend/src/api/savApi.js :: getProblemes -> /api/django/sav/problemes  [ProblemeSerializer]
    champs: anciennete_jours, cause_racine, created_at, description, id, impact, nb_tickets, reference, statut, statut_display, titre, updated_at
    statut ∈ {en_analyse, identifie, resolu}
- frontend/src/api/savApi.js :: getRemedesDefaillance -> /api/django/sav/remedes-defaillance  [RemedeDefaillanceSerializer]
    champs: archived, id, nom, ordre
- frontend/src/api/savApi.js :: getReponsesType -> /api/django/sav/reponses-type  [ReponseTypeSerializer]
    champs: archived, canaux_autorises, corps, date_creation, id, nouveau_statut, titre
    nouveau_statut ∈ {cloture, en_cours, nouveau, planifie, resolu}
- frontend/src/api/savApi.js :: getWorksheetModeles -> /api/django/sav/worksheet-modeles  [WorksheetMaintenanceModeleSerializer]
    champs: actif, champs, date_creation, id, nom, type_ticket_applicable
    type_ticket_applicable ∈ {correctif, preventif, tous}
- frontend/src/api/savApi.js :: saveContratOm -> /api/django/sav/contrats-maintenance/<>  [ContratMaintenanceSerializer]
    champs: a_renouveler, actif, client, client_nom, date_creation, date_debut, date_expiration, date_renouvellement, delai_intervention_heures, deplacements_inclus_an, derniere_facturation, derniere_visite, droits_restants, due, duree_mois, en_periode_grace, equipements, equipements_detail, expire, facturation_active, id, installation, notes, origine, periodicite, pieces_couvertes_pct, prestations, prix, prochaine_visite, renouvellement_du, sla_resolution_days, sla_response_days, visites_incluses_an
    periodicite ∈ {annuel, mensuel, semestriel, trimestriel}
- frontend/src/api/stockApi.js :: createCategorieFournisseur -> /api/django/stock/categories-fournisseur  [CategorieFournisseurSerializer]
    champs: archived, id, nom
- frontend/src/api/stockApi.js :: createConditionnementProduit -> /api/django/stock/conditionnements  [ConditionnementProduitSerializer]
    champs: code_barres, date_creation, facteur, id, nom, produit, produit_nom, unite_stock
- frontend/src/api/stockApi.js :: createContactFournisseur -> /api/django/stock/contacts-fournisseur  [ContactFournisseurSerializer]
    champs: email, fonction, fournisseur, id, nom, telephone
- frontend/src/api/stockApi.js :: createDocumentConformiteFournisseur -> /api/django/stock/documents-conformite-fournisseur  [DocumentConformiteFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, date_modification, est_valide, fournisseur, fournisseur_nom, id, note, obligatoire, reference, type_document, type_document_display
    type_document ∈ {arf, assurance, autre, cnss, rc}
- frontend/src/api/stockApi.js :: createDocumentFournisseur -> /api/django/stock/documents-fournisseur  [DocumentFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, dossier, est_valide, filename, id, mime, note, reference, taille, type_document, type_document_display
    type_document ∈ {assurance, attestation_cnss, attestation_fiscale, autre, rc, rib_certifie}
- frontend/src/api/stockApi.js :: createDossierOnboarding -> /api/django/stock/dossiers-onboarding-fournisseur  [DossierOnboardingFournisseurSerializer]
    champs: date_creation, date_decision, documents, fournisseur, fournisseur_nom, id, motif_rejet, note, progression, statut, statut_display, valide_par
    statut ∈ {documents_recus, en_attente, rejete, valide}
- frontend/src/api/stockApi.js :: createFicheTechnique -> /api/django/stock/fiches-techniques  [FicheTechniqueSerializer]
    champs: bat_c_rate_charge, bat_c_rate_decharge, bat_chimie, bat_dod_pct, bat_grappes_max_parallele, bat_kwh_nominal, bat_kwh_usable, bat_max_charge_kw, bat_max_decharge_kw, bat_max_modules_par_banc, bat_serie_max_modules, bat_serie_min_modules, bat_temp_max_c, bat_temp_min_c, bat_v_module, bat_v_nominal, bifacial, bifacialite_pct, cable_ame, cable_cote, cable_section_mm2, cellules_serie, date_creation, date_mise_a_jour, degradation_annee1_pct, degradation_annuelle_pct, epaisseur_mm, garantie_pct_a_10_ans, garantie_pct_a_25_ans, id, imp_a, isc_a, largeur_mm, lim_calibre_a, lim_i_max_a, lim_marques, lim_mode, lim_onduleurs_max, lim_phases, log_marques, log_onduleurs_max, log_type, longueur_mm, noct_c, ond_ac_kw, ond_bat_aucune, ond_bat_i_max_a, ond_bat_max_charge_kw, ond_bat_max_decharge_kw, ond_bat_nb_entrees, ond_bat_v_max, ond_bat_v_min, ond_compteurs_compatibles, ond_conso_nuit_w, ond_cos_phi_max, ond_cos_phi_min, ond_courbe_rendement, ond_dc_max_kwc, ond_i_max_mppt_a, ond_isc_max_mppt_a, ond_limitation_export, ond_max_parallele, ond_mppt_independants, ond_mppt_v_max, ond_mppt_v_min, ond_n_mppt, ond_phases, ond_pnom_pente_pct_c, ond_pnom_reduite_debut_c, ond_prot_dc_integrees_v, ond_relais_decouplage, ond_rendement_cec_pct, ond_rendement_euro_pct, ond_rendement_max_pct, ond_v_demarrage_v, ond_v_max_abs, opt_ac_i_max_a, opt_ac_kw, opt_ac_tension_v, opt_ac_unites_max_par_branche, opt_i_in_max_a, opt_i_out_max_a, opt_modules_max_par_chaine, opt_modules_par_optimiseur, opt_onduleurs_compatibles, opt_pmax_in_w, opt_pmax_out_w, opt_rendement_pct, opt_v_in_max, opt_v_in_min, opt_v_out_max, opt_v_out_min, opt_v_out_nominal_v, pdf, pdf_filename, pdf_mime, pdf_size, pdf_url, pmax_wc, poids_kg, pompe_diametre_ext_mm, pompe_hmt_nominale_m, pompe_i_nominal_a, pompe_immersion_min_m, pompe_nb_etages, pompe_q_nominal_m3h, pompe_rendement_pct, produit, produit_garantie, produit_marque, produit_nom, prot_calibre_a, prot_cote, prot_poles, prot_pouvoir_coupure_ka, prot_tension_v, prot_type, rendement_par_irradiance, rendement_pct, serrage_max_mm, serrage_min_mm, serrage_source, sous_chaines_par_module, struct_masse_kg_m2, struct_notice, struct_type_pose, techno_cellule, temp_coeff_isc_pct_c, temp_coeff_pmax_pct_c, temp_coeff_voc_pct_c, tolerance_pmax_max_pct, tolerance_pmax_min_pct, type_fiche, uc_w_m2k, uv_w_m3sk, var_bus_dc_redresse_v, var_i_sortie_nominal_a, var_protection_marche_a_sec, var_rendement_mppt_pct, var_v_sortie_v, var_voc_reco_max_v, var_voc_reco_min_v, vmp_v, voc_v
    bat_chimie ∈ {autre, lfp, lmo, lto, nca, nmc, plomb_agm, plomb_gel, plomb_ouvert}
    type_fiche ∈ {autre, batterie, cable, limiteur, logger, module, onduleur, optimiseur, pompe, protection, structure, variateur_pompage}
- frontend/src/api/stockApi.js :: createIncidentQualiteFournisseur -> /api/django/stock/incidents-qualite-fournisseur  [IncidentQualiteFournisseurSerializer]
    champs: bon_commande_fournisseur, cout_impact_mad, created_at, date_incident, date_resolution, declare_par, description, est_bloquant, fournisseur, fournisseur_nom, gravite, id, produit, quantite_affectee, resolu, resolu_par, retour, type_incident
    gravite ∈ {critique, majeure, mineure}
    type_incident ∈ {autre, documentation_manquante, endommage, erreur_reference, non_conforme}
- frontend/src/api/stockApi.js :: createModeleBcf -> /api/django/stock/modeles-bcf  [ModeleBonCommandeFournisseurSerializer]
    champs: date_creation, date_mise_a_jour, fournisseur, fournisseur_nom, id, lignes, nom, note
- frontend/src/api/stockApi.js :: createNomenclatureCodeBarres -> /api/django/stock/nomenclatures-code-barres  [NomenclatureCodeBarresSerializer]
    champs: actif, date_creation, date_mise_a_jour, id, nom, regles, type_nomenclature
    type_nomenclature ∈ {default, gs1}
- frontend/src/api/stockApi.js :: createPrixFournisseur -> /api/django/stock/prix-fournisseurs  [PrixFournisseurSerializer]
    champs: date_debut, date_dernier_achat, date_fin, delai_livraison_jours, fournisseur, fournisseur_nom, id, paliers, prix_achat, produit, produit_nom, ref_produit_fournisseur
- frontend/src/api/stockApi.js :: createRegleCodeBarres -> /api/django/stock/regles-code-barres  [RegleCodeBarresSerializer]
    champs: encode, est_regex, id, motif, nomenclature, priorite
    encode ∈ {emplacement, lot, produit, quantite, serie}
- frontend/src/api/stockApi.js :: deleteCategorieFournisseur -> /api/django/stock/categories-fournisseur/<>  [CategorieFournisseurSerializer]
    champs: archived, id, nom
- frontend/src/api/stockApi.js :: deleteConditionnementProduit -> /api/django/stock/conditionnements/<>  [ConditionnementProduitSerializer]
    champs: code_barres, date_creation, facteur, id, nom, produit, produit_nom, unite_stock
- frontend/src/api/stockApi.js :: deleteContactFournisseur -> /api/django/stock/contacts-fournisseur/<>  [ContactFournisseurSerializer]
    champs: email, fonction, fournisseur, id, nom, telephone
- frontend/src/api/stockApi.js :: deleteDocumentConformiteFournisseur -> /api/django/stock/documents-conformite-fournisseur/<>  [DocumentConformiteFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, date_modification, est_valide, fournisseur, fournisseur_nom, id, note, obligatoire, reference, type_document, type_document_display
    type_document ∈ {arf, assurance, autre, cnss, rc}
- frontend/src/api/stockApi.js :: deleteFicheTechnique -> /api/django/stock/fiches-techniques/<>  [FicheTechniqueSerializer]
    champs: bat_c_rate_charge, bat_c_rate_decharge, bat_chimie, bat_dod_pct, bat_grappes_max_parallele, bat_kwh_nominal, bat_kwh_usable, bat_max_charge_kw, bat_max_decharge_kw, bat_max_modules_par_banc, bat_serie_max_modules, bat_serie_min_modules, bat_temp_max_c, bat_temp_min_c, bat_v_module, bat_v_nominal, bifacial, bifacialite_pct, cable_ame, cable_cote, cable_section_mm2, cellules_serie, date_creation, date_mise_a_jour, degradation_annee1_pct, degradation_annuelle_pct, epaisseur_mm, garantie_pct_a_10_ans, garantie_pct_a_25_ans, id, imp_a, isc_a, largeur_mm, lim_calibre_a, lim_i_max_a, lim_marques, lim_mode, lim_onduleurs_max, lim_phases, log_marques, log_onduleurs_max, log_type, longueur_mm, noct_c, ond_ac_kw, ond_bat_aucune, ond_bat_i_max_a, ond_bat_max_charge_kw, ond_bat_max_decharge_kw, ond_bat_nb_entrees, ond_bat_v_max, ond_bat_v_min, ond_compteurs_compatibles, ond_conso_nuit_w, ond_cos_phi_max, ond_cos_phi_min, ond_courbe_rendement, ond_dc_max_kwc, ond_i_max_mppt_a, ond_isc_max_mppt_a, ond_limitation_export, ond_max_parallele, ond_mppt_independants, ond_mppt_v_max, ond_mppt_v_min, ond_n_mppt, ond_phases, ond_pnom_pente_pct_c, ond_pnom_reduite_debut_c, ond_prot_dc_integrees_v, ond_relais_decouplage, ond_rendement_cec_pct, ond_rendement_euro_pct, ond_rendement_max_pct, ond_v_demarrage_v, ond_v_max_abs, opt_ac_i_max_a, opt_ac_kw, opt_ac_tension_v, opt_ac_unites_max_par_branche, opt_i_in_max_a, opt_i_out_max_a, opt_modules_max_par_chaine, opt_modules_par_optimiseur, opt_onduleurs_compatibles, opt_pmax_in_w, opt_pmax_out_w, opt_rendement_pct, opt_v_in_max, opt_v_in_min, opt_v_out_max, opt_v_out_min, opt_v_out_nominal_v, pdf, pdf_filename, pdf_mime, pdf_size, pdf_url, pmax_wc, poids_kg, pompe_diametre_ext_mm, pompe_hmt_nominale_m, pompe_i_nominal_a, pompe_immersion_min_m, pompe_nb_etages, pompe_q_nominal_m3h, pompe_rendement_pct, produit, produit_garantie, produit_marque, produit_nom, prot_calibre_a, prot_cote, prot_poles, prot_pouvoir_coupure_ka, prot_tension_v, prot_type, rendement_par_irradiance, rendement_pct, serrage_max_mm, serrage_min_mm, serrage_source, sous_chaines_par_module, struct_masse_kg_m2, struct_notice, struct_type_pose, techno_cellule, temp_coeff_isc_pct_c, temp_coeff_pmax_pct_c, temp_coeff_voc_pct_c, tolerance_pmax_max_pct, tolerance_pmax_min_pct, type_fiche, uc_w_m2k, uv_w_m3sk, var_bus_dc_redresse_v, var_i_sortie_nominal_a, var_protection_marche_a_sec, var_rendement_mppt_pct, var_v_sortie_v, var_voc_reco_max_v, var_voc_reco_min_v, vmp_v, voc_v
    bat_chimie ∈ {autre, lfp, lmo, lto, nca, nmc, plomb_agm, plomb_gel, plomb_ouvert}
    type_fiche ∈ {autre, batterie, cable, limiteur, logger, module, onduleur, optimiseur, pompe, protection, structure, variateur_pompage}
- frontend/src/api/stockApi.js :: deleteModeleBcf -> /api/django/stock/modeles-bcf/<>  [ModeleBonCommandeFournisseurSerializer]
    champs: date_creation, date_mise_a_jour, fournisseur, fournisseur_nom, id, lignes, nom, note
- frontend/src/api/stockApi.js :: deleteNomenclatureCodeBarres -> /api/django/stock/nomenclatures-code-barres/<>  [NomenclatureCodeBarresSerializer]
    champs: actif, date_creation, date_mise_a_jour, id, nom, regles, type_nomenclature
    type_nomenclature ∈ {default, gs1}
- frontend/src/api/stockApi.js :: deletePrixFournisseur -> /api/django/stock/prix-fournisseurs/<>  [PrixFournisseurSerializer]
    champs: date_debut, date_dernier_achat, date_fin, delai_livraison_jours, fournisseur, fournisseur_nom, id, paliers, prix_achat, produit, produit_nom, ref_produit_fournisseur
- frontend/src/api/stockApi.js :: deleteRegleCodeBarres -> /api/django/stock/regles-code-barres/<>  [RegleCodeBarresSerializer]
    champs: encode, est_regex, id, motif, nomenclature, priorite
    encode ∈ {emplacement, lot, produit, quantite, serie}
- frontend/src/api/stockApi.js :: getCatalogueAchat -> /api/django/stock/catalogue-achat  [CatalogueAchatSerializer]
    champs: categorie, categorie_nom, fournisseur_prefere, fournisseur_prefere_nom, id, nom, prix_achat_dernier, sku
- frontend/src/api/stockApi.js :: getCategoriesFournisseur -> /api/django/stock/categories-fournisseur  [CategorieFournisseurSerializer]
    champs: archived, id, nom
- frontend/src/api/stockApi.js :: getConditionnementsProduit -> /api/django/stock/conditionnements  [ConditionnementProduitSerializer]
    champs: code_barres, date_creation, facteur, id, nom, produit, produit_nom, unite_stock
- frontend/src/api/stockApi.js :: getContactsFournisseurDe -> /api/django/stock/contacts-fournisseur  [ContactFournisseurSerializer]
    champs: email, fonction, fournisseur, id, nom, telephone
- frontend/src/api/stockApi.js :: getDocumentsConformiteFournisseur -> /api/django/stock/documents-conformite-fournisseur  [DocumentConformiteFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, date_modification, est_valide, fournisseur, fournisseur_nom, id, note, obligatoire, reference, type_document, type_document_display
    type_document ∈ {arf, assurance, autre, cnss, rc}
- frontend/src/api/stockApi.js :: getFichesTechniques -> /api/django/stock/fiches-techniques  [FicheTechniqueSerializer]
    champs: bat_c_rate_charge, bat_c_rate_decharge, bat_chimie, bat_dod_pct, bat_grappes_max_parallele, bat_kwh_nominal, bat_kwh_usable, bat_max_charge_kw, bat_max_decharge_kw, bat_max_modules_par_banc, bat_serie_max_modules, bat_serie_min_modules, bat_temp_max_c, bat_temp_min_c, bat_v_module, bat_v_nominal, bifacial, bifacialite_pct, cable_ame, cable_cote, cable_section_mm2, cellules_serie, date_creation, date_mise_a_jour, degradation_annee1_pct, degradation_annuelle_pct, epaisseur_mm, garantie_pct_a_10_ans, garantie_pct_a_25_ans, id, imp_a, isc_a, largeur_mm, lim_calibre_a, lim_i_max_a, lim_marques, lim_mode, lim_onduleurs_max, lim_phases, log_marques, log_onduleurs_max, log_type, longueur_mm, noct_c, ond_ac_kw, ond_bat_aucune, ond_bat_i_max_a, ond_bat_max_charge_kw, ond_bat_max_decharge_kw, ond_bat_nb_entrees, ond_bat_v_max, ond_bat_v_min, ond_compteurs_compatibles, ond_conso_nuit_w, ond_cos_phi_max, ond_cos_phi_min, ond_courbe_rendement, ond_dc_max_kwc, ond_i_max_mppt_a, ond_isc_max_mppt_a, ond_limitation_export, ond_max_parallele, ond_mppt_independants, ond_mppt_v_max, ond_mppt_v_min, ond_n_mppt, ond_phases, ond_pnom_pente_pct_c, ond_pnom_reduite_debut_c, ond_prot_dc_integrees_v, ond_relais_decouplage, ond_rendement_cec_pct, ond_rendement_euro_pct, ond_rendement_max_pct, ond_v_demarrage_v, ond_v_max_abs, opt_ac_i_max_a, opt_ac_kw, opt_ac_tension_v, opt_ac_unites_max_par_branche, opt_i_in_max_a, opt_i_out_max_a, opt_modules_max_par_chaine, opt_modules_par_optimiseur, opt_onduleurs_compatibles, opt_pmax_in_w, opt_pmax_out_w, opt_rendement_pct, opt_v_in_max, opt_v_in_min, opt_v_out_max, opt_v_out_min, opt_v_out_nominal_v, pdf, pdf_filename, pdf_mime, pdf_size, pdf_url, pmax_wc, poids_kg, pompe_diametre_ext_mm, pompe_hmt_nominale_m, pompe_i_nominal_a, pompe_immersion_min_m, pompe_nb_etages, pompe_q_nominal_m3h, pompe_rendement_pct, produit, produit_garantie, produit_marque, produit_nom, prot_calibre_a, prot_cote, prot_poles, prot_pouvoir_coupure_ka, prot_tension_v, prot_type, rendement_par_irradiance, rendement_pct, serrage_max_mm, serrage_min_mm, serrage_source, sous_chaines_par_module, struct_masse_kg_m2, struct_notice, struct_type_pose, techno_cellule, temp_coeff_isc_pct_c, temp_coeff_pmax_pct_c, temp_coeff_voc_pct_c, tolerance_pmax_max_pct, tolerance_pmax_min_pct, type_fiche, uc_w_m2k, uv_w_m3sk, var_bus_dc_redresse_v, var_i_sortie_nominal_a, var_protection_marche_a_sec, var_rendement_mppt_pct, var_v_sortie_v, var_voc_reco_max_v, var_voc_reco_min_v, vmp_v, voc_v
    bat_chimie ∈ {autre, lfp, lmo, lto, nca, nmc, plomb_agm, plomb_gel, plomb_ouvert}
    type_fiche ∈ {autre, batterie, cable, limiteur, logger, module, onduleur, optimiseur, pompe, protection, structure, variateur_pompage}
- frontend/src/api/stockApi.js :: getIncidentsQualiteFournisseurDe -> /api/django/stock/incidents-qualite-fournisseur  [IncidentQualiteFournisseurSerializer]
    champs: bon_commande_fournisseur, cout_impact_mad, created_at, date_incident, date_resolution, declare_par, description, est_bloquant, fournisseur, fournisseur_nom, gravite, id, produit, quantite_affectee, resolu, resolu_par, retour, type_incident
    gravite ∈ {critique, majeure, mineure}
    type_incident ∈ {autre, documentation_manquante, endommage, erreur_reference, non_conforme}
- frontend/src/api/stockApi.js :: getInventairesAnnuels -> /api/django/stock/inventaires-annuels  [InventaireAnnuelSerializer]
    champs: date_creation, date_reference, donnees, exercice, id, nb_lignes, total_valeur
- frontend/src/api/stockApi.js :: getKits -> /api/django/stock/kits  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/api/stockApi.js :: getLotsEntrepot -> /api/django/stock/lots-entrepot  [LotEntrepotSerializer]
    champs: date_creation, date_modification, date_peremption, emplacement, emplacement_nom, est_perime, id, numero_lot, produit, produit_nom, quantite_recue, quantite_restante, reference_reception
- frontend/src/api/stockApi.js :: getModeleBcf -> /api/django/stock/modeles-bcf/<>  [ModeleBonCommandeFournisseurSerializer]
    champs: date_creation, date_mise_a_jour, fournisseur, fournisseur_nom, id, lignes, nom, note
- frontend/src/api/stockApi.js :: getModelesBcf -> /api/django/stock/modeles-bcf  [ModeleBonCommandeFournisseurSerializer]
    champs: date_creation, date_mise_a_jour, fournisseur, fournisseur_nom, id, lignes, nom, note
- frontend/src/api/stockApi.js :: getNomenclaturesCodeBarres -> /api/django/stock/nomenclatures-code-barres  [NomenclatureCodeBarresSerializer]
    champs: actif, date_creation, date_mise_a_jour, id, nom, regles, type_nomenclature
    type_nomenclature ∈ {default, gs1}
- frontend/src/api/stockApi.js :: updateCategorieFournisseur -> /api/django/stock/categories-fournisseur/<>  [CategorieFournisseurSerializer]
    champs: archived, id, nom
- frontend/src/api/stockApi.js :: updateConditionnementProduit -> /api/django/stock/conditionnements/<>  [ConditionnementProduitSerializer]
    champs: code_barres, date_creation, facteur, id, nom, produit, produit_nom, unite_stock
- frontend/src/api/stockApi.js :: updateContactFournisseur -> /api/django/stock/contacts-fournisseur/<>  [ContactFournisseurSerializer]
    champs: email, fonction, fournisseur, id, nom, telephone
- frontend/src/api/stockApi.js :: updateDocumentConformiteFournisseur -> /api/django/stock/documents-conformite-fournisseur/<>  [DocumentConformiteFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, date_modification, est_valide, fournisseur, fournisseur_nom, id, note, obligatoire, reference, type_document, type_document_display
    type_document ∈ {arf, assurance, autre, cnss, rc}
- frontend/src/api/stockApi.js :: updateDocumentFournisseur -> /api/django/stock/documents-fournisseur/<>  [DocumentFournisseurSerializer]
    champs: date_creation, date_emission, date_expiration, dossier, est_valide, filename, id, mime, note, reference, taille, type_document, type_document_display
    type_document ∈ {assurance, attestation_cnss, attestation_fiscale, autre, rc, rib_certifie}
- frontend/src/api/stockApi.js :: updateFicheTechnique -> /api/django/stock/fiches-techniques/<>  [FicheTechniqueSerializer]
    champs: bat_c_rate_charge, bat_c_rate_decharge, bat_chimie, bat_dod_pct, bat_grappes_max_parallele, bat_kwh_nominal, bat_kwh_usable, bat_max_charge_kw, bat_max_decharge_kw, bat_max_modules_par_banc, bat_serie_max_modules, bat_serie_min_modules, bat_temp_max_c, bat_temp_min_c, bat_v_module, bat_v_nominal, bifacial, bifacialite_pct, cable_ame, cable_cote, cable_section_mm2, cellules_serie, date_creation, date_mise_a_jour, degradation_annee1_pct, degradation_annuelle_pct, epaisseur_mm, garantie_pct_a_10_ans, garantie_pct_a_25_ans, id, imp_a, isc_a, largeur_mm, lim_calibre_a, lim_i_max_a, lim_marques, lim_mode, lim_onduleurs_max, lim_phases, log_marques, log_onduleurs_max, log_type, longueur_mm, noct_c, ond_ac_kw, ond_bat_aucune, ond_bat_i_max_a, ond_bat_max_charge_kw, ond_bat_max_decharge_kw, ond_bat_nb_entrees, ond_bat_v_max, ond_bat_v_min, ond_compteurs_compatibles, ond_conso_nuit_w, ond_cos_phi_max, ond_cos_phi_min, ond_courbe_rendement, ond_dc_max_kwc, ond_i_max_mppt_a, ond_isc_max_mppt_a, ond_limitation_export, ond_max_parallele, ond_mppt_independants, ond_mppt_v_max, ond_mppt_v_min, ond_n_mppt, ond_phases, ond_pnom_pente_pct_c, ond_pnom_reduite_debut_c, ond_prot_dc_integrees_v, ond_relais_decouplage, ond_rendement_cec_pct, ond_rendement_euro_pct, ond_rendement_max_pct, ond_v_demarrage_v, ond_v_max_abs, opt_ac_i_max_a, opt_ac_kw, opt_ac_tension_v, opt_ac_unites_max_par_branche, opt_i_in_max_a, opt_i_out_max_a, opt_modules_max_par_chaine, opt_modules_par_optimiseur, opt_onduleurs_compatibles, opt_pmax_in_w, opt_pmax_out_w, opt_rendement_pct, opt_v_in_max, opt_v_in_min, opt_v_out_max, opt_v_out_min, opt_v_out_nominal_v, pdf, pdf_filename, pdf_mime, pdf_size, pdf_url, pmax_wc, poids_kg, pompe_diametre_ext_mm, pompe_hmt_nominale_m, pompe_i_nominal_a, pompe_immersion_min_m, pompe_nb_etages, pompe_q_nominal_m3h, pompe_rendement_pct, produit, produit_garantie, produit_marque, produit_nom, prot_calibre_a, prot_cote, prot_poles, prot_pouvoir_coupure_ka, prot_tension_v, prot_type, rendement_par_irradiance, rendement_pct, serrage_max_mm, serrage_min_mm, serrage_source, sous_chaines_par_module, struct_masse_kg_m2, struct_notice, struct_type_pose, techno_cellule, temp_coeff_isc_pct_c, temp_coeff_pmax_pct_c, temp_coeff_voc_pct_c, tolerance_pmax_max_pct, tolerance_pmax_min_pct, type_fiche, uc_w_m2k, uv_w_m3sk, var_bus_dc_redresse_v, var_i_sortie_nominal_a, var_protection_marche_a_sec, var_rendement_mppt_pct, var_v_sortie_v, var_voc_reco_max_v, var_voc_reco_min_v, vmp_v, voc_v
    bat_chimie ∈ {autre, lfp, lmo, lto, nca, nmc, plomb_agm, plomb_gel, plomb_ouvert}
    type_fiche ∈ {autre, batterie, cable, limiteur, logger, module, onduleur, optimiseur, pompe, protection, structure, variateur_pompage}
- frontend/src/api/stockApi.js :: updateIncidentQualiteFournisseur -> /api/django/stock/incidents-qualite-fournisseur/<>  [IncidentQualiteFournisseurSerializer]
    champs: bon_commande_fournisseur, cout_impact_mad, created_at, date_incident, date_resolution, declare_par, description, est_bloquant, fournisseur, fournisseur_nom, gravite, id, produit, quantite_affectee, resolu, resolu_par, retour, type_incident
    gravite ∈ {critique, majeure, mineure}
    type_incident ∈ {autre, documentation_manquante, endommage, erreur_reference, non_conforme}
- frontend/src/api/stockApi.js :: updateModeleBcf -> /api/django/stock/modeles-bcf/<>  [ModeleBonCommandeFournisseurSerializer]
    champs: date_creation, date_mise_a_jour, fournisseur, fournisseur_nom, id, lignes, nom, note
- frontend/src/api/stockApi.js :: updateNomenclatureCodeBarres -> /api/django/stock/nomenclatures-code-barres/<>  [NomenclatureCodeBarresSerializer]
    champs: actif, date_creation, date_mise_a_jour, id, nom, regles, type_nomenclature
    type_nomenclature ∈ {default, gs1}
- frontend/src/api/stockApi.js :: updatePrixFournisseur -> /api/django/stock/prix-fournisseurs/<>  [PrixFournisseurSerializer]
    champs: date_debut, date_dernier_achat, date_fin, delai_livraison_jours, fournisseur, fournisseur_nom, id, paliers, prix_achat, produit, produit_nom, ref_produit_fournisseur
- frontend/src/api/stockApi.js :: updateRegleCodeBarres -> /api/django/stock/regles-code-barres/<>  [RegleCodeBarresSerializer]
    champs: encode, est_regex, id, motif, nomenclature, priorite
    encode ∈ {emplacement, lot, produit, quantite, serie}
- frontend/src/api/stockApi.js :: uploadFicheTechniquePdf -> /api/django/stock/fiches-techniques/<>  [FicheTechniqueSerializer]
    champs: bat_c_rate_charge, bat_c_rate_decharge, bat_chimie, bat_dod_pct, bat_grappes_max_parallele, bat_kwh_nominal, bat_kwh_usable, bat_max_charge_kw, bat_max_decharge_kw, bat_max_modules_par_banc, bat_serie_max_modules, bat_serie_min_modules, bat_temp_max_c, bat_temp_min_c, bat_v_module, bat_v_nominal, bifacial, bifacialite_pct, cable_ame, cable_cote, cable_section_mm2, cellules_serie, date_creation, date_mise_a_jour, degradation_annee1_pct, degradation_annuelle_pct, epaisseur_mm, garantie_pct_a_10_ans, garantie_pct_a_25_ans, id, imp_a, isc_a, largeur_mm, lim_calibre_a, lim_i_max_a, lim_marques, lim_mode, lim_onduleurs_max, lim_phases, log_marques, log_onduleurs_max, log_type, longueur_mm, noct_c, ond_ac_kw, ond_bat_aucune, ond_bat_i_max_a, ond_bat_max_charge_kw, ond_bat_max_decharge_kw, ond_bat_nb_entrees, ond_bat_v_max, ond_bat_v_min, ond_compteurs_compatibles, ond_conso_nuit_w, ond_cos_phi_max, ond_cos_phi_min, ond_courbe_rendement, ond_dc_max_kwc, ond_i_max_mppt_a, ond_isc_max_mppt_a, ond_limitation_export, ond_max_parallele, ond_mppt_independants, ond_mppt_v_max, ond_mppt_v_min, ond_n_mppt, ond_phases, ond_pnom_pente_pct_c, ond_pnom_reduite_debut_c, ond_prot_dc_integrees_v, ond_relais_decouplage, ond_rendement_cec_pct, ond_rendement_euro_pct, ond_rendement_max_pct, ond_v_demarrage_v, ond_v_max_abs, opt_ac_i_max_a, opt_ac_kw, opt_ac_tension_v, opt_ac_unites_max_par_branche, opt_i_in_max_a, opt_i_out_max_a, opt_modules_max_par_chaine, opt_modules_par_optimiseur, opt_onduleurs_compatibles, opt_pmax_in_w, opt_pmax_out_w, opt_rendement_pct, opt_v_in_max, opt_v_in_min, opt_v_out_max, opt_v_out_min, opt_v_out_nominal_v, pdf, pdf_filename, pdf_mime, pdf_size, pdf_url, pmax_wc, poids_kg, pompe_diametre_ext_mm, pompe_hmt_nominale_m, pompe_i_nominal_a, pompe_immersion_min_m, pompe_nb_etages, pompe_q_nominal_m3h, pompe_rendement_pct, produit, produit_garantie, produit_marque, produit_nom, prot_calibre_a, prot_cote, prot_poles, prot_pouvoir_coupure_ka, prot_tension_v, prot_type, rendement_par_irradiance, rendement_pct, serrage_max_mm, serrage_min_mm, serrage_source, sous_chaines_par_module, struct_masse_kg_m2, struct_notice, struct_type_pose, techno_cellule, temp_coeff_isc_pct_c, temp_coeff_pmax_pct_c, temp_coeff_voc_pct_c, tolerance_pmax_max_pct, tolerance_pmax_min_pct, type_fiche, uc_w_m2k, uv_w_m3sk, var_bus_dc_redresse_v, var_i_sortie_nominal_a, var_protection_marche_a_sec, var_rendement_mppt_pct, var_v_sortie_v, var_voc_reco_max_v, var_voc_reco_min_v, vmp_v, voc_v
    bat_chimie ∈ {autre, lfp, lmo, lto, nca, nmc, plomb_agm, plomb_gel, plomb_ouvert}
    type_fiche ∈ {autre, batterie, cable, limiteur, logger, module, onduleur, optimiseur, pompe, protection, structure, variateur_pompage}
- frontend/src/api/uxviewsApi.js :: createFavori -> /api/django/uxviews/favoris  [FavoriUtilisateurSerializer]
    champs: created_at, id, libelle, modele, object_id, ordre, owner, updated_at
- frontend/src/api/uxviewsApi.js :: deleteFavori -> /api/django/uxviews/favoris/<>  [FavoriUtilisateurSerializer]
    champs: created_at, id, libelle, modele, object_id, ordre, owner, updated_at
- frontend/src/api/uxviewsApi.js :: listFavoris -> /api/django/uxviews/favoris  [FavoriUtilisateurSerializer]
    champs: created_at, id, libelle, modele, object_id, ordre, owner, updated_at
- frontend/src/api/ventesApi.js :: createListePrix -> /api/django/ventes/listes-prix  [ListePrixSerializer]
    champs: archived, company, created_at, date_debut, date_fin, devise, est_active, id, lignes, nom, regles
- frontend/src/api/ventesApi.js :: createPlanCommission -> /api/django/ventes/plans-commission  [PlanCommissionSerializer]
    champs: actif, base, base_display, created_at, id, montant_par_kwc, owner, owner_nom, paliers, taux_pct
    base ∈ {ca_devis_signe, marge_interne, par_kwc}
- frontend/src/api/ventesApi.js :: deleteListePrix -> /api/django/ventes/listes-prix/<>  [ListePrixSerializer]
    champs: archived, company, created_at, date_debut, date_fin, devise, est_active, id, lignes, nom, regles
- frontend/src/api/ventesApi.js :: deleteNiveauRelance -> /api/django/ventes/niveaux-relance/<>  [FollowupLevelSerializer]
    champs: canal, delai_jours, frais_fixes, id, message, nom, ordre, taux_interet_annuel
    canal ∈ {appel, courrier, email, whatsapp}
- frontend/src/api/ventesApi.js :: deletePlanCommission -> /api/django/ventes/plans-commission/<>  [PlanCommissionSerializer]
    champs: actif, base, base_display, created_at, id, montant_par_kwc, owner, owner_nom, paliers, taux_pct
    base ∈ {ca_devis_signe, marge_interne, par_kwc}
- frontend/src/api/ventesApi.js :: getListePrix -> /api/django/ventes/listes-prix/<>  [ListePrixSerializer]
    champs: archived, company, created_at, date_debut, date_fin, devise, est_active, id, lignes, nom, regles
- frontend/src/api/ventesApi.js :: getListesPrix -> /api/django/ventes/listes-prix  [ListePrixSerializer]
    champs: archived, company, created_at, date_debut, date_fin, devise, est_active, id, lignes, nom, regles
- frontend/src/api/ventesApi.js :: getNiveauxRelance -> /api/django/ventes/niveaux-relance  [FollowupLevelSerializer]
    champs: canal, delai_jours, frais_fixes, id, message, nom, ordre, taux_interet_annuel
    canal ∈ {appel, courrier, email, whatsapp}
- frontend/src/api/ventesApi.js :: getPlansCommission -> /api/django/ventes/plans-commission  [PlanCommissionSerializer]
    champs: actif, base, base_display, created_at, id, montant_par_kwc, owner, owner_nom, paliers, taux_pct
    base ∈ {ca_devis_signe, marge_interne, par_kwc}
- frontend/src/api/ventesApi.js :: patchListePrix -> /api/django/ventes/listes-prix/<>  [ListePrixSerializer]
    champs: archived, company, created_at, date_debut, date_fin, devise, est_active, id, lignes, nom, regles
- frontend/src/api/ventesApi.js :: updatePlanCommission -> /api/django/ventes/plans-commission/<>  [PlanCommissionSerializer]
    champs: actif, base, base_display, created_at, id, montant_par_kwc, owner, owner_nom, paliers, taux_pct
    base ∈ {ca_devis_signe, marge_interne, par_kwc}
- frontend/src/features/adminops/adminopsApi.js :: listPackages -> /api/django/adminops/config-packages  [ConfigPackageSerializer]
    champs: contenu, contenu_purge, cree_par, date_creation, id, nom, version
- frontend/src/features/adminops/adminopsApi.js :: listSandbox -> /api/django/adminops/sandbox  [SandboxEnvironmentSerializer]
    champs: cree_par, date_creation, date_expiration, erreur, id, prolongations_count, sandbox_company, statut
    statut ∈ {echec, en_creation, expire, pret}
- frontend/src/features/adsengine/adsengineApi.js :: allDecisions -> /api/django/adsengine/decisions  [DecisionLogSerializer]
    champs: action, allocations, created_at, experiment, id, inputs, posteriors, summary_fr, updated_at
- frontend/src/features/adsengine/adsengineApi.js :: armStats -> /api/django/adsengine/stats-bras  [ArmDailyStatSerializer]
    champs: arm, clicks, conversations, created_at, date, id, impressions, spend, updated_at
- frontend/src/features/adsengine/adsengineApi.js :: arms -> /api/django/adsengine/bras  [ExperimentArmSerializer]
    champs: ad_id, created_at, creative_asset, experiment, hook_id, id, is_active, label, updated_at, visual_id
- frontend/src/features/adsengine/adsengineApi.js :: create -> /api/django/adsengine/regles  [RulePolicySerializer]
    champs: cadence_hours, conditions, cooldown_hours, created_at, dry_run, enabled, id, last_evaluated_at, last_result, mode, params, template_key, threshold_currency, updated_at
    mode ∈ {auto, propose}
- frontend/src/features/adsengine/adsengineApi.js :: log -> /api/django/adsengine/actions  [EngineActionSerializer]
    champs: applied_at, approved_by, auto, created_at, error, id, kind, payload, proposed_by, reason_fr, result, status, updated_at
    kind ∈ {create_ad, create_adset, create_campaign, edit_copy, pause, rebalance_budget, rename, rotate_creative, set_spend_cap}
    status ∈ {appliquee, approuvee, echouee, proposee, rejetee}
- frontend/src/features/adsengine/adsengineApi.js :: nodes -> /api/django/adsengine/noeuds-hypothese  [AssumptionNodeSerializer]
    champs: alpha, alpha0, beta, beta0, classe, created_at, dead_branch, demi_vie_semaines, enjeux_s, enonce_fr, id, invalidation_links, last_tested_at, parent, pertinence_r, statut, tags_saison, updated_at
    classe ∈ {angle, audience_structure, creatif}
    statut ∈ {assumed, retired, stale, testing, validated}
- frontend/src/features/adsengine/adsengineApi.js :: pending -> /api/django/adsengine/actions  [EngineActionSerializer]
    champs: applied_at, approved_by, auto, created_at, error, id, kind, payload, proposed_by, reason_fr, result, status, updated_at
    kind ∈ {create_ad, create_adset, create_campaign, edit_copy, pause, rebalance_budget, rename, rotate_creative, set_spend_cap}
    status ∈ {appliquee, approuvee, echouee, proposee, rejetee}
- frontend/src/features/adsengine/adsengineApi.js :: rawItems -> /api/django/adsengine/backlog-creatif  [CreativeBacklogItemSerializer]
    champs: asset, batch, created_at, earliest_date, id, seasonal_tag, source, status, target_campaign, updated_at
    source ∈ {manuel, recombinaison}
    status ∈ {en_file, programme, publie, retire}
- frontend/src/features/stock/api/entrepotCasiersApi.js :: createSeuil -> /api/django/stock/seuils-reappro-casier  [SeuilReapproCasierSerializer]
    champs: actif, bin, bin_code, created_at, id, produit, quantite_cible, seuil
- frontend/src/features/stock/api/entrepotCasiersApi.js :: deleteSeuil -> /api/django/stock/seuils-reappro-casier/<>  [SeuilReapproCasierSerializer]
    champs: actif, bin, bin_code, created_at, id, produit, quantite_cible, seuil
- frontend/src/features/stock/api/entrepotCasiersApi.js :: listCasiers -> /api/django/installations/bin-locations  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/features/stock/api/entrepotCasiersApi.js :: listSeuils -> /api/django/stock/seuils-reappro-casier  [SeuilReapproCasierSerializer]
    champs: actif, bin, bin_code, created_at, id, produit, quantite_cible, seuil
- frontend/src/features/stock/api/entrepotCasiersApi.js :: listTaches -> /api/django/stock/taches-reappro-interne  [TacheReapproInterneSerializer]
    champs: bin_cible, bin_cible_code, bin_source, bin_source_code, created_at, id, note, produit, quantite, statut
    statut ∈ {a_faire, annulee, faite}
- frontend/src/features/stock/api/entrepotCasiersApi.js :: updateSeuil -> /api/django/stock/seuils-reappro-casier/<>  [SeuilReapproCasierSerializer]
    champs: actif, bin, bin_code, created_at, id, produit, quantite_cible, seuil
- frontend/src/features/stock/api/expeditionsApi.js :: listCasiers -> /api/django/installations/bin-locations  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/features/stock/api/expeditionsApi.js :: listClients -> /api/django/crm/clients  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/features/stock/api/kitsApi.js :: creerKit -> /api/django/stock/kits  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/features/stock/api/kitsApi.js :: getKit -> /api/django/stock/kits/<>  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/features/stock/api/kitsApi.js :: listKits -> /api/django/stock/kits  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/features/stock/api/kitsApi.js :: modifierKit -> /api/django/stock/kits/<>  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/features/stock/api/kitsApi.js :: supprimerKit -> /api/django/stock/kits/<>  [KitProduitSerializer]
    champs: composants, date_creation, date_mise_a_jour, description, disponibilite_potentielle, id, is_archived, nb_composants, nom, sku
- frontend/src/features/stock/api/negoceApi.js :: listClients -> /api/django/crm/clients  [ClientSerializer]
    champs: adresse, adresse_siege, anonymized_at, avertissement_bloquant, avertissement_vente, cin, code_parrainage, company, contact_fonction, contact_nom, created_by, created_by_nom, custom_data, date_creation, date_modification, delai_paiement_jours, derniere_alerte_dormance, devis_count, email, exemple, fin_de_mois, ice, id, identite_entreprise, if_fiscal, is_anonymized, langue_document, liste_prix, ne_plus_contacter, nom, parent, plafond_credit, prenom, raison_sociale_a_confirmer, rc, releve_mensuel_auto, telephone, tiers, total_facture_ttc, total_paye, tva_recuperable, type_client
    langue_document ∈ {ar, fr}
    tva_recuperable ∈ {ne_sait_pas, non, oui}
    type_client ∈ {entreprise, particulier}
- frontend/src/features/stock/api/portailsTiersApi.js :: generer -> /api/django/stock/portails-tiers  [PortailTiersTokenSerializer]
    champs: created_at, est_valide, expires_at, id, last_used_at, lien_public, revoked, tiers_nom, token
- frontend/src/features/stock/api/portailsTiersApi.js :: list -> /api/django/stock/portails-tiers  [PortailTiersTokenSerializer]
    champs: created_at, est_valide, expires_at, id, last_used_at, lien_public, revoked, tiers_nom, token
- frontend/src/features/stock/api/portailsTiersApi.js :: revoquer -> /api/django/stock/portails-tiers/<>  [PortailTiersTokenSerializer]
    champs: created_at, est_valide, expires_at, id, last_used_at, lien_public, revoked, tiers_nom, token
- frontend/src/features/stock/api/quaisApi.js :: annulerRendezVous -> /api/django/stock/rendez-vous-transporteur/<>  [RendezVousTransporteurSerializer]
    champs: bon_commande, bon_commande_reference, chauffeur_nom, date_arrivee, date_heure_debut, date_heure_fin, fournisseur, fournisseur_nom, id, immatriculation, note, quai, quai_nom, reference_livraison, statut, transporteur, transporteur_nom
    statut ∈ {annule, arrive, en_cours, no_show, planifie, termine}
- frontend/src/features/stock/api/quaisApi.js :: creerRendezVous -> /api/django/stock/rendez-vous-transporteur  [RendezVousTransporteurSerializer]
    champs: bon_commande, bon_commande_reference, chauffeur_nom, date_arrivee, date_heure_debut, date_heure_fin, fournisseur, fournisseur_nom, id, immatriculation, note, quai, quai_nom, reference_livraison, statut, transporteur, transporteur_nom
    statut ∈ {annule, arrive, en_cours, no_show, planifie, termine}
- frontend/src/features/stock/api/quaisApi.js :: listQuais -> /api/django/stock/quais  [QuaiSerializer]
    champs: actif, emplacement, emplacement_nom, id, nom, type_quai
    type_quai ∈ {expedition, mixte, reception}
- frontend/src/features/stock/api/quaisApi.js :: listRendezVous -> /api/django/stock/rendez-vous-transporteur  [RendezVousTransporteurSerializer]
    champs: bon_commande, bon_commande_reference, chauffeur_nom, date_arrivee, date_heure_debut, date_heure_fin, fournisseur, fournisseur_nom, id, immatriculation, note, quai, quai_nom, reference_livraison, statut, transporteur, transporteur_nom
    statut ∈ {annule, arrive, en_cours, no_show, planifie, termine}
- frontend/src/features/stock/api/qualiteApi.js :: creerHazmat -> /api/django/stock/casiers-hazmat  [CompatibiliteHazmatCasierSerializer]
    champs: bin, bin_code, classe_danger, created_at, id
- frontend/src/features/stock/api/qualiteApi.js :: creerPlan -> /api/django/stock/plans-echantillonnage  [PlanEchantillonnageSerializer]
    champs: actif, categorie, categorie_nom, created_at, id, note, taux_echantillon_pct, updated_at
- frontend/src/features/stock/api/qualiteApi.js :: declarerRappel -> /api/django/stock/alertes-rappel  [AlerteRappelSerializer]
    champs: blocages, created_at, date_cloture, date_declenchement, declenchee_par, id, lot, motif, numero_lot, produit, produit_nom, statut, updated_at
    statut ∈ {clos, en_cours}
- frontend/src/features/stock/api/qualiteApi.js :: listCasiers -> /api/django/installations/bin-locations  [BinLocationSerializer]
    champs: affectations, allee, archived, casier, categorie, categorie_nom, code, created_by, date_creation, date_modification, emplacement, emplacement_nom, id, note, ordre, zone
- frontend/src/features/stock/api/qualiteApi.js :: listHazmat -> /api/django/stock/casiers-hazmat  [CompatibiliteHazmatCasierSerializer]
    champs: bin, bin_code, classe_danger, created_at, id
- frontend/src/features/stock/api/qualiteApi.js :: listPlans -> /api/django/stock/plans-echantillonnage  [PlanEchantillonnageSerializer]
    champs: actif, categorie, categorie_nom, created_at, id, note, taux_echantillon_pct, updated_at
- frontend/src/features/stock/api/qualiteApi.js :: listRappels -> /api/django/stock/alertes-rappel  [AlerteRappelSerializer]
    champs: blocages, created_at, date_cloture, date_declenchement, declenchee_par, id, lot, motif, numero_lot, produit, produit_nom, statut, updated_at
    statut ∈ {clos, en_cours}
- frontend/src/features/stock/api/rfaApi.js :: creerAccord -> /api/django/stock/accords-rfa-fournisseur  [AccordRFAFournisseurSerializer]
    champs: avoir_deja_genere, avoir_genere, avoir_id, avoir_reference, created_at, fournisseur, fournisseur_nom, id, montant_fixe, note, periode_debut, periode_fin, seuil_ca_achat, statut, taux_pct
    statut ∈ {actif, clos}
- frontend/src/features/stock/api/rfaApi.js :: listAccords -> /api/django/stock/accords-rfa-fournisseur  [AccordRFAFournisseurSerializer]
    champs: avoir_deja_genere, avoir_genere, avoir_id, avoir_reference, created_at, fournisseur, fournisseur_nom, id, montant_fixe, note, periode_debut, periode_fin, seuil_ca_achat, statut, taux_pct
    statut ∈ {actif, clos}
- frontend/src/pages/parametres/EquipeSection.jsx :: lister -> /api/django/roles/equipes  [EquipeOrgSerializer]
    champs: actif, chef, chef_nom, date_creation, departement, departement_nom, id, membres, nb_membres, nom
