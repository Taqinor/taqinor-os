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


#: Textes qu'un compte sans le droit COMPLÈTE (``TicketSerializer.champs_ajoutables``).
COMPLETES = ('description', 'instructions')


def rejouer(createur_id, lignes):
    """Qui est l'auteur d'un texte COMPLÉTÉ, avant et après chaque ligne de son
    journal (``(id, compte, avant, après)``, de la plus ancienne à la plus
    récente) : ``[(id, auteur avant, auteur après)]``.

    Compléter un texte ne fait pas de lui l'auteur du montant écrit par un
    autre : tant qu'un montant de l'ancien texte y est encore, l'auteur est
    inconnu (``None``) et le montant reste masqué, même au dernier compte."""
    from core.montants_ecrits import portees_pour_lecteur_sans_droit
    auteur, sortie = createur_id, []
    for pk, compte, ancien, nouveau in lignes:
        avant, ancien, nouveau = auteur, ancien or '', nouveau or ''
        if compte != auteur:
            garde = any(ancien[debut:fin] in nouveau
                        for debut, fin in portees_pour_lecteur_sans_droit(ancien))
            auteur = None if garde else compte
        sortie.append((pk, avant, auteur))
    return sortie


def _journal(ticket_id, champ):
    from .models import TicketActivity
    return list(TicketActivity.objects.filter(_modification(champ), ticket_id=ticket_id)
                .order_by('created_at', 'id')
                .values_list('id', 'user_id', 'old_value', 'new_value'))


def auteur_ticket(ticket, champ):
    """Dernière ligne du journal sur le champ. La description et les
    instructions (saisies à la création, journalisées à toute retouche,
    complétées par le Technicien) se rejouent depuis le créateur
    (``rejouer``). Le motif d'annulation se lit aussi dans la note que pose
    l'annulation."""
    if champ in COMPLETES:
        rejeu = rejouer(ticket.created_by_id, _journal(ticket.pk, champ))
        return rejeu[-1][2] if rejeu else ticket.created_by_id
    condition = _modification(champ)
    if champ == 'motif_annulation':
        condition |= Q(body=f'Ticket annulé : {ticket.motif_annulation}')
    return _dernier_auteur(ticket.pk, condition)[1]


def auteur_activite(activite, champ):
    """L'auteur d'une ligne d'historique est celui qui l'a produite ; ses
    valeurs avant / après d'un texte complété ont l'auteur que ce texte avait
    alors (``rejouer``)."""
    if activite.field in COMPLETES and champ in ('old_value', 'new_value'):
        for pk, avant, apres in rejouer(activite.ticket.created_by_id,
                                        _journal(activite.ticket_id, activite.field)):
            if pk == activite.pk:
                return avant if champ == 'old_value' else apres
        return None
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
