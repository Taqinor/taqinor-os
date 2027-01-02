"""Sélecteurs LECTURE SEULE du domaine CRM exposés aux AUTRES apps.

Point d'entrée cross-app : les autres apps lisent les clients à travers ces
fonctions plutôt qu'en important `apps.crm.models` directement (voir CLAUDE.md,
règle de modularité). Comportement strictement identique aux requêtes inline
d'origine.
"""
import datetime  # façade : `datetime` reste exposé (golden SPL70)
from .portee_selectors import (
    MOTIF_CONTACT_REFUSE, partager_oppositions, peut_contacter, portee_leads, leads_visibles,
    leads_en_portee, lead_signe_q, est_lead_signe, cles_numeros_lead,
    lead_ids_du_responsable, lead_ids_anonymises, client_ids_anonymises,
)
from .cadence_selectors import (
    JOURS_OUVRES_JOINDRE, _minutes_ouvrees_de_5_jours, kpi_cadences,
    _pct, _a_lheure, _a_lheure_ou_excusee,
    CHAINE_COMMERCIALE_LIMITE, _chaine_bloc, _chaine_identite,
    _chaine_devis_partis, chaine_commerciale, _assigne_de_la_visite, SERIE_JOURS_MAX,
    _serie_jours_sans_retard, _mediane, relances_du_jour, relance_etapes_dues,
    file_du_cockpit, STATUT_EN_RETARD, STATUTS_SUIVI, SUIVI_JOURS_MAX,
    relance_etapes_periode, JOURNAL_TYPES, _JOURNAL_FENETRE, _JOURNAL_PREFIXES,
    _journal_cause_apres_deux_points, journal_relance, _journal_phrase,
    prochaine_touche_par_lead, devis_a_cadence_active, leads_chauds_non_contactes,
    devis_expirant_bientot, leads_rappel_demande, ma_file_commercial_items,
    CADENCES_CLOTURABLES, cadences_echues_a_clore, mesure_cadence, PRIORITE_RANG_FILE,
    PRIORITE_RANG_DEFAUT, trier_file_du_jour,
)
from .leads_selectors import (
    normalize_phone_key, normalize_email_key, normalize_name_key,
    find_lead_id_by_phone, leads_sla_depasse, CANAL_RAPPEL_SLA,
    leads_callback_sla_depasse, leads_meta_sla_depasse, leads_response_time_rows,
    HEURE_RAPPEL_DU_MATIN, _limite_rappel_du_matin, kpi_premier_contact,
    _objectif_premier_contact, lead_merge_fields, lead_contact_identifiers,
    existing_lead_emails, _PROGRESSIVE_PROFILING_STANDARD_FIELDS,
    lead_known_field_codes, lead_ids_by_contact, lead_ids_par_identifiant,
    doublons_foyer_probables, telephones_cibles_activites,
)
from .clients_selectors import (
    client_base_qs, find_client_by_email, clients_pour_controle_ice,
    find_client_by_ice_or_libelle, find_client_by_phone, client_credit_warning,
    credit_hold_check, get_company_client, client_label, get_latest_lead_for_client,
    compute_attainment, _lignes_pipeline_ouvertes, _valeur_ponderee_leads,
    _activites_en_retard, _devis_compte_comme_signe, _ca_signe_mois, ca_signe_periode,
    nb_devis_envoyes_periode, stats_equipe, delai_paiement_client,
    clients_contact_identifiers, _tous_descendants, consolidation_client,
    forecast_rollup, revenu_pipeline_pondere_par_mois, resume_portail_partenaire,
    soumissions_partenaire_portail, partenaire_peut_soumettre,
    releve_commissions_partenaire, pipeline_pondere_par_entite,
    partenaire_pour_certification, partenaires_certifies_qs,
    specialites_partenaire_cles, certifications_expirantes, _as_date,
    portefeuille_commercial, comptes_dormants, salle_vente_analytics,
    salle_vente_summary_for_lead, _metric_count_for_owner, classement_defi,
    metrique_pipeline_pondere, register_metric_adapters, client_ids_par_identifiant,
)
from .devis_selectors import (
    lead_du_devis, ville_effective, _srm_deduite, lead_bills_for_devis,
    SITE_PROFILE_FIELDS, ALIAS_DEPRECIE_CV_ACTUELLE, site_profile_for_client,
    ENTREES_POMPAGE_CIBLES, _ENTREES_POMPAGE_SOURCES, _ENTREES_POMPAGE_INFORMATION,
    _LIBELLE_HEURES_ACTUELLES, FORMULE_VOLUME_DECLARE, _entree_valeur, _entree_vide,
    entrees_pompage_du_lead, entrees_pompage_pour_lead_id, _CI_DETAIL_SOURCE,
    _CI_COLONNE_SOURCE, _CI_INFORMATIONS, _CI_PHASES, _CI_REGISTRES_MT, _ci_nombre,
    entrees_ci_du_lead, entrees_ci_pour_lead_id, releve_declare_ci,
    site_du_client, site_location_for_devis, ville_de_calcul_du_client,
    toiture_pour_devis, PROFILS_ACTIVITE, profil_activite_pour_devis,
    occupation_jour_pour_devis, equipements_pour_lead, equipements_pour_devis,
    lead_devis_ids_by_id, _kwh_positif, SEGMENTS_REPLI_KWH_SITE,
    conso_mensuelle_kwh_pour_devis, commission_a_payer_du_lead,
)
from .roof_selectors import (
    conception_3d_du_lead, REPERE_SOURCE_ROOF_POINT, REPERE_SOURCE_GPS,
    _REPERE_TOLERANCE_DEG, _repere_nombre, _repere_pin, _repere_anneau,
    _repere_dans_anneau, repere_toit, contour_lnglat,
)
from .stock_selectors import (
    leads_utilisant_produit,
)
from .attribution_selectors import (
    signed_lead_phone_keys, signed_leads_for_campaigns, attribution_lead_rows,
    lead_appointment_stats, lead_touchpoints_attribution, attribution_leads,
    leads_ville_rows, revenu_attribue_campagne, leads_source_campagne,
    reconciliation_lead_rows, _META_LEAD_ADS_SYSTEM, lead_capi_identifiers,
    meta_lead_match_coverage, reporting_lead_rows, objection_mining_rows,
    organic_referral_lead_series, COLD_AGE_BUCKETS, MIN_SAMPLE_COLD_BUCKET,
    cold_reactivation_by_age_bucket, new_leads_by_mode_meta, ATTRIBUTION_MODELES,
    _ATTRIBUTION_DEMI_VIE_JOURS, _attribution_part, _repartir_attribution,
    attribution_comparaison_devis,
)
from .fiche_selectors import (
    get_company_lead, get_company_leads_by_ids, rechercher_leads_minimal, lead_card,
    lead_ouvert_par, client_ouvert_par,
    ids_leads_pour_recherche, nom_affiche_lead_sous_requete,
    _VALEUR_CHATTER_VIDE, provenance_site, LEAD_PROVENANCE_FIELDS,
    _LEAD_PROVENANCE_MARQUEURS, _RAISON_LU_EN_DIRECT, _RAISON_PROFIL_APPEL,
    _RAISON_QUALIFICATION, _RAISON_TRANCHE, _RAISON_POMPAGE_AGR, _RAISON_PRO_CIQ,
    LEAD_PROVENANCE_EXCLUSIONS, _lead_champs_concrets,
    lead_provenance_champs_energie_toit, lead_provenance_omissions,
    _lead_provenance_valeurs, lead_provenance_stamp, lead_values_changed_since,
    LEAD_SEGMENT_FIELDS, leads_matching_regles, lead_chatter_envelope,
    _KIND_DEVIS_VERS_CHATTER, lead_jalons_devis, pipeline_stage_order,
    lead_current_stage, lead_criteria_for_territoire, leads_recents_pour_couverture,
    leads_export_rows, dernier_contact_lead, leads_signes_sans_devis_accepte,
    champs_devis_auto_manquants, lead_en_attente_ou_veille,
    visite_point_eau_du_lead, leads_froid_sans_raison,
    leads_actifs_sans_prochaine_etape, leads_parques_sans_touche,
    leads_reveil_aveugle, leads_fermes_avec_touche_ouverte, saisies_joint_anormales,
)

