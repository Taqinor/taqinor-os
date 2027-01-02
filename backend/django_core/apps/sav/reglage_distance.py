"""D21 / XS-F24 — « Réglé à distance » : résoudre sans visite, en un geste.

La machine d'états ne s'assouplit pas : le serveur joue « En cours » puis
« Résolu » par LE service des écrans, dans une seule transaction, avec le canal
« à distance ». L'historique garde les deux étapes (qui et quand) ; aucune
intervention n'est créée. Cause et remède exigés, comme pour « Résoudre ».

Fichier à part : ``views.py`` ne grossit plus.
"""
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy
from core.conflit_etat import ConflitEtat

from . import cause_remede, selectors_assistant as lectures, services as sav_services
from .couverture import tickets_regles_a_distance
from .models import Ticket
from .serializers import TicketSerializer

#: Statuts d'où le geste est proposé.
DEPART = (Ticket.Statut.NOUVEAU, Ticket.Statut.PLANIFIE, Ticket.Statut.EN_COURS)
A_DISTANCE = Ticket.CanalResolution.A_DISTANCE


def canal_de_la_transition(ticket, avant, cible, impose=None):
    """YSERV12 — pose le canal de résolution au passage à « Résolu » (jamais
    écrasé), le vide à la réouverture. « À distance » ne se devine pas : sans
    visite terminée ni choix dit, le canal reste vide (il décide de ce que le
    client lit et paie). Rend les champs à enregistrer."""
    if cible == Ticket.Statut.RESOLU and avant.statut != cible:
        if not ticket.canal_resolution:
            propose = impose or avant.canal_resolution_propose()
            ticket.canal_resolution = (
                propose if impose or propose != A_DISTANCE else None)
    elif (avant.statut not in Ticket.OPEN_STATUTS
          and ticket.statut in Ticket.OPEN_STATUTS):
        ticket.canal_resolution = None
    else:
        return []
    return ['canal_resolution']


_COMPTE = inline_serializer('SavReglesADistance', {
    'regles_a_distance': serializers.IntegerField()})


def _deja_regle(statut, canal):
    return (statut in (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE)
            and canal == A_DISTANCE)


@transaction.atomic
def _regler(ticket, request, corps):
    """Les deux transitions sous verrou ; un second envoi ne rejoue rien."""
    frais = Ticket.objects.select_for_update().get(pk=ticket.pk)
    if frais.annule:
        raise ConflitEtat({'detail': 'Ticket annulé : réactivez-le d\'abord.'})
    if _deja_regle(frais.statut, frais.canal_resolution):
        return
    if frais.statut not in DEPART:
        raise ConflitEtat({'detail': (
            'Ce ticket est déjà terminé : rouvrez-le pour le régler à distance.')})
    if manque := cause_remede.refus(frais, corps):  # avant toute écriture
        raise ConflitEtat(manque)
    ticket.refresh_from_db(fields=['statut'])  # relu sous le verrou
    try:
        sav_services.appliquer_transition_ticket(
            ticket, Ticket.Statut.EN_COURS, request.user, request=request)
        ticket.canal_resolution = A_DISTANCE
        sav_services.appliquer_transition_ticket(
            ticket, Ticket.Statut.RESOLU, request.user, request=request,
            resolution=corps)
    except sav_services.TransitionTicketRefusee as exc:
        raise ConflitEtat(exc.detail)


@extend_schema(request=cause_remede.SavResoudreRequete, responses={200: TicketSerializer})
@api_view(['POST'])
@permission_classes([HasPermissionOrLegacy('sav_gerer')])
def regler_a_distance(request, pk):
    """``POST /api/django/sav/tickets/<pk>/regler-a-distance/``."""
    ticket = lectures.ticket_pour_fiche(request.user, pk)
    if ticket is None:
        raise NotFound('Ticket introuvable.')
    _regler(ticket, request, cause_remede.lire(ticket, request.data))
    ticket.refresh_from_db()
    return Response(TicketSerializer(ticket, context={'request': request}).data)


@extend_schema(responses={200: _COMPTE})
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_voir')])
def regles_a_distance(request):
    """``GET /api/django/sav/tickets/regles-a-distance/`` — compte à part, dans
    la portée de l'appelant : tickets résolus ou clôturés « à distance »."""
    resolus = lectures.tickets_visibles(request.user).filter(
        annule=False,
        statut__in=(Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE))
    return Response(
        {'regles_a_distance': tickets_regles_a_distance(resolus).count()})
