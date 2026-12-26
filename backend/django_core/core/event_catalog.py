"""NTPLT12 — Catalogue central des événements métier + enveloppe versionnée.

Deux garanties pour un contrat d'intégration STABLE et documenté (les équipes
IT du client s'y appuient) :

1. ENVELOPPE VERSIONNÉE — chaque payload d'événement fiable (outbox NTPLT9)
   porte les champs standard ``ENVELOPE_KEYS`` : ``schema_version``,
   ``event_id``, ``company_id``, ``emitted_by``, ``occurred_at``.
   ``wrap_envelope(event, payload, ...)`` produit ce dictionnaire normalisé.

2. CATALOGUE — ``CATALOG`` associe chaque nom d'événement à sa VERSION, une
   DESCRIPTION et la liste des CLÉS de payload attendues. Un test de couverture
   (``core.event_coverage.uncatalogued_events``) échoue si un ``Signal`` déclaré
   dans ``core.events`` n'est pas au catalogue — le catalogue ne peut donc pas
   dériver silencieusement de la réalité du bus.

``core`` reste fondation : ce module n'importe aucune app métier (il ne fait que
décrire des noms d'événements).
"""
from __future__ import annotations

import uuid

# Champs standard de l'enveloppe versionnée (présents sur tout payload fiable).
ENVELOPE_KEYS = (
    'schema_version', 'event_id', 'company_id', 'emitted_by', 'occurred_at',
)

# Version d'enveloppe courante (incrémentée si la STRUCTURE de l'enveloppe
# change — jamais pour un changement de payload d'UN événement, qui bump la
# version de CET événement dans CATALOG).
ENVELOPE_VERSION = 1


def _e(description, payload, version=1):
    """Fabrique une entrée de catalogue normalisée."""
    return {'version': version, 'description': description,
            'payload': list(payload)}


