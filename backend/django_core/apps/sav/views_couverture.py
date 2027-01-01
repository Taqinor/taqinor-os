"""Routes « Garantie : qui paie ? » (D3) — module à part : ``views.py`` est un
fichier mur. Même portée de visibilité que les listes tickets et équipements ;
l'objet d'une autre société répond 404."""
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes)
from rest_framework.response import Response

from authentication.models import CustomUser
from authentication.permissions import HasPermissionOrLegacy
from authentication.scoping import scope_queryset, visible_user_ids
from core.parseurs import PARSEURS_JSON

from .couverture import (
    A_CONFIRMER, COUVERT, LIGNES, PAYANT, couverture_equipement,
    couverture_ticket)
from .models import Equipement, Ticket

_LIGNE = inline_serializer('CouvertureLigne', {
    'ligne': serializers.ChoiceField(choices=LIGNES),
    'verdict': serializers.ChoiceField(
        choices=[COUVERT, PAYANT, A_CONFIRMER]),
    'fin': serializers.DateField(allow_null=True),
    'source': serializers.CharField(),
    'decide_par': serializers.CharField(allow_null=True),
    'decide_le': serializers.DateField(allow_null=True),
    'motif': serializers.CharField(allow_blank=True),
}, many=True)
_REPONSE = inline_serializer('Couverture', {
    'date_reference': serializers.DateField(),
    'ticket': inline_serializer('CouvertureTicket', {
        'id': serializers.IntegerField(),
        'reference': serializers.CharField(),
    }, allow_null=True),
    'lignes': _LIGNE,
    'peut_decider': serializers.BooleanField(),
})


def _ticket_ou_404(request, pk):
    qs = scope_queryset(
        Ticket.objects.filter(company=request.user.company).select_related(
            'equipement', 'company'),
        request.user, ['technicien_responsable', 'created_by'])
    return get_object_or_404(qs, pk=pk)


def _equipement_ou_404(request, pk):
    """Portée d'``EquipementViewSet`` : créés par soi / l'équipe, ou parc d'un
    chantier visible."""
    qs = Equipement.objects.filter(
        company=request.user.company).select_related('company')
    ids = visible_user_ids(request.user)
    if ids is not None:
        from apps.installations.selectors import chantiers_visibles
        qs = qs.filter(Q(created_by__in=ids)
                       | Q(installation__in=chantiers_visibles(request.user)))
    return get_object_or_404(qs, pk=pk)


def _palier_responsable(user):
    """Même règle que ``TicketSerializer.validate_couverture`` (ACSV54)."""
    return getattr(user, 'menu_tier', None) in (
        CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)


def _reponse(request, donnees):
    return Response({**donnees,
                     'peut_decider': _palier_responsable(request.user)})


@extend_schema(responses=_REPONSE)
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_voir')])
def couverture_du_ticket(request, pk):
    return _reponse(request, couverture_ticket(_ticket_ou_404(request, pk)))


@extend_schema(responses=_REPONSE)
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('equipement_voir')])
def couverture_de_l_equipement(request, pk):
    equipement = _equipement_ou_404(request, pk)
    return _reponse(request,
                    couverture_equipement(equipement, request.user))