# Noms ré-exportés volontairement (façade) : pas la surface complète du module.
__all__ = [
    'ALIAS_DEPRECIE_CV_ACTUELLE', 'ATTRIBUTION_MODELES', 'CADENCES_CLOTURABLES', 'CANAL_RAPPEL_SLA',
    'CHAINE_COMMERCIALE_LIMITE', 'COLD_AGE_BUCKETS', 'ENTREES_POMPAGE_CIBLES',
    'FORMULE_VOLUME_DECLARE', 'HEURE_RAPPEL_DU_MATIN', 'JOURNAL_TYPES', 'JOURS_OUVRES_JOINDRE',
    'LEAD_PROVENANCE_EXCLUSIONS', 'LEAD_PROVENANCE_FIELDS',
    'LEAD_SEGMENT_FIELDS', 'MIN_SAMPLE_COLD_BUCKET', 'MOTIF_CONTACT_REFUSE', 'PRIORITE_RANG_DEFAUT',
    'PRIORITE_RANG_FILE', 'PROFILS_ACTIVITE', 'REPERE_SOURCE_GPS', 'REPERE_SOURCE_ROOF_POINT',
    'SEGMENTS_REPLI_KWH_SITE', 'SERIE_JOURS_MAX', 'SITE_PROFILE_FIELDS', 'STATUTS_SUIVI',
    'STATUT_EN_RETARD', 'SUIVI_JOURS_MAX', '_ATTRIBUTION_DEMI_VIE_JOURS', '_CI_COLONNE_SOURCE',
    '_CI_DETAIL_SOURCE', '_CI_INFORMATIONS', '_CI_PHASES', '_CI_REGISTRES_MT',
    '_ENTREES_POMPAGE_INFORMATION', '_ENTREES_POMPAGE_SOURCES', '_JOURNAL_FENETRE',
    '_JOURNAL_PREFIXES', '_KIND_DEVIS_VERS_CHATTER', '_LEAD_PROVENANCE_MARQUEURS',
    '_LIBELLE_HEURES_ACTUELLES', '_META_LEAD_ADS_SYSTEM', '_PROGRESSIVE_PROFILING_STANDARD_FIELDS',
    '_RAISON_LU_EN_DIRECT', '_RAISON_POMPAGE_AGR', '_RAISON_PROFIL_APPEL', '_RAISON_PRO_CIQ',
    '_RAISON_QUALIFICATION', '_RAISON_TRANCHE', '_REPERE_TOLERANCE_DEG',
    '_VALEUR_CHATTER_VIDE', '_a_lheure', '_a_lheure_ou_excusee', '_activites_en_retard', '_as_date',
    '_assigne_de_la_visite', '_attribution_part', '_ca_signe_mois', '_chaine_bloc',
    '_chaine_devis_partis', '_chaine_identite', '_ci_nombre',
    '_devis_compte_comme_signe', '_entree_valeur', '_entree_vide',
    '_journal_cause_apres_deux_points', '_journal_phrase', '_kwh_positif', '_lead_champs_concrets',
    '_lead_provenance_valeurs', '_lignes_pipeline_ouvertes', '_limite_rappel_du_matin',
    '_mediane', '_metric_count_for_owner', '_minutes_ouvrees_de_5_jours',
    '_objectif_premier_contact', '_pct', '_repartir_attribution', '_repere_anneau',
    '_repere_dans_anneau', '_repere_nombre', '_repere_pin', '_serie_jours_sans_retard',
    '_srm_deduite', '_tous_descendants', '_valeur_ponderee_leads', 'attribution_comparaison_devis',
    'attribution_lead_rows', 'attribution_leads', 'ca_signe_periode', 'cadences_echues_a_clore',
    'certifications_expirantes', 'chaine_commerciale', 'champs_devis_auto_manquants',
    'classement_defi', 'cles_numeros_lead', 'client_base_qs', 'client_credit_warning',
    'client_ids_anonymises', 'client_ids_par_identifiant', 'client_label',
    'clients_contact_identifiers', 'clients_pour_controle_ice', 'cold_reactivation_by_age_bucket',
    'commission_a_payer_du_lead', 'comptes_dormants', 'compute_attainment', 'conception_3d_du_lead',
    'conso_mensuelle_kwh_pour_devis', 'consolidation_client', 'contour_lnglat', 'credit_hold_check', 'datetime',
    'delai_paiement_client', 'dernier_contact_lead', 'devis_a_cadence_active',
    'devis_expirant_bientot', 'doublons_foyer_probables', 'entrees_ci_du_lead',
    'entrees_ci_pour_lead_id', 'entrees_pompage_du_lead', 'entrees_pompage_pour_lead_id',
    'equipements_pour_devis', 'equipements_pour_lead', 'est_lead_signe', 'existing_lead_emails',
    'file_du_cockpit', 'find_client_by_email', 'find_client_by_ice_or_libelle',
    'find_client_by_phone', 'find_lead_id_by_phone', 'forecast_rollup', 'get_company_client',
    'get_company_lead', 'get_company_leads_by_ids', 'get_latest_lead_for_client', 'journal_relance',
    'kpi_cadences', 'kpi_premier_contact', 'lead_appointment_stats', 'lead_bills_for_devis',
    'lead_capi_identifiers', 'lead_card', 'lead_chatter_envelope', 'lead_contact_identifiers',
    'lead_criteria_for_territoire', 'lead_current_stage', 'lead_devis_ids_by_id', 'lead_du_devis',
    'lead_en_attente_ou_veille', 'lead_ids_anonymises', 'lead_ids_by_contact', 'lead_ouvert_par', 'client_ouvert_par',
    'lead_ids_du_responsable', 'lead_ids_par_identifiant', 'lead_jalons_devis',
    'lead_known_field_codes', 'lead_merge_fields', 'lead_provenance_champs_energie_toit',
    'lead_provenance_omissions', 'lead_provenance_stamp', 'lead_signe_q',
    'lead_touchpoints_attribution', 'lead_values_changed_since', 'leads_callback_sla_depasse',
    'leads_chauds_non_contactes', 'leads_en_portee', 'leads_export_rows',
    'leads_froid_sans_raison', 'leads_matching_regles',
    'leads_actifs_sans_prochaine_etape', 'leads_parques_sans_touche',
    'leads_reveil_aveugle', 'leads_fermes_avec_touche_ouverte', 'saisies_joint_anormales',
    'leads_meta_sla_depasse', 'leads_rappel_demande', 'leads_recents_pour_couverture',
    'leads_response_time_rows', 'leads_signes_sans_devis_accepte', 'leads_sla_depasse',
    'leads_source_campagne', 'leads_utilisant_produit', 'leads_ville_rows', 'leads_visibles',
    'ma_file_commercial_items', 'mesure_cadence', 'meta_lead_match_coverage',
    'metrique_pipeline_pondere', 'nb_devis_envoyes_periode', 'new_leads_by_mode_meta',
    'normalize_email_key', 'normalize_name_key', 'normalize_phone_key', 'objection_mining_rows',
    'occupation_jour_pour_devis', 'organic_referral_lead_series', 'partager_oppositions', 'partenaire_peut_soumettre',
    'partenaire_pour_certification', 'partenaires_certifies_qs', 'peut_contacter',
    'pipeline_pondere_par_entite', 'pipeline_stage_order', 'portee_leads',
    'portefeuille_commercial', 'prochaine_touche_par_lead', 'profil_activite_pour_devis',
    'ids_leads_pour_recherche', 'nom_affiche_lead_sous_requete', 'provenance_site',
    'rechercher_leads_minimal', 'reconciliation_lead_rows',
    'register_metric_adapters', 'relance_etapes_dues', 'relance_etapes_periode', 'relances_du_jour',
    'releve_commissions_partenaire', 'releve_declare_ci', 'repere_toit', 'reporting_lead_rows',
    'resume_portail_partenaire', 'revenu_attribue_campagne', 'revenu_pipeline_pondere_par_mois',
    'salle_vente_analytics', 'salle_vente_summary_for_lead', 'signed_lead_phone_keys',
    'signed_leads_for_campaigns', 'site_du_client', 'site_location_for_devis', 'ville_de_calcul_du_client',
    'site_profile_for_client',
    'toiture_pour_devis',
    'soumissions_partenaire_portail', 'specialites_partenaire_cles', 'stats_equipe',
    'telephones_cibles_activites', 'trier_file_du_jour', 'ville_effective', 'visite_point_eau_du_lead',
    'arrivee_lead_meta', 'hors_heures_ouvrees', 'lead_porte_note', 'porte_une_opposition',
]


