"""« Demain » d'un vendredi ou d'une veille de fête : le rendez-vous est montré au
client, l'écran doit donc savoir si la société travaille ce jour-là. Le calendrier
est celui des réglages de la société (jours travaillés, fériés, fermetures).
"""
from datetime import timedelta

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.notifications.calendar_utils import prochain_jour_ouvre
from authentication.permissions import LectureDuModule

from .query_params import DATE_OU_VIDE, date_param


@extend_schema(
    parameters=[OpenApiParameter(
        'date', DATE_OU_VIDE, required=False, description='Jour à juger (défaut : demain).')],
    responses=inline_serializer('SavJourTravaille', {
        'date': serializers.DateField(), 'travaille': serializers.BooleanField(),
        'prochain': serializers.DateField()}))
@api_view(['GET'])
@permission_classes([LectureDuModule])
def jour_travaille(request):
    """``prochain`` : le premier jour travaillé à partir de ``date`` (elle comprise)."""
    jour = date_param(request, 'date') or timezone.localdate() + timedelta(days=1)
    # Fin du calendrier : rien à chercher après (l'an 10000 n'existe pas).
    prochain = jour if jour.year >= 9999 else prochain_jour_ouvre(jour, request.user.company)
    return Response({'date': jour, 'travaille': prochain == jour, 'prochain': prochain})
