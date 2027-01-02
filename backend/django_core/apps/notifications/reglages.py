"""NT-30 — les réglages d'une personne, par famille.

Une famille par ligne de l'écran « Mes notifications », dans cet ordre. Le
niveau d'une famille (Tout, L'important, Rien) décide de ce qui sort de
l'application ; la cloche, elle, garde la liste complète. Les types que rien
n'envoie (``SANS_EMETTEUR``) ou qui ne vont qu'aux comptes portail n'y sont pas.
"""
from .models import NotificationPreference
from .types_evenements import EventType as E

ADMINISTRATION = 'Administration'
FAMILLES = {
    'Devis et signatures': (
        E.DEVIS_ACCEPTED, E.DEVIS_OPENED, E.DEVIS_REPLY, E.DEVIS_NUDGE_DUE,
        E.DEVIS_SUPERIOR_CONTACT_REQUESTED, E.DEVIS_EXPIRED),
    'Prospects et relances': (
        E.LEAD_ASSIGNED, E.LEAD_NEW, E.RELANCE_DUE, E.PREMIER_CONTACT_DEPASSE,
        E.LEAD_NON_CONTACTE, E.HOT_LEAD_UNREAD, E.CLIENT_CONTACT_REQUEST,
        E.LEAD_CALLBACK_REQUESTED, E.LEAD_CALLBACK_SLA_BREACH,
        E.COMPTE_A_REACTIVER, E.LEAD_RATTRAPE, E.CRM_BILAN_HEBDO,
        E.VISITEUR_APPAREIL_PARTAGE, E.VISITEUR_CONCURRENT_SUSPECTE),
    'Visites techniques': (
        E.VISITE_TERRAIN_ASSIGNEE, E.VISITE_TERRAIN_A_VALIDER,
        E.VISITE_TERRAIN_VALIDEE, E.VISITE_TERRAIN_A_REFAIRE,
        E.VISITE_RETOUR_TERRAIN),
    'Chantiers et interventions': (
        E.CHANTIER_ASSIGNE, E.INTERVENTION_ASSIGNEE,
        E.INTERVENTION_REPLANIFIEE, E.INTERVENTION_ANNULEE, E.CHANTIER_DUE,
        E.CHANTIER_MATERIEL_CONFIRME, E.DOSSIER_ECHEANCE_DEPASSEE,
        E.CHANTIER_LIEN_DEMANDE,
        E.OUTILLAGE_CALIBRATION_PROCHE, E.INCIDENT_CRITICAL),
    'Service après-vente': (
        E.SAV_TICKET_ASSIGNE, E.SAV_TICKET_OPENED, E.SAV_TICKET_BREACHING,
        E.SAV_ACTIVITE_DUE, E.SAV_TICKET_FOLLOWED_UPDATE, E.SAV_TICKET_RESOLU,
        E.SAV_EQUIPEMENT_REMPLACE, E.SAV_VISITES_AUTO_GENEREES,
        E.MAINTENANCE_DUE, E.WARRANTY_EXPIRING, E.PORTAIL_DEMANDE_CLIENT,
        E.SAV_DEMANDE_CONTRAT_PORTAIL, E.MONITORING_SOUS_PERFORMANCE,
        E.MONITORING_RAPPORT),
    'Tâches et rendez-vous': (
        E.APPOINTMENT_REMINDER, E.TACHES_RAPPEL, E.TACHES_RELANCE,
        E.TACHES_PLAN_DU_JOUR, E.TACHES_BILAN_SOIR, E.SNOOZE_REVEIL),
    'Facturation': (
        E.FACTURE_OVERDUE, E.FACTURE_PAYEE, E.TRANCHE_A_FACTURER,
        E.BON_COMMANDE_CREE),
    'Stock et achats': (
        E.STOCK_LOW, E.STOCK_EXPIRATION_SOON, E.BCF_LATE, E.BCF_CANCELLED,
        E.BCF_RELANCE_PROPOSEE, E.DA_DECIDEE, E.DA_SOUMISE_STALE,
        E.SUPPLIER_DOC_EXPIRING, E.FOURNISSEUR_CANDIDATURE),
    'Messages et annonces': (
        E.CHAT_MESSAGE, E.CHAT_MENTION, E.DIGEST, E.ANNONCE_PUBLISHED,
        E.ANNONCE_READ_REMINDER, E.PRODUCT_ANNOUNCEMENT,
        E.MAINTENANCE_WINDOW_ANNOUNCED),
    'Documents et approbations': (
        E.APPROVAL_REQUESTED, E.APPROVAL_REMINDER, E.APPROVAL_ESCALATED,
        E.APPROVAL_DECIDED, E.GED_SIGNATURE_EXPIRATION_PROCHE,
        E.EXPORT_REVERSIBILITE_PRET, E.TRAVAIL_DE_FOND_ECHOUE,
        E.UXVIEWS_FAVORIS_OBSOLETES, E.UXVIEWS_VUE_EQUIPE_MODIFIEE),
    ADMINISTRATION: (
        E.SECURITY_ALERT, E.SECURITY_CHANGE, E.IMPERSONATION_REQUESTED,
        E.COHERENCE_VIOLATION, E.API_WEBHOOK_DESACTIVE,
        E.USAGE_QUOTA_SEUIL_FRANCHI,
        E.ADSENGINE_ALERT, E.SLA_CREDIT_RECALCULE, E.TRUST_CENTER_AUDIT_EXPIRE,
        E.FETES_MOBILES_A_SAISIR, E.ADMIN_ALERTE, E.REGLAGES_INFO),
}
FAMILLE_DE = {t: nom for nom, types in FAMILLES.items() for t in types}

#: « Toujours envoyées, sans réglage » : le compte, ce qui attend la décision
#: de la personne, un message qui la nomme. L'e-mail reste à son choix.
OBLIGATOIRES = frozenset({
    E.SECURITY_ALERT, E.SECURITY_CHANGE, E.CHAT_MENTION,
    E.APPROVAL_REQUESTED, E.APPROVAL_REMINDER, E.APPROVAL_ESCALATED,
})


def types_reglables(user):
    """Ce que ``user`` peut recevoir un jour, dans l'ordre de l'écran (NT-07,
    NT-33) ; l'administration n'écrit qu'à l'encadrement."""
    from .droits import peut_voir
    from .services import est_manager
    encadre = est_manager(user)
    return [
        t for nom, types in FAMILLES.items()
        if nom != ADMINISTRATION or encadre
        for t in types if peut_voir(user, t)]


def regler(user, reglages):
    """Écrit plusieurs réglages d'un coup. ``defaut`` efface le choix de la
    personne (c'est ainsi qu'un geste s'annule exactement)."""
    from django.db import transaction

    from .defauts_role import defauts_de
    with transaction.atomic():
        for reglage in reglages:
            cle = {'user': user, 'event_type': reglage['event_type']}
            canaux = {c: reglage[c] for c in ('in_app', 'email', 'push')
                      if c in reglage}
            if reglage.get('defaut'):
                NotificationPreference.objects.filter(**cle).delete()
            elif canaux:
                choix, _ = NotificationPreference.objects.get_or_create(
                    user=user, event_type=reglage['event_type'],
                    defaults={'company': user.company,
                              **defauts_de(user, reglage['event_type'])})
                for champ, valeur in {
                        'company': user.company, **canaux}.items():
                    setattr(choix, champ, valeur)
                choix.save()
