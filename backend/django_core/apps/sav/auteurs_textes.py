"""Qui a écrit chaque texte libre du SAV (``core.texte_libre``).

Lecture des seuls modèles du SAV. Sans trace : auteur inconnu (``None``).
"""
from datetime import timedelta

from django.db.models import Q

from core.texte_libre import declarer_auteur

#: Écart toléré entre les deux horodatages d'une ligne jamais retouchée.
INTACT = timedelta(seconds=1)


def _dernier_auteur(ticket_id, condition):
    """``(trouvé, id du compte)`` de la dernière ligne de journal retenue."""
    from .models import TicketActivity
    lignes = list(TicketActivity.objects.filter(condition, ticket_id=ticket_id)
                  .order_by('-created_at', '-id')
                  .values_list('user_id', flat=True)[:1])
    return (True, lignes[0]) if lignes else (False, None)


def _modification(champ):
    from .models import TicketActivity
    return Q(kind=TicketActivity.Kind.MODIFICATION, field=champ[:100])


def auteur_ticket(ticket, champ):
    """Dernière ligne du journal sur le champ. Sans ligne : le créateur pour la
    description et les instructions (saisies à la création, journalisées à
    toute retouche), sinon inconnu. Le motif d'annulation se lit aussi dans
    la note que pose l'annulation."""
    condition = _modification(champ)
    if champ == 'motif_annulation':
        condition |= Q(body=f'Ticket annulé : {ticket.motif_annulation}')
    trouve, user_id = _dernier_auteur(ticket.pk, condition)
    if trouve or champ not in ('description', 'instructions'):
        return user_id
    return ticket.created_by_id


def auteur_activite(activite, champ):
    return activite.user_id


def auteur_note_checklist(item, champ):
    return _dernier_auteur(item.ticket_id, _modification(f'checklist:{item.cle}'))[1]


def auteur_feuille(feuille, champ):
    """``champ`` = ``valeurs:<clé>`` (un texte de la feuille)."""
    cle = champ.partition(':')[2]
    return _dernier_auteur(feuille.ticket_id, _modification(f'feuille:{cle}'))[1]


def auteur_fiche_intacte(objet, champ):
    """Fiche sans journal : le créateur tant qu'elle n'a jamais été retouchée."""
    if objet.date_modification - objet.date_creation > INTACT:
        return None
    return objet.created_by_id


def auteur_createur(objet, champ):
    """Champ qui ne se saisit qu'à la création."""
    return objet.created_by_id


def declarer():
    declarer_auteur('sav.ticket', auteur_ticket)
    declarer_auteur('sav.ticketactivity', auteur_activite)
    declarer_auteur('sav.ticketchecklistitem', auteur_note_checklist)
    declarer_auteur('sav.ticketworksheet', auteur_feuille)
    for modele in ('sav.equipement', 'sav.warrantyclaim',
                   'sav.alarmeonduleur', 'sav.kbarticle'):
        declarer_auteur(modele, auteur_fiche_intacte)
    declarer_auteur('sav.equipementdowntime', auteur_createur)
