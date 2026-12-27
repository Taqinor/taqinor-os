"""PEM14 — le geste « traiter un ticket » du Technicien dans la prise en main.

La preuve est ``core.events.ticket_resolu`` : seul son ``user`` coche. Sans
``user``, l'événement ne prouve rien — le technicien désigné sur le ticket
n'est jamais pris à sa place.
"""
from django.utils import timezone

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer


def _lire_ticket_resolu(ticket=None, user=None, **_):
    if ticket is None or user is None:
        return None
    return (user, timezone.now(), f'Ticket résolu — {ticket.reference}')


GESTES = declarer(
    GestePriseEnMain(
        cle='traiter_ticket', version=1, role='Technicien',
        palier='ensuite', ordre=1, droit='sav_gerer',
        titre='Traiter un ticket SAV',
        pourquoi='Le client en panne a sa réponse.',
        se_coche_quand='un ticket est résolu',
        module='SAV', chemin='/sav', ancre='geste-traiter-ticket',
        preuve='evenement:ticket_resolu', lire=_lire_ticket_resolu),
)
