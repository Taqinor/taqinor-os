"""TP-47 — la page « Ce que vos clients reçoivent » (LECTURE SEULE).

Chaque envoi se règle chez son propriétaire : cette vue ne fait que lire le
registre ``envois_clients`` pour la société de l'utilisateur."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import IsAdminOrResponsableTier

from . import envois_clients as registre
from .views_common import _audit_company


class EnvoiClientSerializer(serializers.Serializer):
    cle = serializers.CharField()
    titre = serializers.CharField()
    quand = serializers.CharField()
    destinataire = serializers.CharField()
    canal = serializers.CharField()
    etat = serializers.ChoiceField(choices=[
        registre.EN_MARCHE, registre.COUPE, registre.IMPOSSIBLE])
    raison = serializers.CharField(allow_blank=True)
    reglage = serializers.DictField(
        child=serializers.CharField(allow_blank=True))
    textes = serializers.ListField(
        child=serializers.DictField(
            child=serializers.CharField(allow_blank=True)))
    note = serializers.CharField(allow_blank=True)


@extend_schema(responses=inline_serializer('EnvoisClients', {
    'email_branche': serializers.BooleanField(),
    'rappel_avant_echeance_jours': serializers.IntegerField(),
    'envois': EnvoiClientSerializer(many=True)}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier])
def envois_clients(request):
    """Les envois automatiques aux clients de MA société, avec leur état."""
    company = _audit_company(request)
    return Response({
        'email_branche': registre.email_branche(),
        'rappel_avant_echeance_jours':
            registre.rappel_avant_echeance_jours(company),
        'envois': EnvoiClientSerializer(
            registre.lignes_envois(company), many=True).data,
    })
