"""L5 SAV — D2 / XS-F2 : ce que la page publique ``/suivi/:token`` montre.

Lecture seule, à partir du ticket et de son historique. Rien d'autre que des
dates, un motif d'attente fermé et le contact de la société : ni note, ni nom,
ni prix, ni couverture de garantie.
"""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from .couverture import regle_a_distance
from .models import Ticket, TicketActivity

# D2 — le lien s'éteint ce nombre de jours après la clôture.
JOURS_APRES_CLOTURE = 90
# Seuls ces changements de l'historique sont visibles du client : une note ou
# un appel interne ne fait jamais bouger « Dernière mise à jour ».
_CHAMPS_VISIBLES = ('statut', 'annule', 'date_resolution')
_TERMINES = (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE)
_ETAPES = ('recue', 'prise_en_charge', 'intervention', 'resolu')
# Rang de l'étape EN COURS pour chaque statut (4 : tout est fait). « Nouveau » :
# reçue, et personne ne l'a encore prise en charge, rien n'est « en cours ».
_RANG = {
    Ticket.Statut.NOUVEAU: 1,
    Ticket.Statut.PLANIFIE: 2,
    Ticket.Statut.EN_COURS: 2,
    Ticket.Statut.RESOLU: 4,
    Ticket.Statut.CLOTURE: 4,
}


def _passages(ticket):
    """Changements de statut de l'historique, du plus ancien au plus récent."""
    return list(ticket.activites
                .filter(kind=TicketActivity.Kind.MODIFICATION, field='statut')
                .order_by('created_at', 'id')
                .values_list('new_value', 'created_at'))


def _jour(instant):
    return timezone.localdate(instant) if instant else None


def lien_eteint(ticket):
    """Clôturé depuis plus de 90 jours (dernier passage à « Clôturé » de
    l'historique, à défaut ``date_resolution``). Sans date connue, ou rouvert,
    le lien reste ouvert."""
    if ticket.statut != Ticket.Statut.CLOTURE:
        return False
    clotures = [quand for valeur, quand in _passages(ticket)
                if valeur == Ticket.Statut.CLOTURE.label]
    jour = _jour(clotures[-1]) if clotures else ticket.date_resolution
    if jour is None:
        return False
    return timezone.localdate() > jour + timedelta(days=JOURS_APRES_CLOTURE)


def _dates_des_etapes(ticket):
    passages = _passages(ticket)
    pris = [q for v, q in passages if v != Ticket.Statut.NOUVEAU.label]
    en_cours = [q for v, q in passages if v == Ticket.Statut.EN_COURS.label]
    resolus = [q for v, q in passages if v == Ticket.Statut.RESOLU.label]
    return (
        ticket.date_ouverture or _jour(ticket.date_creation),
        _jour(pris[0] if pris else ticket.date_premiere_reponse),
        _jour(en_cours[0]) if en_cours else None,
        ticket.date_resolution or (_jour(resolus[-1]) if resolus else None),
    )


def etapes(ticket):
    """Les quatre étapes ; une date seulement pour une étape faite et datée.
    Réglé à distance : aucune visite annoncée. Ticket annulé : aucune étape."""
    if ticket.annule:
        return []
    rang = _RANG.get(ticket.statut, 1)
    personne = ticket.statut == Ticket.Statut.NOUVEAU
    lignes = []
    for i, (cle, jour) in enumerate(zip(_ETAPES, _dates_des_etapes(ticket))):
        etat = 'fait' if i < rang else 'en_cours' if i == rang and not personne else 'a_venir'
        lignes.append({
            'cle': cle, 'etat': etat,
            'date': jour.isoformat() if jour and etat == 'fait' else None})
    if rang > 2 and regle_a_distance(ticket):
        lignes = [e for e in lignes if e['cle'] != 'intervention']
    return lignes


def _ouvert(ticket):
    return not ticket.annule and ticket.statut not in _TERMINES


def attente_motif(ticket):
    if not _ouvert(ticket):
        return None
    return ticket.attente_motif or (
        'client' if ticket.en_attente_client else None)


def prochaine_date(ticket):
    """Le rendez-vous (``date_tournee``), sinon la date où nous refaisons le
    point sur une attente. Jamais une date passée."""
    if not _ouvert(ticket):
        return None
    aujourdhui = timezone.localdate()
    candidates = (
        ('rendez_vous', ticket.date_tournee),
        ('point', ticket.attente_retour_le if attente_motif(ticket) else None),
    )
    for type_date, jour in candidates:
        if jour and jour >= aujourdhui:
            return {'type': type_date, 'date': jour.isoformat()}
    return None


def derniere_mise_a_jour(ticket):
    instant = (ticket.activites
               .filter(Q(visible_client=True)  # PT-35 : le fil lu par le client
                       | Q(kind=TicketActivity.Kind.MODIFICATION,
                           field__in=_CHAMPS_VISIBLES))
               .order_by('-created_at')
               .values_list('created_at', flat=True)
               .first())
    return max(filter(None, (instant, ticket.date_creation)), default=None)


def contact(ticket):
    """Téléphone et WhatsApp du profil de la société ; ``None`` si vide."""
    from apps.parametres.selectors import company_identity
    from apps.ventes.services import _build_wa_draft_url

    telephone = company_identity(ticket.company)['telephone'].strip()
    message = f'Bonjour, au sujet de ma demande {ticket.reference}'
    return {
        'telephone': telephone or None,
        'lien_whatsapp': (_build_wa_draft_url(telephone, message) or None)
        if telephone else None,
    }


def complements(ticket):
    """Les clés ajoutées à la réponse publique."""
    return {
        'date_modification': derniere_mise_a_jour(ticket),
        'etapes': etapes(ticket),
        'attente_motif': attente_motif(ticket),
        'prochaine_date': prochaine_date(ticket),
        'contact': contact(ticket),
    }
