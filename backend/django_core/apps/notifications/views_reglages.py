"""Les réglages de notification d'une personne, hors la liste par type."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes)
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import IsAnyRole

from . import envois, heures

_HEURE = {'format': '%H:%M', 'input_formats': ['%H:%M']}


class MesHeuresSerializer(serializers.Serializer):
    """Sans heures : celles de la société."""
    debut = serializers.TimeField(required=False, allow_null=True, **_HEURE)
    fin = serializers.TimeField(required=False, allow_null=True, **_HEURE)
    personnelles = serializers.BooleanField(read_only=True)
    societe_debut = serializers.TimeField(read_only=True, **_HEURE)
    societe_fin = serializers.TimeField(read_only=True, **_HEURE)


@extend_schema(
    methods=['GET'], responses=MesHeuresSerializer)
@extend_schema(
    methods=['PUT'], request=MesHeuresSerializer,
    responses={200: MesHeuresSerializer, 400: inline_serializer(
        'MesHeuresRefusees', {'detail': serializers.CharField()})})
@api_view(['GET', 'PUT'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])
def mes_heures(request):
    """NT-40 — les heures où la personne veut être prévenue."""
    user, company = request.user, request.user.company
    if request.method == 'PUT':
        corps = MesHeuresSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        refus = heures.regler(user, company, **corps.validated_data)
        if refus:
            return Response(
                {'detail': refus}, status=status.HTTP_400_BAD_REQUEST)
    return Response(MesHeuresSerializer(heures.lire(user, company)).data)


class EssaiSerializer(serializers.Serializer):
    canal = serializers.ChoiceField(choices=['push', 'email'])
    endpoint = serializers.CharField(
        required=False, allow_blank=True, max_length=1000, default='')


@extend_schema(request=EssaiSerializer, responses=inline_serializer(
    'EssaiResultat', {
        'etat': serializers.ChoiceField(
            choices=[envois.PARTI, envois.ECHEC, envois.NON_ENVOYE]),
        'motif': serializers.CharField(allow_blank=True)}))
@api_view(['POST'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])
def essai(request):
    """NT-43 — « M'envoyer un essai » : à soi seul, et l'état réel de l'envoi.
    L'arrivée d'un push est confirmée par l'appareil lui-même (``sw.js``)."""
    corps = EssaiSerializer(data=request.data)
    corps.is_valid(raise_exception=True)
    etat, motif = envois.essayer(request.user, **corps.validated_data)
    return Response({'etat': etat, 'motif': motif})