def arrivee_lead_meta(lead, created_time=None):
    """CADV41 — l'heure réelle d'une demande Meta : ``created_time`` de l'événement
    (forme webhook ou pull), sinon la date d'arrivée posée sur la fiche (MRY0)."""
    from .leads_meta import _parse_meta_created_time

    return _parse_meta_created_time(created_time) or lead.date_creation


def hors_heures_ouvrees(company, instant=None):
    """CADV41 — ``dispatch.hors_heures`` pour un appelant d'une autre app."""
    from .dispatch import hors_heures

    return hors_heures(company, instant)


def lead_porte_note(lead, corps):
    """CADV41 — le chatter du lead porte-t-il déjà cette note exacte ?"""
    from .models import LeadActivity

    return LeadActivity.objects.filter(
        company_id=lead.company_id, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=corps).exists()


def porte_une_opposition(company_id, email=None, telephone=None, whatsapp=None):
    """AMSG91 — ``leads_doublons.porte_une_opposition`` pour une autre app."""
    from .leads_doublons import porte_une_opposition as _porte

    return _porte(company_id, email, telephone, whatsapp)


def cibles_du_sujet(company, subject_identifier):
    """TCH154 — ``dsr_provider.cibles_du_sujet`` pour ``taches`` (porte d'effacement, lecture seule)."""
    from .dsr_provider import cibles_du_sujet as _cibles

    return _cibles(company, subject_identifier)


