"""Selectors du module Portail client (``apps.portail``).

Point d'entrée des LECTURES cross-app du domaine portail (CLAUDE.md : les autres
apps lisent ``portail`` via ``apps.portail.selectors`` ou par string-FK, jamais
via ``apps.portail.models``).

À la sortie de compta (ODX12), les lecteurs internes de ``ComptePortailClient``
(les vues publiques tokenisées ``portail_mon_releve`` / ``portail_contester_
facture`` de compta, et le sélecteur lecture de ``apps.contrats``) passaient
par le shim compta. Correctif CI SOLMVP — ``compta`` est désormais une
coquille parquée SANS AUCUNE url (``core.parked``) : ``portail_mon_releve``
est relogée nativement dans ``apps.portail.public_views``/``public_urls``
(elle ne lisait que ``apps.ventes.selectors``, resté en périmètre MVP
solaire). ``portail_contester_facture`` reste hors périmètre : elle créait
une ``litiges.Reclamation``, et ``litiges`` est lui-même une app parquée. Ce
module est le point d'accès stable pour toute future lecture fine — jamais un
import direct de ``apps.portail.models`` depuis l'extérieur.
"""
from .models import (
    ComptePortailClient, DemandeTicketPortail, JalonChantierPortail,
)


# ── AUD138 — État d'activation du compte portail d'un client ────────────────

def etat_compte_portail_client(company_id, client_id):
    """AUD138/AUD148 — ``(id, actif, derniere_connexion)`` du compte portail
    d'un client, ou ``None`` s'il n'en a pas.

    UNE requête pour les deux besoins de la garde portail : savoir si l'accès
    est révoqué, et savoir si l'horodatage de connexion mérite d'être
    rafraîchi. Lecture seule, jamais un import de ``apps.portail.models``
    depuis l'extérieur.
    """
    if not company_id or not client_id:
        return None
    return (
        ComptePortailClient.objects
        .filter(company_id=company_id, client_id=client_id)
        .values_list('id', 'actif', 'derniere_connexion')
        .first()
    )


def compte_portail_client_actif(company_id, client_id):
    """AUD138 — Tri-état de l'accès portail d'un client, SANS import modèle.

    Renvoie ``True`` (compte portail actif), ``False`` (compte portail
    explicitement RÉVOQUÉ) ou ``None`` (aucun compte portail enregistré).

    La distinction ``False``/``None`` est volontaire : la révocation est un
    ACTE tracé sur une ligne existante (``ComptePortailClient.actif``), alors
    que l'absence de ligne veut simplement dire que le client n'a jamais eu de
    magic-link — son compte utilisateur JWT (mécanisme primaire NTPRT2) reste
    seul juge. Un appelant qui traiterait ``None`` comme un refus fermerait le
    portail à tous les comptes provisionnés avant FG228.

    Point d'entrée cross-app LECTURE SEULE (``apps.roles.permissions`` le lit
    pour la garde de portée) — jamais un import de ``apps.portail.models``.
    """
    etat = etat_compte_portail_client(company_id, client_id)
    return None if etat is None else etat[1]


def acces_portail_client(company_id, client_id):
    """D-CHL5-44 — l'accès de CONNEXION d'un client à son espace : ``True`` (un
    compte utilisateur actif), ``False`` (accès retiré), ``None`` (jamais créé).
    Le seul lien magique ne compte pas : sans compte utilisateur, la page de
    connexion ne laisse pas entrer. Lecture seule."""
    if not company_id or not client_id:
        return None
    from authentication.models import CustomUser
    actifs = set(CustomUser.objects.filter(
        company_id=company_id, portee=CustomUser.PORTEE_PORTAIL_CLIENT,
        portail_client_id=client_id).values_list('is_active', flat=True))
    if compte_portail_client_actif(company_id, client_id) is False:
        return False
    return (True in actifs) if actifs else None


# ── XSAV22 — Déflection KB sur le portail client ────────────────────────────

def client_par_token_acces(token):
    """NTSRV2 — ``(company_id, client_id)`` du compte portail ACTIF portant ce
    jeton d'accès, ou ``None``.

    Point d'entrée cross-app LECTURE SEULE pour ``apps.sav`` (formulaire
    portail public → ticket SAV) : la société n'est JAMAIS lue du corps de la
    requête, elle est déduite du jeton. Un jeton inconnu, vide ou dont le
    compte a été révoqué (``actif=False``) renvoie ``None`` — l'appelant
    répond alors 404 sans fuite d'information."""
    token = (token or '').strip()
    if not token:
        return None
    return (ComptePortailClient.objects
            .filter(token_acces=token, actif=True)
            .values_list('company_id', 'client_id')
            .first())


def demandes_ticket_count(company):
    """XSAV22 — Nombre total de demandes de ticket SAV soumises via le
    portail pour ``company``. Point d'entrée cross-app pour
    ``apps.sav.selectors.ratio_deflection_kb`` (jamais un import de
    ``apps.portail.models`` depuis sav)."""
    if company is None:
        return 0
    return DemandeTicketPortail.objects.filter(company=company).count()


# ── CHT10 — Jalons de chantier publiés au portail ────────────────────────────

def jalons_du_chantier(company, chantier_id):
    """CHT10 — Jalons portail d'UN chantier, scopés société, dans l'ordre
    d'affichage. Point d'entrée cross-app (``installations`` lit via ce
    sélecteur — jamais un import de ``apps.portail.models``)."""
    if not company or not chantier_id:
        return JalonChantierPortail.objects.none()
    return (JalonChantierPortail.objects
            .filter(company=company, chantier_id=chantier_id)
            .order_by('ordre', 'id'))


def message_arabe_du_suivi(chantier, url):
    """Question N — le message arabe du lien de suivi d'un client réglé en arabe ;
    ``None`` : le message français de l'appelant."""
    from apps.installations.nom_client import nom_affiche_client

    from . import messages_arabe
    client = chantier.client
    if not messages_arabe.en_arabe(client):
        return None
    return messages_arabe.message_lien_suivi(nom_affiche_client(client.prenom, client.nom), url)


# ── « Ce que vous nous avez envoyé » ────────────────────────────────────────

def documents_deposes_par_le_client(company, client_id):
    """Les dépôts du client lui-même (tracés « via portail »), jamais ceux saisis par le bureau.
    Ni traitement ni commentaire interne."""
    from django.contrib.contenttypes.models import ContentType

    from apps.audit.models import AuditLog

    from .models import DocumentClientPortail

    documents = list(DocumentClientPortail.objects.filter(
        company=company, client_id=client_id).order_by('-date_depot', '-id'))
    du_client = set(AuditLog.objects.filter(
        company=company, via_portail=True, action=AuditLog.Action.CREATE,
        content_type=ContentType.objects.get_for_model(DocumentClientPortail),
        object_id__in=[str(d.pk) for d in documents]).values_list('object_id', flat=True))
    return [{'id': d.pk, 'nom': d.libelle or d.fichier_filename or 'Document',
             'type': d.get_type_document_display(), 'date': d.date_depot.isoformat()}
            for d in documents if str(d.pk) in du_client]
