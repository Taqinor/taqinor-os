"""D9 / XS-F8 — une alarme se marque « résolue » à la main, jamais toute seule.

Le modèle n'a pas de champ « résolue par / le » : la trace (qui, quand) est
écrite au fil du ticket lié, quand il y en a un.

Fichier à part : ``views.py`` dépasse 2 000 lignes et ne grossit plus.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsResponsableOrAdmin, LectureDuModule,
)
from core.parseurs import PARSEURS_JSON

from . import activity
from .models import AlarmeOnduleur
from .serializers import AlarmeOnduleurSerializer
from .views import _tickets_visibles


@extend_schema(request=None, responses=AlarmeOnduleurSerializer)
@api_view(['POST'])
@permission_classes([IsResponsableOrAdmin, HasPermissionOrLegacy('sav_gerer')])
@parser_classes(PARSEURS_JSON)
def resoudre_alarme(request, pk):
    alarme = AlarmeOnduleur.objects.filter(
        company=request.user.company, pk=pk).select_related('ticket').first()
    if alarme is None:
        raise NotFound('Alarme inconnue.')
    if alarme.statut != AlarmeOnduleur.Statut.RESOLUE:
        alarme.statut = AlarmeOnduleur.Statut.RESOLUE
        alarme.save(update_fields=['statut', 'date_modification'])
        if alarme.ticket is not None:
            activity.log_note(
                alarme.ticket, request.user,
                f'Alarme {alarme.code} marquée résolue à la main.')
    return Response(AlarmeOnduleurSerializer(alarme).data)


@extend_schema(responses=inline_serializer('SavAlarmeOuverte', {
    'id': serializers.IntegerField(), 'code': serializers.CharField(),
    'libelle': serializers.CharField()}, many=True))
@api_view(['GET'])
@permission_classes([LectureDuModule])
def alarmes_ouvertes(request, pk):
    """Les alarmes non résolues du ticket (case de l'écran de clôture)."""
    ticket = _tickets_visibles(request).filter(pk=pk).first()
    if ticket is None:
        raise NotFound('Ticket introuvable.')
    return Response(list(
        AlarmeOnduleur.objects
        .filter(company=request.user.company, ticket=ticket)
        .exclude(statut=AlarmeOnduleur.Statut.RESOLUE)
        .order_by('id').values('id', 'code', 'libelle')))