def libelle_champ_lead(champ, lead=None):
    """Le nom d'un champ du lead tel que sa fiche l'affiche, ou ``None`` : lu par
    les phrases de la conception (ventes) sans importer ``crm.activity``.

    L5F-198 (fondateur, 27/12/2026) — ``facture_hiver`` suit la case « L'été est
    différent de l'hiver ? » (``lead.ete_differente``, ``SectionEnergie.jsx``) ;
    sans ``lead`` : le libellé case non cochée."""
    from .activity import TRACKED_FIELDS

    if champ == 'facture_hiver':
        return ('Facture Hiver (MAD/mois)' if getattr(lead, 'ete_differente', False)
                else 'Facture mensuelle (MAD/mois)')
    if champ == 'facture_ete':
        return 'Facture Été (MAD/mois)'
    return TRACKED_FIELDS.get(champ)


def libelle_raison_froid(code):
    """L5F-296 — le libellé français d'une raison de mise au Froid
    (``Lead.ParcRaison``), ou ``None`` pour un code inconnu ou vide : lu par
    le contrôle du suivi, qui n'importe pas le modèle."""
    from .models import Lead

    if not isinstance(code, str) or not code:
        return None
    return dict(Lead.ParcRaison.choices).get(code)


def lead_efface(lead):
    """Relecture E3 B1 — le lead a-t-il été effacé (loi 09-08, DSR ou
    rétention) ? ``anonymiser_lead`` pose ``nom`` AVANT le save du scrub :
    l'état de l'instance suffit (aucun drapeau de fil). Lu par la relance de la
    conception (ventes) pour ne jamais recopier une valeur effacée."""
    from .dsr_provider import LEAD_NOM_ANONYMISE

    return lead is not None and getattr(lead, 'nom', None) == LEAD_NOM_ANONYMISE


