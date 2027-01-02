"""PT-35 (D-PP-24) — la panne que le client signale depuis son lien de suivi, et
le fil où il répond sans ouvrir une seconde demande.

Une panne EST un ticket SAV : même numérotation, même délai, même écran que les
autres. Le client la suit sur la page du ticket (``/suivi/<jeton>``)."""
import logging
from datetime import timedelta

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from .models import Ticket, TicketActivity

logger = logging.getLogger(__name__)

#: Marque, dans l'historique du ticket, ce que le client a écrit lui-même.
CHAMP_CLIENT = 'reponse_client'
LONGUEUR_MAX = 4000
#: Comme le QR d'un équipement : au plus 3 pannes signalées par chantier en 24 h.
PLAFOND_24H = 3
#: RES-2 — la réponse du serveur s'est perdue et le client renvoie : le même
#: message dans ce délai n'est écrit qu'une fois.
RENVOI = timedelta(hours=1)
#: La mention qu'un message envoyé avec une photo porte dans le fil.
PHOTO_JOINTE = '\n(Photo jointe)'


class PhotoRefusee(Exception):
    """La photo n'est pas lisible : phrase à montrer, rien n'est créé."""


def _stocker(photo, company):
    if photo is None:
        return None
    from apps.records.storage import store_attachment
    donnees, refus = store_attachment(photo, company=company)
    if donnees is None:
        raise PhotoRefusee(refus)
    return donnees


def _joindre(ticket, donnees):
    if donnees:
        from apps.records.models import Attachment
        Attachment.objects.create(
            company=ticket.company, object_id=ticket.pk,
            content_type=ContentType.objects.get_for_model(Ticket), **donnees)


def _prevenir(ticket, titre, corps):
    """Le technicien du ticket, sinon ceux que la société a désignés."""
    from apps.notifications.services import notify_many, resolve_recipients
    from apps.notifications.types_evenements import EventType
    evenement, technicien = EventType.SAV_TICKET_FOLLOWED_UPDATE, ticket.technicien_responsable
    try:
        notify_many([technicien] if technicien is not None and technicien.is_active
                    else resolve_recipients(ticket.company, evenement),
                    evenement, titre, body=corps, link=f'/sav?id={ticket.pk}',
                    company=ticket.company)
    except Exception:  # noqa: BLE001 — la réponse du client est déjà enregistrée (D-ENF22-BLE001)
        logger.warning('PT-35 : SAV non prévenu (ticket %s)', ticket.pk, exc_info=True)


def _du_client(installation):
    return Ticket.objects.filter(
        company=installation.company, installation=installation, annule=False,
        type=Ticket.Type.CORRECTIF)


def signaler_panne(installation, description, photo=None):
    """Le ticket de la panne. Le même texte envoyé deux fois en 24 h rend le
    ticket déjà ouvert ; au-delà du plafond, le texte s'ajoute au dernier."""
    from apps.ventes.utils.references import create_with_reference

    from .services import poser_sla_due_at
    donnees = _stocker(photo, installation.company)
    with transaction.atomic():
        type(installation).objects.select_for_update().filter(pk=installation.pk).values('pk').first()
        recents = list(_du_client(installation).filter(
            date_creation__gte=timezone.now() - timedelta(hours=24)).order_by('-date_creation'))
        ouverts = [t for t in recents if peut_repondre(t)]
        # Un ticket clos ne reprend pas : la panne revenue ouvre le sien.
        deja = next((t for t in ouverts if t.description == description), None)
        if deja is None and len(recents) >= PLAFOND_24H:
            deja = (ouverts or recents)[0]
            if _ajouter(deja, description, donnees):
                _prevenir_reponse(deja, description)
        elif deja is not None and donnees:
            # Le premier envoi est arrivé sans la photo que le client ajoute en renvoyant.
            _ajouter(deja, description, donnees, depuis=timedelta(hours=24))
        if deja is not None:
            deja.ensure_share_token()
            return deja
        ticket = poser_sla_due_at(create_with_reference(
            Ticket, 'SAV', installation.company, lambda ref: Ticket.objects.create(
                reference=ref, company=installation.company, client=installation.client,
                installation=installation, type=Ticket.Type.CORRECTIF,
                description=description, date_ouverture=timezone.localdate())))
        ticket.ensure_share_token()
        _ajouter(ticket, description, donnees)  # le premier message de son fil
    # Le SAV est déjà prévenu de tout nouveau ticket (``notifications.signals``) :
    # une seule alerte par panne.
    return ticket


def pannes_du_client(installation):
    """Les pannes ouvertes que le client peut suivre (trois au plus)."""
    return [{'reference': t.reference, 'statut': t.get_statut_display(),
             'jeton': t.share_token}
            for t in _du_client(installation).exclude(share_token__isnull=True)
            .exclude(share_token='').exclude(statut=Ticket.Statut.CLOTURE)
            .order_by('-date_creation')[:3]]


def pannes_signalees_par_lien(company, client_id):
    """Question J (fondateur, 02/01/2027) — les pannes que le client a signalées depuis
    son lien, pour son espace à onglets : la plus récente d'abord. Ce qui les reconnaît :
    personne de l'équipe n'a ouvert le ticket, et le client y a écrit."""
    if company is None or not client_id:
        return []
    mots = TicketActivity.objects.filter(ticket=OuterRef('pk'), field=CHAMP_CLIENT)
    return [{
        'ticket_id': t.pk, 'reference': t.reference, 'description': t.description or '',
        'statut': t.statut, 'statut_display': t.get_statut_display(),
        'ouverte': t.statut not in (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE),
        'chantier_id': t.installation_id, 'date_creation': t.date_creation.isoformat(),
        'jeton': t.share_token or None,
    } for t in Ticket.objects.filter(
        Exists(mots), company=company, client_id=client_id, annule=False,
        type=Ticket.Type.CORRECTIF, created_by__isnull=True).order_by('-date_creation', '-pk')]