# Catalogue : nom d'événement -> {version, description, payload (clés métier)}.
# Les clés d'ENVELOPPE (ENVELOPE_KEYS) s'ajoutent à ces clés métier sur les
# événements émis via l'outbox. Tout NOUVEAU signal de ``core.events`` DOIT
# recevoir une entrée ici (sinon le test de couverture échoue).
CATALOG = {
    'meta_lead_captured': _e(
        'Un lead Meta Lead Ads est capturé (webhook CRM).',
        ['lead', 'company', 'leadgen_id', 'ad_id', 'adset_id',
         'campaign_id', 'form_id', 'created_time', 'is_organic']),
    'lead_erased': _e(
        'Un lead CRM est effacé (droit à l\'oubli CNDP) — propage '
        'l\'anonymisation aux miroirs qui le référencent par STRING.',
        ['company', 'crm_lead_id', 'phone_key']),
    'lead_created': _e(
        'Un lead CRM est CRÉÉ, quelle que soit la porte d\'entrée (saisie, '
        'webhook site, import).',
        ['lead', 'company']),
    'lead_trace_toit_recu': _e(
        "Le tracé de toit d'un lead public arrive APRÈS sa création (renvoi "
        'du webhook site < 60 s qui apporte un contour exploitable à un lead '
        "qui n'en avait pas) — aucun statut ne bouge.",
        ['lead', 'company']),
    'devis_accepted': _e(
        'Un devis passe à « accepté ». ``avenant_de`` (VNT51) : pk du '
        'prédécesseur de révision déjà accepté (avenant), ou None. '
        '``canal`` (AMET4) : canal d\'acceptation (« avenant_negocie » '
        'pour un avenant négocié, sinon vide ou le canal de signature).',
        ['devis', 'user', 'ancien_statut', 'avenant_de', 'canal']),
    'devis_acceptation_annulee': _e(
        "L'acceptation d'un devis est annulée (le lead sort de « Signé ») : "
        'le devis repasse « envoyé ».',
        ['devis', 'user', 'option_acceptee', 'date_acceptation', 'motif']),
    'devis_sent': _e(
        'Un devis passe à « envoyé » (partage client).',
        ['devis', 'user', 'ancien_statut']),
    'devis_exemple_envoye': _e(
        "Le devis d'une fiche d'exemple est envoyé à blanc : rien ne part, "
        'seule la prise en main coche le geste.',
        ['devis', 'user']),
    'layout_finalise': _e(
        'La conception 3D d\'un devis est finalisée (création depuis un '
        'calepinage ou resynchronisation réussie) — aucun statut ne bouge.',
        ['devis', 'user']),
    'devis_revise': _e(
        'Un devis est révisé : sa V+1 est créée et l\'ancienne version est '
        'remplacée (émis après commit, best-effort) — aucun statut ne bouge.',
        ['ancien', 'nouveau', 'user']),
    'devis_modifie_apres_acceptation': _e(
        'Un devis accepté est modifié par le Directeur — aucun statut ne bouge.',
        ['devis', 'user']),
    'revision_abandonnee': _e(
        'La révision d\'un devis est abandonnée (V2 supprimée, archivée, '
        'refusée ou expirée) et les versions précédentes sont réactivées '
        '(émis dans la transaction, avant la suppression, best-effort) — '
        'aucun statut ne bouge.',
        ['ancien', 'reactivees', 'user']),
    'visite_validee': _e(
        'Une visite technique terrain reçoit le feu vert du bureau '
        'd\'études — aucun statut de funnel ne bouge. ``mesures_point_eau`` '
        '(AGR413) porte les mesures du point d\'eau d\'une visite agricole '
        '(vide sinon) ; ``releve_ci`` (CIQ607) le relevé d\'une visite C&I '
        '(vide sinon).',
        ['visite', 'lead_id', 'user', 'recap', 'mesures_point_eau',
         'releve_ci']),
    'visite_planifiee': _e(
        'La date prévue d\'une visite technique est posée ou changée — le '
        'suivi commercial s\'y recale (aucun statut de funnel ne bouge).',
        ['visite', 'lead_id', 'user', 'date_prevue', 'commercial_nom']),
    'visite_terminee': _e(
        'Le technicien a terminé la visite sur place : son retour terrain '
        '(texte libre + commentaires de photos) et sa QUALIFICATION du client '
        '(vocabulaire fermé) redescendent sur le lead.',
        ['visite', 'lead_id', 'user', 'retour', 'qualification', 'reprise',
         'constat']),
    'visite_exemple_terminee': _e(
        "La visite d'une fiche d'exemple est terminée à blanc : rien ne part, "
        'seule la prise en main coche le geste.',
        ['visite', 'user']),
    'visite_exemple_planifiee': _e(
        "La visite d'une fiche d'exemple est datée à blanc : ni agenda, ni "
        'recalage du suivi, seule la prise en main coche le geste.',
        ['visite', 'user']),
    'devis_refused': _e(
        'Un devis passe à « refusé ».',
        ['devis', 'user', 'motif_refus', 'marquer_lead_perdu']),
    'devis_expired': _e(
        'Un devis envoyé bascule automatiquement en « expiré ».',
        ['devis', 'ancien_statut']),
    'document_pdf_generated': _e(
        'Un PDF de document a été généré.',
        # PEM11 — ``user`` (optionnel) : qui a demandé le PDF.
        ['instance', 'kind', 'user']),
    'payment_captured': _e(
        'Un paiement carte en ligne a été capturé.',
        ['transaction', 'company']),
    'reception_fournisseur_confirmee': _e(
        'Une réception fournisseur est confirmée.',
        ['reception', 'company', 'user']),
    # ASTK55 — émetteur stock (ASTK56), abonné installations (ASTK57 : GR/IR,
    # séries, YPROC10).
    'reception_fournisseur_annulee': _e(
        'Une réception fournisseur confirmée est annulée.',
        ['reception', 'company', 'user', 'lignes']),
    # AAPV8 — émetteur stock (apply_retour_fournisseur), abonné installations
    # (AAPV9 : GR/IR ; AAPV65 : réservation du chantier d'origine).
    # AAPV17 — émetteur stock (annulation / suppression d'un BCF), abonné
    # installations (AAPV71 : DA liée rouverte).
    'bon_commande_fournisseur_annule': _e(
        'Un bon de commande fournisseur est annulé ou supprimé.',
        ['bon_commande_id', 'company', 'user', 'supprime']),
    'retour_fournisseur_valide': _e(
        'Un retour fournisseur est validé (stock sorti, reçu du BCF rouvert).',
        ['retour', 'company', 'user', 'lignes']),
    'employe_sorti': _e(
        'Un employé quitte l’entreprise (sortie RH).',
        ['dossier', 'user', 'motif']),
    'conge_approuve': _e(
        'Une demande de congé est approuvée (ou annulée : annule=True).',
        ['demande', 'user', 'annule']),
    'contrat_signe': _e(
        'Un contrat est signé.',
        ['contrat', 'company', 'user']),
    'contrat_actif': _e(
        'Un contrat devient actif.',
        ['contrat', 'company', 'user']),
    'contrat_resilie': _e(
        'Un contrat est résilié.',
        ['contrat_id', 'company', 'date_effet']),
    # ZGED6 — le payload décrit le FICHIER produit (pas un objet « document »
    # déjà en base) : c'est ce que ``ged.receivers`` route vers le dossier GED
    # configuré pour la ``source``. WIR165 en a posé le premier émetteur réel
    # (``ventes.utils.pdf`` → source='ventes_facture'), d'où l'alignement de
    # ces clés sur les kwargs réellement envoyés.
    # ADOC74 — mêmes kwargs pour 'ventes_avoir', 'ventes_note_debit' et
    # 'ventes_remise' (helper unique ``ventes.utils.pdf._emettre_document_produit``).
    'document_produit': _e(
        "Une app émettrice a produit un fichier à centraliser en GED "
        "(routé par ``source`` via RoutageDocumentaire).",
        ['source', 'company', 'file', 'filename', 'reference', 'contexte',
         'uploaded_by']),
    'intervention_completed': _e(
        'Une intervention est marquée terminée.',
        ['intervention', 'company', 'user']),
    'facture_paid': _e(
        'Une facture est réglée (signal frère déprécié de facture_payee).',
        ['facture', 'company', 'montant']),
    'paiement_rejete': _e(
        'Un paiement est rejeté.',
        ['paiement', 'facture', 'montant', 'company']),
    'facture_emise': _e(
        'Une facture est émise.',
        ['instance', 'company']),
    'facture_payee': _e(
        'Une facture est réglée (``user`` optionnel : qui encaisse, APAR52).',
        ['instance', 'company', 'user']),
    'facture_annulee': _e(
        'Une facture est annulée.',
        ['instance', 'company']),
    'bon_commande_cree': _e(
        'Un bon de commande est créé.',
        ['instance', 'company']),
    'paiement_enregistre': _e(
        'Un paiement client est enregistré.',
        ['instance', 'company']),
    'avoir_cree': _e(
        'Un avoir est créé.',
        ['instance', 'company']),
    # AUD127 — symétrique manquant d'avoir_cree, émis à l'annulation d'un
    # avoir (apps/ventes/views/avoir.py AvoirViewSet.annuler) ; abonné par
    # compta (YLEDG4) pour extourner l'écriture d'avoir.
    'avoir_annule': _e(
        'Un avoir est annulé.',
        ['instance', 'company']),
    'echeancier_vente_modifie': _e(
        "L'équipe réécrit l'échéancier convenu d'un devis accepté.",
        ['devis', 'user']),
    'reste_du_facture_augmente': _e(
        "Le reste dû d'une facture remonte : saisie de paiement annulée, "
        'paiement réaffecté ou supprimé, abandon repris, facture remise en '
        'brouillon ou note de débit créée.',
        ['facture', 'company', 'source']),
    'facture_fournisseur_creee': _e(
        'Une facture fournisseur est créée.',
        ['instance', 'company', 'user']),
    'paiement_fournisseur_enregistre': _e(
        'Un paiement fournisseur est enregistré. Abonné : aucun (réservé — '
        'aucun abonné tant que compta est parquée).',
        ['instance', 'company']),
    'chantier_annule': _e(
        'Un chantier est annulé.',
        ['installation', 'company', 'user']),
    'effet_rejete': _e(
        'Un effet (LCN/chèque) est rejeté.',
        ['effet', 'company', 'frais', 'paiement_id']),
    'abonnement_monitoring_resilie': _e(
        'Un abonnement de monitoring est résilié.',
        ['abonnement', 'company', 'motif']),
    'chantier_receptionne': _e(
        'Un chantier est réceptionné.',
        ['installation', 'user', 'ancien_statut']),
    'ticket_resolu': _e(
        'Un ticket SAV bascule vers « résolu ».',
        ['ticket', 'company', 'user', 'ancien_statut']),
    'equipement_remplace': _e(
        'Un équipement SAV est marqué « remplacé ».',
        ['equipement', 'ticket', 'company', 'user']),
    'projet_status_change': _e(
        'Un projet change de statut.',
        ['projet', 'company', 'user', 'ancien_statut', 'nouveau_statut']),
    'incident_declared': _e(
        'Un incident QHSE est déclaré.',
        ['incident', 'company', 'user', 'gravite']),
    'document_statut_change': _e(
        'Un document métier (kit SCA30) change de statut.',
        ['instance', 'ancien_statut', 'nouveau_statut', 'user', 'company']),
    'lead_stage_changed': _e(
        "Un lead CRM change d'étape de pipeline (STAGES.py).",
        ['lead', 'old_stage', 'new_stage', 'user']),
    'budget_cycle_clos': _e(
        'Un cycle budgétaire FP&A (NTFPA29) bascule vers « clos ».',
        ['company', 'cycle_id', 'totaux']),
    'entite_created': _e(
        'Une entité intra-tenant (NTADM40) est créée.',
        ['entite', 'user']),
    'entite_deactivated': _e(
        'Une entité intra-tenant (NTADM40) est désactivée.',
        ['entite', 'user']),
    'appointment_effectue': _e(
        "Un rendez-vous CRM (Appointment) bascule vers « effectué ».",
        ['appointment', 'company', 'user', 'ancien_statut']),
    'cycle_sterilisation_non_conforme': _e(
        'Un cycle de stérilisation (NTSAN23) est déclaré non conforme — '
        'QHSE ouvre une non-conformité liée.',
        ['cycle', 'company', 'user']),
    # WIR85 / XACC6 — émis par ``stock.services.record_stock_movement`` (le
    # SEUL point de création d'un ``MouvementStock``), synchroniquement et en
    # best-effort juste après l'écriture du mouvement. Futur abonné visé :
    # compta (inventaire permanent, gated COMPTA_AUTO_ECRITURES +
    # PlanComptable.inventaire_permanent) — app parquée, 0 receiver vivant.
    'mouvement_stock_enregistre': _e(
        "Un mouvement de stock (stock.MouvementStock) vient d'être "
        "enregistré — entrée, sortie ou ajustement. Abonné : aucun (réservé "
        "— aucun abonné tant que compta est parquée).",
        ['instance', 'company']),
    # PVSYNC — émis par ``stock.views.produit.ProduitViewSet.perform_update``
    # (le seul point de mise à jour REST d'une référence), jamais par un
    # ``post_save`` de modèle. ``champs`` porte l'AVANT/APRÈS en chaînes : sans
    # l'ancienne valeur, un abonné ne peut plus distinguer une ligne de devis
    # restée au prix catalogue d'une ligne négociée. Abonné : ``ventes``
    # (resynchronisation des devis brouillon/envoyé).
    'produit_modifie': _e(
        "Une référence du catalogue change (désignation ou prix de vente) — "
        "les devis brouillon/envoyé qui la portent sont resynchronisés.",
        ['produit', 'company', 'user', 'champs']),
    # NTUX7 — alimente la corbeille transverse 30 jours (``apps.trash``) sans
    # qu'aucune app émettrice ne connaisse la corbeille.
    'record_soft_deleted': _e(
        "Un enregistrement métier est soft-supprimé (archivé/annulé) — "
        "alimente la corbeille transverse 30 jours.",
        ['instance', 'company', 'user', 'type_libelle', 'libelle', 'donnees']),
    # ASUP15 — « Annuler » ferme aussi l'entrée de la corbeille commune.
    'record_soft_restored': _e(
        "Un enregistrement soft-supprimé est restauré (restore()) — ferme son "
        "entrée de corbeille transverse.",
        ['instance', 'company']),
    # ODY25 — émis par ``core.feature_flags`` aux DEUX seuls sites qui écrivent
    # un ``ModuleToggle`` (activer_module / desactiver_module), sur
    # FRANCHISSEMENT uniquement et une fois PAR module réellement basculé (donc
    # autant d'événements que de modules touchés par une cascade). Abonné :
    # ``core`` lui-même (journal de la boutique via le chatter ARC8).
    'module_toggled': _e(
        "Une application est installée ou désinstallée pour une société "
        "(bascule d'un core.ModuleToggle).",
        ['toggle', 'company', 'module', 'actif', 'user', 'raison']),
    # AUD816 — l'édition en masse écrit par ``queryset.update()`` : aucun
    # ``save()``/signal, donc aucune ligne d'audit générique. Cet événement est
    # le SEUL canal de traçabilité du lot ; abonné : ``apps/audit/receivers.py``.
    'bulk_edit_applied': _e(
        "Une édition en masse a été appliquée sur une cible enregistrée "
        "(core.bulk_edit) — écriture par queryset.update(), donc invisible "
        "des signaux CRUD.",
        ['target', 'label', 'fields', 'count', 'company', 'user']),
    # AOF13 — les DEUX seuls événements du domaine « appel d'offres ». Émis
    # EXCLUSIVEMENT par le service de changement de statut de ce module
    # (jamais d'un modèle ni d'une vue), sur FRANCHISSEMENT de statut. Abonné
    # réel : ``crm`` (``apps/crm/receivers.py``), qui avance l'étape du lead
    # lié — d'où l'intérêt de les cataloguer : une intégration cliente branche
    # son propre suivi d'offres dessus sans importer le module.
    'ao_depose': _e(
        "Un dossier d'appel d'offres est DÉPOSÉ (transition "
        "« prêt à déposer » → « déposé ») : l'offre est remise.",
        ['appel_offre', 'company', 'user', 'ancien_statut']),
    'ao_gagne': _e(
        "Un appel d'offres est ATTRIBUÉ (transition « déposé » → « gagné ») "
        "à l'ouverture des plis.",
        ['appel_offre', 'company', 'user', 'ancien_statut']),
    # NTCRM22 — émis par ``apps/crm/receivers.py`` à l'acceptation d'un devis
    # lié à un ``DealEnregistre`` APPROUVE. ``crm`` n'écrit jamais en compta :
    # l'événement est le seul canal pour qu'un module compta/paie matérialise
    # la commission (facture fournisseur, note de frais).
    'deal_commission_due': _e(
        "La commission d'un deal d'apporteur devient due (devis lié accepté).",
        ['company', 'deal_id', 'apporteur_id', 'montant']),
    # NTCRM27 — émis par ``apps/crm/services.detecter_signal_interet_salle_vente``
    # (≥3 consultations de la salle de vente en 48 h, lead en QUOTE_SENT).
    # Purement informationnel : JAMAIS un changement de stage automatique.
    'salle_vente_signal_interet': _e(
        "Une salle de vente est consultée de façon répétée (signal d'intérêt "
        "fort sur un lead en devis envoyé).",
        ['lead', 'salle', 'company']),
    # NTMKT34 — émis par
    # ``apps/marketing/services.recalculer_scores_maturite_inactivite`` quand
    # le recalcul quotidien (pénalité d'inactivité 30j) change effectivement
    # le score de maturité NTMKT18 d'un lead.
    'lead_maturite_changee': _e(
        'Le score de maturité marketing (NTMKT18) d\'un lead change lors du '
        'recalcul quotidien (pénalité d\'inactivité 30j, NTMKT34).',
        ['lead_id', 'company', 'ancienne_valeur', 'nouvelle_valeur']),
    # NTLOG44 (volet douane) — émis par le service de clôture du module
    # douane à la clôture d'un
    # DossierExport. Volet transport (ordre_transport_livre/
    # litige_transport_ouvert) hors périmètre de cette entrée.
    'dossier_export_cloture': _e(
        "Un dossier d'export douane (DossierExport) est clôturé.",
        ['dossier', 'company', 'user', 'ancien_statut']),
    # NTSCM39 — émis par la détection hebdomadaire des ruptures imminentes
    # du module SCM (tâche beat NTSCM35).
    'scm_rupture_imminente_detectee': _e(
        'Un produit passe en rupture de stock imminente (tableau de bord '
        'réappro NTSCM7).',
        ['company', 'produit_id', 'produit_nom', 'rupture_date', 'quantite_suggeree']),
    # NTSCM39 — émis par l'avancement de statut de cycle du module SCM à la
    # clôture d'un cycle S&OP.
    'scm_cycle_sop_cloture': _e(
        'Un cycle de planification S&OP (CyclePlanificationSOP) est clôturé.',
        ['cycle', 'user']),
    # NTWFL5 — émis par ``core.workflow.avancer`` quand une étape BPM devient
    # la nouvelle étape ACTIVE (en attente de décision). Best-effort : une
    # émission en échec ne bloque jamais le moteur.
    'workflow_etape_activee': _e(
        'Une étape de workflow BPM devient la nouvelle étape ACTIVE '
        "(manuelle / par rôle, en attente d'une décision).",
        ['step', 'company']),
    # NTJUR26 — émis par la clôture de dossier du module juridique (l'un des
    # quatre statuts ``clos_*``).
    # GARANTIE : cet événement ne poste JAMAIS d'écriture comptable — la
    # reprise de provision reste gardée par une confirmation explicite.
    'dossier_juridique_clos': _e(
        'Un dossier juridique (DossierJuridique) est clôturé.',
        ['dossier', 'company', 'resultat', 'montant_final', 'user']),
    # NTCON31 — les quatre gestes du vertical BTP/EPC attendus par la MOE et le
    # client externe (abonné : webhook sortant ``apps.publicapi``). Émis par
    # les services du module chantier BTP via leur aide ``_emettre(<nom>,
    # **kwargs)`` — clés reprises À L'IDENTIQUE des appels réels.
    'btp_reserve_levee': _e(
        'Une réserve de chantier passe à « levée » (signature capturée).',
        ['reserve', 'company', 'user']),
    'btp_rfi_repondu': _e(
        'Un RFI reçoit sa réponse et passe à « répondu ».',
        ['rfi', 'company', 'reponse', 'user']),
    'btp_visa_approuve': _e(
        'Un visa de document est APPROUVÉ (jamais sur un refus).',
        ['visa', 'company', 'user']),
    'btp_dgd_finalise': _e(
        'Un décompte général et définitif devient « définitif » (verrouillé).',
        ['dgd', 'company', 'user']),
    # NTUX32 — objets UX exposés au webhook sortant (``apps.publicapi``).
    'saved_view_shared': _e(
        'Une vue enregistrée d\'ÉQUIPE est créée ou supprimée (jamais sur '
        'une simple modification de filtres).',
        ['view', 'company', 'user', 'action']),
    'record_restored': _e(
        'Une entrée de corbeille est restaurée avec succès.',
        ['element', 'obj', 'company', 'user']),
    # NTP2P38 — les deux gestes du domaine Procure-to-Pay. Producteur unique :
    # ``apps.installations.services`` (``emettre_demande_achat_approuvee``,
    # appelée par le guichet unique ``decider_demande_achat``, par la dernière
    # étape de ``approuver_etape_achat`` et par la vue ``views/demande_achat.
    # approuver`` ; ``marquer_rfq_attribuee``, appelée par ``views/rfq.py``).
    # Consommateur : ``apps.automation.signals`` (règle sur ces TriggerType) —
    # aucun appel HTTP automatique par défaut.
    'demande_achat_approuvee': _e(
        "Une demande d'achat (installations.DemandeAchat) atteint le statut "
        "« approuvée » — jamais sur une étape intermédiaire ni sur un refus.",
        ['demande', 'company', 'user', 'montant_estime']),
    'rfq_attribuee': _e(
        "Une consultation fournisseurs (installations.RFQ) est ADJUGÉE : une "
        "offre catalogue est retenue et son bon de commande fournisseur créé.",
        ['rfq', 'offre', 'company', 'user', 'bon_commande_id']),
    # NTWFL18 — émis par le balayage quotidien ``core.dossiers
    # .notifier_echeances_depassees`` pour chaque dossier transverse encore
    # ouvert dont l'échéance est dépassée (dédupliqué à la source : une fois
    # par jour et par dossier). Consommateurs : ``apps.notifications.signals``
    # (notification au propriétaire) et ``apps.automation.signals``.
    'dossier_echeance_depassee': _e(
        "Un dossier transverse (core.Dossier) encore ouvert dépasse son "
        "échéance — rappel quotidien unique.",
        ['dossier', 'company', 'proprietaire']),
    # NTI18N43 — émis par l'aide ``core.events.emettre_langue_changed`` (le
    # SEUL point d'émission : elle porte la garde « la valeur a-t-elle
    # réellement changé ? » et le try/except best-effort), appelée par les apps
    # qui ÉCRIVENT une langue — ``apps.crm.views.ClientViewSet`` pour la langue
    # de document d'un client. Consommateurs : ``apps.publicapi
    # .i18n_event_receivers`` (webhook sortant) et ``apps.automation.signals``.
    'langue_changed': _e(
        "La langue de document d'un client, ou la langue par défaut d'une "
        "société, change (jamais sur un ré-enregistrement sans changement).",
        ['company', 'portee', 'client_id', 'ancienne_langue',
         'nouvelle_langue', 'user']),
    # NTOBS26 — émis par le ``receivers.py`` de la page d'état (le seul point
    # d'écriture du statut d'un incident public) ; ``company=None`` pour un
    # incident SYSTÈME visible de tous les tenants. Consommateur :
    # ``apps.publicapi.ops_event_receivers`` (webhook sortant).
    'incident_opened': _e(
        'Un incident public (statuspage.IncidentPublic) est ouvert — société '
        'ou système (company=None).',
        ['incident', 'company']),
    'incident_resolved': _e(
        'Un incident public est résolu — émis une seule fois.',
        ['incident', 'company']),
    # NTOBS26 / NTOBS30-reste — DEUX signaux distincts émis au MÊME site
    # (``core.maintenance_windows.MaintenanceWindowListCreateView
    # .perform_create``) pour DEUX abonnés distincts : ``apps.publicapi
    # .ops_event_receivers`` (webhook sortant d'annonce) et
    # ``apps.audit.receivers`` (piste d'audit interne).
    'maintenance_window_announced': _e(
        'Une fenêtre de maintenance est annoncée à sa création (distinct du '
        'rappel in-app 24 h/1 h avant l’échéance).',
        ['fenetre', 'company', 'user']),
    'maintenance_window_created': _e(
        'Une fenêtre de maintenance est créée (action Fiabilité auditée).',
        ['fenetre', 'company', 'user']),
    # NTOBS30-reste — émis par ``core.export_registry
    # .declencher_export_reversibilite`` au DÉCLENCHEMENT (l'action auditée est
    # la DEMANDE, pas son aboutissement). Consommateur :
    # ``apps.audit.receivers``.
    'export_reversibilite_declenche': _e(
        'Un export de réversibilité est déclenché (action Fiabilité auditée).',
        ['run', 'company', 'user']),
    # NTOBS30-reste — émis par ``core.sla.sla_credit_statut`` quand un humain
    # trace la décision « émis »/« refusé » sur un crédit SLA. N'émet JAMAIS
    # l'avoir lui-même. Consommateur : ``apps.audit.receivers``.
    'sla_credit_statut_change': _e(
        "Le statut de crédit SLA d'un SlaSnapshot est décidé par un humain "
        "(émis ou refusé) — aucun avoir n'est créé par cet événement.",
        ['snapshot', 'company', 'ancien_statut', 'nouveau_statut', 'user']),
    # CALX368 — la simulation d'un calepinage a abouti (résultat fusionné).
    # Producteur unique : ``apps.calepinage.services.simulation``.
    # Consommateur : ``apps.publicapi.calepinage_event_receivers`` (webhook
    # ``calepinage.simule``).
    'calepinage_simule': _e(
        'La simulation d\'un calepinage a abouti et son résultat vient '
        'd\'être enregistré — aucun statut ne bouge.',
        ['calepinage', 'company_id']),
    # ACAL2010 (D-ACAL-97) — les trois signaux du moteur unique, catalogués
    # avant leurs émetteurs (ALEA68, ACAL2011, ADEV135) : clés = contrat.
    'lead_entrees_modifiees': _e(
        "Une colonne du lead qui est une entrée du moteur unique a changé "
        "(``champs`` = [{champ, avant, apres}]) — aucun statut ne bouge.",
        ['company_id', 'lead_id', 'champs']),
    'pose_enregistree': _e(
        "Une pose d'empreinte nouvelle est enregistrée sur un calepinage "
        "(``lead_id`` None sans lead) — aucun statut ne bouge.",
        ['company_id', 'calepinage_id', 'lead_id', 'empreinte_pose']),
    'conception_recalculee': _e(
        "Une nouvelle version de la conception rangée du lead (ou du "
        "calepinage) est courante ; ``declencheur`` dit pourquoi — aucun "
        "statut de devis ne bouge.",
        ['company_id', 'lead_id', 'calepinage_id', 'version', 'declencheur']),
}


def catalog_names() -> set:
    """Ensemble des noms d'événements présents au catalogue."""
    return set(CATALOG.keys())


def entry(event_name: str):
    """Entrée de catalogue d'un événement, ou ``None`` si absent."""
    return CATALOG.get(event_name)


def event_version(event_name: str) -> int:
    """Version d'un événement (défaut 1 si non catalogué)."""
    item = CATALOG.get(event_name)
    return item['version'] if item else 1


def wrap_envelope(event_name, payload=None, *, company_id=None,
                  emitted_by=None, occurred_at=None, event_id=None):
    """Enveloppe un payload métier avec les champs standard versionnés.

    Renvoie un dict = payload métier + ``ENVELOPE_KEYS``. ``event_id`` est
    généré (UUID4) si absent ; ``occurred_at`` est laissé tel quel (le
    producteur y met un ISO ou l'outbox le fixe). ``schema_version`` = version
    catalogue de l'événement.
    """
    envelope = dict(payload or {})
    envelope.update({
        'schema_version': event_version(event_name),
        'event_id': event_id or str(uuid.uuid4()),
        'company_id': company_id,
        'emitted_by': emitted_by,
        'occurred_at': occurred_at,
    })
    return envelope