def lead_efface_sous_verrou(company, lead_id):
    """Relecture E3 B1(b) — VERROUILLE la ligne du lead de ``company``
    (``select_for_update``, corbeille comprise) et dit s'il est effacé ou
    disparu. À appeler dans une transaction : l'UPDATE du scrub
    d'``anonymiser_lead`` prend ce même verrou, les deux se sérialisent."""
    from .dsr_provider import LEAD_NOM_ANONYMISE
    from .models import Lead

    nom = (Lead.all_objects.select_for_update().filter(company=company, pk=lead_id)
           .values_list('nom', flat=True).first())
    return nom is None or nom == LEAD_NOM_ANONYMISE


def renvois_de_visite_par_lead(company, lead_ids):
    """AVIS70 — ``{lead_id: [horodatages]}`` des notes « visite renvoyée au
    commercial » (``visites_retour_lead._VISITE_CHATTER['a_refaire']``) posées
    au chatter des leads ``lead_ids`` de ``company``. Le renvoi n'a AUCUNE
    autre trace durable (la photo à refaire est remplacée, la mesure vidée) :
    le tableau de bord des visites (« validée du premier coup ») le lit ICI,
    en lecture seule, une requête pour N leads."""
    from .models import LeadActivity
    from .visites_retour_lead import _VISITE_CHATTER

    ids = list(lead_ids or [])
    if not ids or company is None:
        return {}
    par_lead = {}
    for lead_id, quand in LeadActivity.objects.filter(
            company=company, lead_id__in=ids, kind=LeadActivity.Kind.NOTE,
            body__startswith=_VISITE_CHATTER['a_refaire'],
    ).values_list('lead_id', 'created_at'):
        par_lead.setdefault(lead_id, []).append(quand)
    return par_lead