def pannes_ouvertes_du_bureau(user):
    """MATIN-1 — les pannes dites par le lien du client et pas réglées, pour l'écran « À traiter »
    du portail : les mêmes que ``user`` lit dans le SAV (``TicketViewSet.get_queryset``)."""
    from apps.installations.nom_client import nom_affiche_client
    from authentication.scoping import scope_queryset
    mots = TicketActivity.objects.filter(ticket=OuterRef('pk'), field=CHAMP_CLIENT)
    lignes = []
    for t in scope_queryset(Ticket.objects.filter(
            Exists(mots), company=user.company, client__is_anonymized=False, annule=False, created_by__isnull=True,
            type=Ticket.Type.CORRECTIF, statut__in=Ticket.OPEN_STATUTS,
    ), user, ['technicien_responsable', 'created_by']).select_related('client', 'technicien_responsable'):
        tech = t.technicien_responsable
        lignes.append({
            'ticket_id': t.pk, 'client_nom': nom_affiche_client(t.client.prenom, t.client.nom),
            'objet': t.reference, 'texte': t.description or '', 'etat': t.get_statut_display(),
            'confie_a': (tech.get_full_name() or tech.username) if tech else None, 'depuis': t.date_creation})
    return lignes


def ticket_du_jeton(token):
    """Le ticket que désigne le jeton public (le jeton EST l'autorisation), ou None."""
    if not token:
        return None
    return Ticket.objects.select_related(
        'company', 'technicien_responsable').filter(share_token=token).first()


def peut_repondre(ticket):
    return not ticket.annule and ticket.statut != Ticket.Statut.CLOTURE


def repondre(ticket, texte, photo=None):
    """Ce que le client ajoute, dans le fil du ticket. Le statut ne change pas."""
    if not _deja_ecrit(ticket, texte, photo) and _ajouter(
            ticket, texte, _stocker(photo, ticket.company)):
        _prevenir_reponse(ticket, texte)


def _prevenir_reponse(ticket, texte):
    _prevenir(ticket, f'Le client a répondu — {ticket.reference}', texte[:300])


def _deja_ecrit(ticket, texte, photo, depuis=RENVOI):
    return TicketActivity.objects.filter(
        ticket=ticket, company=ticket.company, field=CHAMP_CLIENT,
        body=texte + (PHOTO_JOINTE if photo else ''),
        created_at__gte=timezone.now() - depuis).exists()


def _ajouter(ticket, texte, donnees, depuis=RENVOI):
    """Écrit le message du client ; faux quand c'est un renvoi, déjà écrit."""
    with transaction.atomic():
        Ticket.objects.select_for_update().filter(pk=ticket.pk).values('pk').first()
        if _deja_ecrit(ticket, texte, donnees, depuis):
            return False
        TicketActivity.objects.create(
            company=ticket.company, ticket=ticket, user=None, kind=TicketActivity.Kind.NOTE,
            field=CHAMP_CLIENT, field_label='Message du client', visible_client=True,
            body=texte + (PHOTO_JOINTE if donnees else ''))
        _joindre(ticket, donnees)
    return True


def auteur_du_message(entree, company):
    """Qui a écrit, tel que le client le lit : « Vous », sinon le nom d'intervenant."""
    from apps.parametres.selectors import nom_intervenant
    return 'Vous' if entree.field == CHAMP_CLIENT else nom_intervenant(entree.user, company)


def fil_public(ticket):
    """Le fil lu par le client : ses messages et ceux que le SAV lui adresse
    (``visible_client``), du plus ancien au plus récent."""
    from apps.parametres.selectors import nom_intervenant
    entrees = (TicketActivity.objects
               .filter(company=ticket.company, ticket=ticket, visible_client=True)
               .select_related('user').order_by('created_at', 'id'))
    return [{'texte': e.body or '', 'le': e.created_at, 'du_client': e.field == CHAMP_CLIENT,
             'auteur': None if e.field == CHAMP_CLIENT else nom_intervenant(e.user, ticket.company)}
            for e in entrees]


def noter_demande_contrat(contrat, libelle, texte, demandeur):
    """NTPRT16 — la note d'une demande portail sur un contrat de maintenance.
    Rend ``(activité, nouvelle)`` ; RES-6 : la même demande renvoyée dans
    l'heure (réponse perdue) ne compte qu'une fois."""
    from apps.records.models import Activity

    champs = {
        'company': contrat.company, 'content_type': ContentType.objects.get_for_model(type(contrat)),
        'object_id': contrat.id, 'kind': Activity.Kind.NOTE, 'summary': libelle[:255],
        'body': f'[Portail client] {texte}', 'created_by': demandeur,
    }
    with transaction.atomic():
        type(contrat).objects.select_for_update().filter(pk=contrat.pk).values('pk').first()
        deja = Activity.objects.filter(**champs, created_at__gte=timezone.now() - RENVOI).first()
        if deja is not None:
            return deja, False
        return Activity.objects.create(**champs), True