def ligne_assignable(user):
    """ACHT1504 — une ligne de ``GET crm/assignable-users/`` (contrat
    ``contract_samples/assignable_users.json``). ``nom`` = la personne telle
    qu'un écran l'affiche (D-CHL5-25) : prénom et nom, à défaut l'adresse
    courriel, à défaut un libellé neutre — jamais l'identifiant de connexion.
    Les clés historiques (``username``, ``first_name``, ``poste``,
    ``avatar_url``) restent servies telles quelles pour leurs lecteurs."""
    from authentication.avatars import presign_avatar
    nom = ((user.get_full_name() or '').strip() or (user.email or '').strip()
           or "un membre de l'équipe")
    return {
        'id': user.id,
        'username': user.username,
        'first_name': user.first_name or '',
        'last_name': user.last_name or '',
        'nom': nom,
        'poste': user.poste or None,
        'avatar_url': presign_avatar(user.avatar_key),
    }


def suivi_du_lead(company, lead_id):
    """ACHT1501 / ACHT1502 — ce que le chantier lit du lead ``lead_id`` de
    ``company`` en UNE requête : ``{'civilite', 'commercial'}``. ``civilite``
    = « M. » / « Mme » saisie sur le lead, ``None`` sinon (jamais un genre
    supposé) ; ``commercial`` = le compte ``Lead.owner`` (l'appelant en tire
    le nom et le téléphone), ``None`` sans lead, lead d'une autre société ou
    lead sans commercial. Lecture seule."""
    from .models import Lead
    vide = {'civilite': None, 'commercial': None}
    if not lead_id or company is None:
        return vide
    lead = (Lead.objects.filter(company=company, pk=lead_id)
            .select_related('owner').first())
    if lead is None:
        return vide
    return {'civilite': (lead.civilite or '').strip() or None,
            'commercial': lead.owner}


def commercial_du_lead(company, lead_id):
    """ACHT1410 — nom du commercial (``Lead.owner``) du lead ``lead_id`` de
    ``company`` : prénom et nom, à défaut le courriel (D-CHL5-25 : jamais
    l'identifiant de connexion) ; ``None`` sans lead, lead d'une autre société
    ou lead sans commercial (jamais un nom inventé). Une requête."""
    owner = suivi_du_lead(company, lead_id)['commercial']
    if owner is None:
        return None
    return (owner.get_full_name() or '').strip() or (owner.email or '').strip() or None


def derniers_contacts_par_lead(company, lead_ids):
    """ACHT1904 — ``{lead_id: horodatage}`` du dernier contact qui donne une
    nouvelle au client (appel, WhatsApp ou courriel notés ; un appel « non
    joint » n'en est pas une) pour les leads ``lead_ids`` de ``company``. Un
    lead sans contact est absent. Lecture seule, une requête pour N leads."""
    from django.db.models import Max
    return dict(activites_de_contact(company).filter(
        lead_id__in=list(lead_ids),
    ).order_by().values_list('lead_id').annotate(d=Max('created_at')))


def activites_de_contact(company):
    """Les lignes du journal de ``company`` qui sont un contact (ACHT1904) —
    LA définition, partagée avec la liste des leads (L5F-298)."""
    from .models import LeadActivity
    genres = LeadActivity.Kind
    return LeadActivity.objects.filter(
        company=company,
        kind__in=(genres.APPEL, genres.WHATSAPP, genres.EMAIL),
    ).exclude(kind=genres.APPEL, outcome='non_joint')


def pages_equipe_visibles(user):
    """L5F-291 — les pages d'équipe qui ont un contenu pour ``user`` (le menu
    ne montre que celles-là), avec les conditions des pages elles-mêmes :
    ``dispatch.pilote`` (cockpit d'équipe) et
    ``dispatch.attribution_a_un_contenu`` (attribution des leads). Tout est
    faux pour un compte anonyme, du portail, sans société ou sans ``crm_voir``.
    Deux requêtes au maximum."""
    from core.permissions import _user_has_or_legacy
    from . import dispatch
    equipes = []
    if (_user_has_or_legacy(user, 'crm_voir')
            and getattr(user, 'portee', 'interne') == 'interne'):
        equipes = dispatch.equipes_de_la_societe(user)
    return {
        'cockpit_equipe_visible': any(dispatch.pilote(user, e) for e in equipes),
        'attribution_leads_visible': bool(equipes) and (
            dispatch.attribution_a_un_contenu(user, equipes)),
    }


def rang_etape(stage_key):
    """L5F-060 — le rang d'avancement d'une étape du funnel pour les AUTRES
    apps (Froid se range sous Nouveau) ; la règle vit dans ``fiche_funnel``."""
    from .fiche_funnel import _rang_funnel
    return _rang_funnel(stage_key)


def nb_clients_releve_mensuel(company):
    """TP-47 — combien de clients de ``company`` ont choisi le relevé de compte
    envoyé chaque mois."""
    from .models import Client
    return Client.objects.filter(
        company=company, releve_mensuel_auto=True).count()
